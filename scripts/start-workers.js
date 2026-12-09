import { fork } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workerScriptPath = path.resolve(__dirname, '../services/worker/src/index.js');

// Parse requested worker count (e.g. node scripts/start-workers.js 3)
const args = process.argv.slice(2);
const requestedCount = parseInt(args[0] || process.env.WORKER_COUNT || '1', 10);
const workerCount = Math.max(1, isNaN(requestedCount) ? 1 : requestedCount);

console.log('='.repeat(70));
console.log(`[Cluster Manager] Initializing ${workerCount} Horizontal Background Worker(s)`);
console.log(`[Cluster Manager] Target script: ${workerScriptPath}`);
console.log(`[Cluster Manager] Node Memory Limit: 4096 MB per worker`);
console.log('='.repeat(70));

const workers = new Map(); // workerId -> { child, index }
let isShuttingDown = false;

function spawnWorker(index) {
  const workerId = `worker-${index}`;
  const env = {
    ...process.env,
    WORKER_ID: workerId,
    WORKER_CONCURRENCY: process.env.WORKER_CONCURRENCY || '1'
  };

  const child = fork(workerScriptPath, [], {
    env,
    execArgv: ['--max-old-space-size=4096'],
    stdio: 'inherit'
  });

  workers.set(workerId, { child, index });
  console.log(`[Cluster Manager] Started [${workerId}] (PID: ${child.pid})`);

  child.on('exit', (code, signal) => {
    workers.delete(workerId);
    if (!isShuttingDown) {
      console.warn(`[Cluster Manager] [${workerId}] exited unexpectedly (code: ${code}, signal: ${signal}). Respawning in 2s...`);
      setTimeout(() => {
        if (!isShuttingDown) spawnWorker(index);
      }, 2000);
    } else {
      console.log(`[Cluster Manager] [${workerId}] stopped cleanly.`);
    }
  });

  return child;
}

// Spawn all requested worker instances
for (let i = 1; i <= workerCount; i++) {
  spawnWorker(i);
}

// Coordinated Graceful Shutdown
async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[Cluster Manager] Received ${signal}. Gracefully stopping all ${workers.size} workers...`);

  const shutdownPromises = [];
  for (const [id, { child }] of workers.entries()) {
    shutdownPromises.push(
      new Promise((resolve) => {
        child.once('exit', resolve);
        child.kill(signal);
      })
    );
  }

  // Force kill if children do not exit within 30s
  const timeout = setTimeout(() => {
    console.warn('[Cluster Manager] Shutdown timeout exceeded. Forcing exit.');
    for (const [, { child }] of workers.entries()) {
      child.kill('SIGKILL');
    }
    process.exit(1);
  }, 30000);

  await Promise.all(shutdownPromises);
  clearTimeout(timeout);
  console.log('[Cluster Manager] All workers terminated cleanly. Exiting.');
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
