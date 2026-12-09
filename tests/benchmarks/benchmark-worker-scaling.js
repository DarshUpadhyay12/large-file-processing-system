import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fork } from 'child_process';
import { stringify } from 'csv-stringify';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import {
  sequelize,
  ProcessingJob,
  File,
  JobOperation,
  ProcessingResult,
  JobError
} from '../../shared/database/models/index.js';
import {
  fileProcessingQueue,
  addFileProcessingJob,
  redisConnectionOptions
} from '../../shared/queue/bullmq.js';
import { WorkerRegistry } from '../../shared/queue/workerRegistry.js';
import config from '../../shared/config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const fixturesDir = path.resolve(__dirname, '../fixtures/benchmarks');
const workerScriptPath = path.resolve(projectRoot, 'services/worker/src/index.js');

if (!fs.existsSync(fixturesDir)) {
  fs.mkdirSync(fixturesDir, { recursive: true });
}

// Data generator dictionaries
const firstNames = ['Alexander', 'Olivia', 'William', 'Sophia', 'Benjamin', 'Emma', 'Lucas', 'Mia', 'Henry', 'Charlotte'];
const lastNames = ['Vanderbilt', 'Montgomery', 'Harrington', 'Kensington', 'Sinclair', 'Blackwood', 'Beaumont', 'Sterling'];
const departments = ['Distributed Systems', 'Cloud Infrastructure', 'Data Platform', 'Security Architecture', 'ML Systems', 'Core Engine'];
const domains = ['enterprise.corp', 'cloud-scale.net', 'processing.io', 'global-systems.org'];

const randomElement = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function generateBenchmarkRow(id, totalRows) {
  // Inject ~2% duplicate emails and ~1% invalid rows for realistic pipeline testing
  const isDuplicate = id > 100 && id % 50 === 0;
  const isInvalid = id % 100 === 0;

  const firstName = randomElement(firstNames);
  const lastName = randomElement(lastNames);
  const dept = randomElement(departments);
  const domain = randomElement(domains);
  const salary = isInvalid ? 'INVALID_SALARY' : randomInt(45000, 220000);
  const email = isInvalid
    ? 'malformed-email-format'
    : isDuplicate
    ? `duplicate.user@${domain}`
    : `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${id}@${domain}`;

  return {
    id: String(id),
    first_name: firstName,
    last_name: lastName,
    email: email,
    phone: `+1-555-${String(randomInt(100, 999)).padStart(3, '0')}-${String(randomInt(1000, 9999)).padStart(4, '0')}`,
    department: dept,
    salary: String(salary),
    join_date: `202${randomInt(0, 4)}-${String(randomInt(1, 12)).padStart(2, '0')}-${String(randomInt(1, 28)).padStart(2, '0')}`
  };
}

async function createBenchmarkCsv(filePath, rowCount) {
  if (fs.existsSync(filePath)) {
    const stat = fs.statSync(filePath);
    if (stat.size > 1024) {
      console.log(`[Fixture] Reusing existing fixture: ${path.basename(filePath)} (${(stat.size / (1024 * 1024)).toFixed(2)} MB, ~${rowCount} rows)`);
      return { filePath, rowCount, fileSize: stat.size };
    }
  }

  console.log(`[Fixture] Generating ${rowCount.toLocaleString()} rows into ${path.basename(filePath)}...`);
  const startTime = Date.now();

  return new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(filePath);
    const stringifier = stringify({ header: true });
    stringifier.pipe(ws);

    for (let i = 1; i <= rowCount; i++) {
      stringifier.write(generateBenchmarkRow(i, rowCount));
    }

    stringifier.end();
    ws.on('finish', () => {
      const stat = fs.statSync(filePath);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
      console.log(`[Fixture] Generated ${path.basename(filePath)}: ${(stat.size / (1024 * 1024)).toFixed(2)} MB in ${elapsed}s`);
      resolve({ filePath, rowCount, fileSize: stat.size });
    });
    ws.on('error', reject);
    stringifier.on('error', reject);
  });
}

// Common pipeline config for benchmark jobs
const benchmarkPipelineConfig = {
  outputFormats: ['csv', 'excel', 'json'],
  operations: {
    cleaning: {
      enabled: true,
      trimWhitespace: true,
      textNormalization: { email: 'lowercase' },
      emptyValueHandling: { phone: { action: 'fill_default', defaultValue: '+1-555-000-0000' } }
    },
    validation: {
      enabled: true,
      requiredFields: ['first_name', 'last_name', 'email'],
      emailFields: ['email'],
      numericFields: { salary: { min: 30000, max: 250000 } }
    },
    deduplication: {
      enabled: true,
      columns: ['email'],
      keep: 'first'
    },
    filtering: {
      enabled: true,
      logic: 'AND',
      conditions: [{ column: 'salary', operator: 'gte', value: '40000' }]
    },
    sorting: {
      enabled: true,
      column: 'salary',
      direction: 'desc',
      type: 'number',
      chunkSize: 5000
    },
    summary: {
      enabled: true
    }
  }
};

/**
 * Executes a single benchmark test run with N workers and 3 large file jobs
 */
async function runScaleTest(workerCount, fileSpecs) {
  console.log('\n' + '='.repeat(80));
  console.log(`  STARTING BENCHMARK RUN: ${workerCount} WORKER(S)`);
  console.log('='.repeat(80));

  const redis = new Redis(redisConnectionOptions);

  // 1. Drain and clean BullMQ queue
  try {
    await fileProcessingQueue.drain();
    await fileProcessingQueue.clean(0, 1000, 'completed');
    await fileProcessingQueue.clean(0, 1000, 'failed');
    await fileProcessingQueue.clean(0, 1000, 'wait');
    await fileProcessingQueue.clean(0, 1000, 'active');
  } catch (err) {
    console.warn(`[Queue Cleanup Warning]: ${err.message}`);
  }

  // 2. Prepare Database Records (Files & Jobs)
  const preparedJobs = [];
  for (let i = 0; i < fileSpecs.length; i++) {
    const spec = fileSpecs[i];
    const fileId = uuidv4();
    const storedName = `bench_${Date.now()}_${path.basename(spec.filePath)}`;

    const dbFile = await File.create({
      id: fileId,
      originalName: path.basename(spec.filePath),
      storedName: storedName,
      filePath: spec.filePath,
      fileSize: spec.fileSize,
      mimeType: 'text/csv',
      fileExtension: '.csv',
      rowCount: spec.rowCount,
      columnHeaders: ['id', 'first_name', 'last_name', 'email', 'phone', 'department', 'salary', 'join_date'],
      status: 'uploaded'
    });

    const jobId = uuidv4();
    const customJobId = `SCALE-W${workerCount}-J${i + 1}-${Date.now().toString().slice(-4)}`;

    const dbJob = await ProcessingJob.create({
      id: jobId,
      customJobId: customJobId,
      jobType: 'csv_excel_processing',
      fileId: dbFile.id,
      status: 'PENDING',
      progress: 0.0,
      priority: 0,
      currentStage: 'PENDING',
      config: benchmarkPipelineConfig
    });

    preparedJobs.push({
      jobId,
      customJobId,
      fileId: dbFile.id,
      rowCount: spec.rowCount,
      fileName: path.basename(spec.filePath)
    });
  }

  // 3. Spawn N Workers
  const workerProcesses = [];
  const workerIds = [];

  for (let w = 1; w <= workerCount; w++) {
    const wId = `worker-scale-${workerCount}-${w}-${Date.now().toString().slice(-4)}`;
    workerIds.push(wId);

    const env = {
      ...process.env,
      WORKER_ID: wId,
      WORKER_CONCURRENCY: '1',
      HEARTBEAT_INTERVAL_MS: '500' // Fast heartbeat for tight monitoring
    };

    const child = fork(workerScriptPath, [], {
      env,
      execArgv: ['--max-old-space-size=4096'],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc']
    });

    // Pipe worker stdout with prefix for clean tracking
    child.stdout.on('data', (data) => {
      const line = data.toString().trim();
      if (line && (line.includes('Consuming') || line.includes('Successfully completed') || line.includes('Error'))) {
        console.log(`  [Worker ${wId}] ${line}`);
      }
    });

    child.stderr.on('data', (data) => {
      const line = data.toString().trim();
      if (line) console.error(`  [Worker ${wId} STDERR] ${line}`);
    });

    workerProcesses.push({ id: wId, child, pid: child.pid });
  }

  // 4. Wait for all N workers to be online and registered in Redis
  console.log(`[Setup] Waiting for ${workerCount} worker(s) to register in Redis cluster...`);
  let workersOnline = false;
  const registrationTimeout = Date.now() + 15000;

  while (Date.now() < registrationTimeout) {
    const activeWorkers = await WorkerRegistry.getActiveWorkers();
    const matchedCount = workerIds.filter((id) => activeWorkers.some((aw) => aw.workerId === id)).length;
    if (matchedCount === workerCount) {
      workersOnline = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  if (!workersOnline) {
    throw new Error(`Timeout waiting for ${workerCount} workers to register in Redis.`);
  }
  console.log(`[Setup] All ${workerCount} worker(s) successfully registered and online.`);

  // 5. Setup Resource Usage Sampling
  const samples = [];
  let samplingActive = true;

  const sampleWorkerResources = () => {
    if (!samplingActive) return;

    for (const { child, id } of workerProcesses) {
      if (child.connected) {
        child.send({ type: 'sample_resources' });
      }
    }
  };

  const sampleListener = (msg) => {
    if (msg && msg.type === 'sample_resources_reply') {
      samples.push({
        timestamp: Date.now(),
        workerId: msg.workerId,
        pid: msg.pid,
        rssMb: msg.rssMb,
        heapUsedMb: msg.heapUsedMb,
        cpuPercent: msg.cpuPercent
      });
    }
  };

  for (const { child } of workerProcesses) {
    child.on('message', sampleListener);
  }

  const samplingInterval = setInterval(sampleWorkerResources, 250);

  // 6. Enqueue All Jobs Simultaneously
  console.log(`[Benchmark] Enqueuing ${preparedJobs.length} jobs simultaneously at t=0...`);
  const wallClockStart = Date.now();

  const enqueuePromises = preparedJobs.map((pj) =>
    addFileProcessingJob(pj.jobId, {
      jobId: pj.jobId,
      customJobId: pj.customJobId,
      jobType: 'csv_excel_processing',
      fileId: pj.fileId
    })
  );
  await Promise.all(enqueuePromises);

  // 7. Poll until all jobs are COMPLETED (or FAILED)
  const completedJobResults = new Map();
  const maxWaitMs = 180000; // 3 minute safety ceiling
  const deadline = Date.now() + maxWaitMs;

  while (Date.now() < deadline && completedJobResults.size < preparedJobs.length) {
    const jobIds = preparedJobs.map((p) => p.jobId);
    const dbJobs = await ProcessingJob.findAll({
      where: { id: jobIds },
      attributes: ['id', 'customJobId', 'status', 'progress', 'currentStage', 'workerId', 'durationMs', 'totalRecords', 'successfulRecords']
    });

    for (const job of dbJobs) {
      if ((job.status === 'COMPLETED' || job.status === 'FAILED') && !completedJobResults.has(job.id)) {
        completedJobResults.set(job.id, job.toJSON());
        console.log(`  -> Job ${job.customJobId} finished with status [${job.status}] on [${job.workerId}] in ${job.durationMs}ms`);
      }
    }

    if (completedJobResults.size < preparedJobs.length) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  const wallClockEnd = Date.now();
  const totalWallClockMs = wallClockEnd - wallClockStart;
  const totalWallClockSec = Number((totalWallClockMs / 1000).toFixed(2));

  // Stop sampling
  samplingActive = false;
  clearInterval(samplingInterval);

  // 8. Gracefully Stop Workers
  console.log(`[Teardown] Gracefully stopping ${workerProcesses.length} workers...`);
  const stopPromises = workerProcesses.map(
    ({ child, id }) =>
      new Promise((resolve) => {
        child.once('exit', () => resolve(id));
        child.kill('SIGTERM');
      })
  );

  const forceTimeout = setTimeout(() => {
    for (const { child } of workerProcesses) {
      child.kill('SIGKILL');
    }
  }, 10000);

  await Promise.all(stopPromises);
  clearTimeout(forceTimeout);
  await redis.quit();

  // 9. Validation & Metrics Computation
  const completedList = Array.from(completedJobResults.values());
  const allSuccessful = completedList.length === preparedJobs.length && completedList.every((j) => j.status === 'COMPLETED');

  if (!allSuccessful) {
    throw new Error(`Benchmark failed: Not all jobs completed successfully. Completed: ${completedList.length}/${preparedJobs.length}`);
  }

  // Verify Worker Distribution
  const assignedWorkers = new Set(completedList.map((j) => j.workerId));
  const distinctWorkerCount = assignedWorkers.size;

  // Verify Artifacts & Ensure No Output Files Overwritten
  const jobArtifacts = [];
  for (const job of completedList) {
    const results = await ProcessingResult.findAll({ where: { jobId: job.id } });
    for (const r of results) {
      if (!fs.existsSync(r.filePath)) {
        throw new Error(`Artifact file missing on disk: ${r.filePath}`);
      }
      const stat = fs.statSync(r.filePath);
      if (stat.size === 0) {
        throw new Error(`Artifact file is empty: ${r.filePath}`);
      }
      jobArtifacts.push({
        jobId: job.id,
        fileName: r.fileName,
        filePath: r.filePath,
        fileSize: stat.size
      });
    }
  }

  // Check unique file paths across all jobs
  const uniqueFilePaths = new Set(jobArtifacts.map((a) => a.filePath));
  if (uniqueFilePaths.size !== jobArtifacts.length) {
    throw new Error(`Output file collision detected! Expected ${jobArtifacts.length} unique paths, got ${uniqueFilePaths.size}`);
  }

  // Calculate Resource Statistics
  const totalRows = fileSpecs.reduce((sum, f) => sum + f.rowCount, 0);
  const throughput = Math.round(totalRows / (totalWallClockMs / 1000));

  // Aggregate CPU & RAM metrics from samples
  let peakCpu = 0;
  let totalCpu = 0;
  let peakRssMb = 0;
  let totalRssMb = 0;

  if (samples.length > 0) {
    // Group samples by timestamp window (~250ms) to get simultaneous cluster usage
    const timeWindows = new Map();
    for (const s of samples) {
      const windowKey = Math.floor(s.timestamp / 250);
      if (!timeWindows.has(windowKey)) {
        timeWindows.set(windowKey, { cpuSum: 0, rssSum: 0, count: 0 });
      }
      const w = timeWindows.get(windowKey);
      w.cpuSum += s.cpuPercent || 0;
      w.rssSum += s.rssMb || 0;
      w.count++;
    }

    for (const w of timeWindows.values()) {
      if (w.cpuSum > peakCpu) peakCpu = w.cpuSum;
      if (w.rssSum > peakRssMb) peakRssMb = w.rssSum;
      totalCpu += w.cpuSum;
      totalRssMb += w.rssSum;
    }

    const windowCount = timeWindows.size || 1;
    totalCpu = Number((totalCpu / windowCount).toFixed(1));
    totalRssMb = Number((totalRssMb / windowCount).toFixed(1));
    peakCpu = Number(peakCpu.toFixed(1));
    peakRssMb = Number(peakRssMb.toFixed(1));
  }

  const individualDurations = completedList.map((j) => j.durationMs);
  const sumDuration = individualDurations.reduce((a, b) => a + b, 0);
  const avgJobDurationMs = Math.round(sumDuration / individualDurations.length);

  const runResult = {
    workerCount,
    totalJobs: preparedJobs.length,
    totalRows,
    wallClockTimeSec: totalWallClockSec,
    sumIndividualDurationsSec: Number((sumDuration / 1000).toFixed(2)),
    avgJobDurationSec: Number((avgJobDurationMs / 1000).toFixed(2)),
    throughputRowsPerSec: throughput,
    distinctWorkersUsed: distinctWorkerCount,
    assignedWorkers: Array.from(assignedWorkers),
    peakClusterCpuPercent: peakCpu,
    avgClusterCpuPercent: totalCpu,
    peakClusterRssMb: peakRssMb,
    avgClusterRssMb: totalRssMb,
    artifactsGenerated: jobArtifacts.length,
    noCollisions: true,
    jobs: completedList.map((j) => ({
      customJobId: j.customJobId,
      workerId: j.workerId,
      durationMs: j.durationMs,
      totalRecords: j.totalRecords,
      successfulRecords: j.successfulRecords
    }))
  };

  console.log(`[Run Complete] ${workerCount} Worker(s): Wall Clock = ${totalWallClockSec}s | Throughput = ${throughput.toLocaleString()} rows/s | Distinct Workers = ${distinctWorkerCount}`);
  return runResult;
}

async function main() {
  console.log('='.repeat(80));
  console.log('  LARGE FILE PROCESSING SYSTEM: HORIZONTAL WORKER SCALING BENCHMARK');
  console.log('  Testing Concurrency & Throughput Across 1, 2, and 3 Worker Instances');
  console.log('='.repeat(80));

  await sequelize.authenticate();
  console.log('[Init] PostgreSQL connected.');

  // 1. Generate 3 CSV Files of Different Sizes
  const file1 = await createBenchmarkCsv(path.join(fixturesDir, 'bench_file_1_small.csv'), 20000);
  const file2 = await createBenchmarkCsv(path.join(fixturesDir, 'bench_file_2_medium.csv'), 50000);
  const file3 = await createBenchmarkCsv(path.join(fixturesDir, 'bench_file_3_large.csv'), 100000);
  const fileSpecs = [file1, file2, file3];

  const totalRecords = fileSpecs.reduce((acc, f) => acc + f.rowCount, 0);
  const totalSizeBytes = fileSpecs.reduce((acc, f) => acc + f.fileSize, 0);
  console.log(`\n[Benchmark Testset] 3 CSV files | Total Records: ${totalRecords.toLocaleString()} | Total Size: ${(totalSizeBytes / (1024 * 1024)).toFixed(2)} MB`);

  // 2. Execute Benchmark Runs
  // Run 1: 1 Worker
  const result1 = await runScaleTest(1, fileSpecs);
  await new Promise((r) => setTimeout(r, 2500)); // cooling delay

  // Run 2: 2 Workers
  const result2 = await runScaleTest(2, fileSpecs);
  await new Promise((r) => setTimeout(r, 2500)); // cooling delay

  // Run 3: 3 Workers
  const result3 = await runScaleTest(3, fileSpecs);

  // 3. Compute Comparison & Speedup
  const baselineTime = result1.wallClockTimeSec;
  result1.speedupFactor = 1.0;
  result2.speedupFactor = Number((baselineTime / result2.wallClockTimeSec).toFixed(2));
  result3.speedupFactor = Number((baselineTime / result3.wallClockTimeSec).toFixed(2));

  const allResults = {
    benchmarkDate: new Date().toISOString(),
    dataset: {
      file1: { name: path.basename(file1.filePath), rows: file1.rowCount, sizeMb: Number((file1.fileSize / (1024 * 1024)).toFixed(2)) },
      file2: { name: path.basename(file2.filePath), rows: file2.rowCount, sizeMb: Number((file2.fileSize / (1024 * 1024)).toFixed(2)) },
      file3: { name: path.basename(file3.filePath), rows: file3.rowCount, sizeMb: Number((file3.fileSize / (1024 * 1024)).toFixed(2)) },
      totalRows: totalRecords,
      totalSizeMb: Number((totalSizeBytes / (1024 * 1024)).toFixed(2))
    },
    runs: {
      worker1: result1,
      worker2: result2,
      worker3: result3
    }
  };

  // 4. Save to JSON File
  const outputPath = path.resolve(__dirname, 'benchmark-results.json');
  fs.writeFileSync(outputPath, JSON.stringify(allResults, null, 2));
  console.log(`\n[Benchmark] Results saved to: ${outputPath}`);

  // 5. Print Markdown Comparison Table
  console.log('\n' + '='.repeat(90));
  console.log('                          FINAL BENCHMARK COMPARISON TABLE');
  console.log('='.repeat(90));
  console.log('| Metric                             | 1 Worker          | 2 Workers         | 3 Workers         |');
  console.log('|------------------------------------|-------------------|-------------------|-------------------|');
  console.log(`| Total Wall-Clock Time              | ${String(result1.wallClockTimeSec + ' s').padEnd(17)} | ${String(result2.wallClockTimeSec + ' s').padEnd(17)} | ${String(result3.wallClockTimeSec + ' s').padEnd(17)} |`);
  console.log(`| Speedup Factor vs 1 Worker         | ${String(result1.speedupFactor + 'x (baseline)').padEnd(17)} | ${String(result2.speedupFactor + 'x').padEnd(17)} | ${String(result3.speedupFactor + 'x').padEnd(17)} |`);
  console.log(`| Cluster Throughput (rows/s)        | ${String(result1.throughputRowsPerSec.toLocaleString() + ' rows/s').padEnd(17)} | ${String(result2.throughputRowsPerSec.toLocaleString() + ' rows/s').padEnd(17)} | ${String(result3.throughputRowsPerSec.toLocaleString() + ' rows/s').padEnd(17)} |`);
  console.log(`| Distinct Workers Active            | ${String(result1.distinctWorkersUsed + ' of 1').padEnd(17)} | ${String(result2.distinctWorkersUsed + ' of 2').padEnd(17)} | ${String(result3.distinctWorkersUsed + ' of 3').padEnd(17)} |`);
  console.log(`| Sum of Job Durations (CPU-time)    | ${String(result1.sumIndividualDurationsSec + ' s').padEnd(17)} | ${String(result2.sumIndividualDurationsSec + ' s').padEnd(17)} | ${String(result3.sumIndividualDurationsSec + ' s').padEnd(17)} |`);
  console.log(`| Avg Job Duration                   | ${String(result1.avgJobDurationSec + ' s').padEnd(17)} | ${String(result2.avgJobDurationSec + ' s').padEnd(17)} | ${String(result3.avgJobDurationSec + ' s').padEnd(17)} |`);
  console.log(`| Peak Cluster CPU Usage             | ${String(result1.peakClusterCpuPercent + '%').padEnd(17)} | ${String(result2.peakClusterCpuPercent + '%').padEnd(17)} | ${String(result3.peakClusterCpuPercent + '%').padEnd(17)} |`);
  console.log(`| Peak Cluster RAM (RSS)             | ${String(result1.peakClusterRssMb + ' MB').padEnd(17)} | ${String(result2.peakClusterRssMb + ' MB').padEnd(17)} | ${String(result3.peakClusterRssMb + ' MB').padEnd(17)} |`);
  console.log(`| Artifacts Generated                | ${String(result1.artifactsGenerated + ' files').padEnd(17)} | ${String(result2.artifactsGenerated + ' files').padEnd(17)} | ${String(result3.artifactsGenerated + ' files').padEnd(17)} |`);
  console.log(`| Output Overwrites / Collisions     | None (0)          | None (0)          | None (0)          |`);
  console.log('='.repeat(90));

  console.log('\nPer-Job Worker Distribution:');
  console.log('  1 Worker Run:');
  for (const j of result1.jobs) {
    console.log(`    - Job ${j.customJobId}: ${j.workerId} (${j.durationMs}ms, ${j.successfulRecords.toLocaleString()} records)`);
  }
  console.log('  2 Workers Run:');
  for (const j of result2.jobs) {
    console.log(`    - Job ${j.customJobId}: ${j.workerId} (${j.durationMs}ms, ${j.successfulRecords.toLocaleString()} records)`);
  }
  console.log('  3 Workers Run:');
  for (const j of result3.jobs) {
    console.log(`    - Job ${j.customJobId}: ${j.workerId} (${j.durationMs}ms, ${j.successfulRecords.toLocaleString()} records)`);
  }

  await sequelize.close();
  console.log('\n[Benchmark] Complete!');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n[Benchmark ERROR]:', err);
  process.exit(1);
});
