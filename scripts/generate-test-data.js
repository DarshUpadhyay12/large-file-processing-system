import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { stringify } from 'csv-stringify';
import ExcelJS from 'exceljs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.resolve(__dirname, '../tests/fixtures');

if (!fs.existsSync(fixturesDir)) {
  fs.mkdirSync(fixturesDir, { recursive: true });
}

const firstNames = ['John', 'Emma', 'Michael', 'Sophia', 'William', 'Olivia', 'James', 'Ava', 'Alexander', 'Mia'];
const lastNames = ['Smith', 'Johnson', 'Brown', 'Taylor', 'Miller', 'Wilson', 'Moore', 'Anderson', 'Thomas', 'Jackson'];
const departments = ['Engineering', 'Marketing', 'Sales', 'Finance', 'Human Resources', 'Operations', 'Product'];
const domains = ['example.com', 'techcorp.io', 'company.org', 'global.net'];

const randomElement = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function generateRandomRow(id, opts = {}) {
  const firstName = randomElement(firstNames);
  const lastName = randomElement(lastNames);
  const dept = randomElement(departments);
  const domain = randomElement(domains);
  const salary = randomInt(45000, 185000);
  const year = randomInt(2015, 2026);
  const month = String(randomInt(1, 12)).padStart(2, '0');
  const day = String(randomInt(1, 28)).padStart(2, '0');
  const joinDate = `${year}-${month}-${day}`;
  const phone = `+1-${randomInt(200, 999)}-${randomInt(200, 999)}-${randomInt(1000, 9999)}`;
  const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${id}@${domain}`;

  return {
    id: String(id),
    first_name: firstName,
    last_name: lastName,
    email: email,
    phone: phone,
    department: dept,
    salary: String(salary),
    join_date: joinDate,
    ...opts
  };
}

async function writeCsvFile(filePath, rowCount, rowGenerator) {
  return new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(filePath);
    const stringifier = stringify({ header: true });
    stringifier.pipe(ws);

    for (let i = 1; i <= rowCount; i++) {
      stringifier.write(rowGenerator(i));
    }

    stringifier.end();
    ws.on('finish', () => {
      const stats = fs.statSync(filePath);
      console.log(`Created CSV: ${path.basename(filePath)} (${rowCount} rows, ${(stats.size / 1024).toFixed(1)} KB)`);
      resolve(filePath);
    });
    ws.on('error', reject);
  });
}

async function writeExcelFile(filePath, rowCount) {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: filePath });
  const sheet = workbook.addWorksheet('Employees');

  sheet.columns = [
    { header: 'id', key: 'id', width: 10 },
    { header: 'first_name', key: 'first_name', width: 15 },
    { header: 'last_name', key: 'last_name', width: 15 },
    { header: 'email', key: 'email', width: 28 },
    { header: 'phone', key: 'phone', width: 20 },
    { header: 'department', key: 'department', width: 18 },
    { header: 'salary', key: 'salary', width: 15 },
    { header: 'join_date', key: 'join_date', width: 15 }
  ];

  for (let i = 1; i <= rowCount; i++) {
    sheet.addRow(generateRandomRow(i)).commit();
  }

  sheet.commit();
  await workbook.commit();
  const stats = fs.statSync(filePath);
  console.log(`Created Excel: ${path.basename(filePath)} (${rowCount} rows, ${(stats.size / 1024).toFixed(1)} KB)`);
}

async function generateAllTestData() {
  console.log('Generating realistic test datasets...');

  // 1. Small CSV
  await writeCsvFile(path.join(fixturesDir, 'small.csv'), 50, (i) => generateRandomRow(i));

  // 2. Medium CSV
  await writeCsvFile(path.join(fixturesDir, 'medium.csv'), 1000, (i) => generateRandomRow(i));

  // 3. Large CSV (20,000 rows to thoroughly test chunking, streams and sorting)
  await writeCsvFile(path.join(fixturesDir, 'large.csv'), 20000, (i) => generateRandomRow(i));

  // 4. Excel file
  await writeExcelFile(path.join(fixturesDir, 'sample_excel.xlsx'), 300);

  // 5. Duplicate-heavy CSV (creates repeated rows)
  await writeCsvFile(path.join(fixturesDir, 'duplicate_heavy.csv'), 500, (i) => {
    const baseId = (i % 25) + 1; // repeats each of the 25 rows 20 times!
    return generateRandomRow(baseId, { email: `repeat.user${baseId}@example.com` });
  });

  // 6. Invalid records CSV
  await writeCsvFile(path.join(fixturesDir, 'invalid_records.csv'), 300, (i) => {
    const row = generateRandomRow(i);
    if (i % 3 === 0) {
      row.email = 'not-a-valid-email'; // Invalid email
    }
    if (i % 5 === 0) {
      row.salary = 'INVALID_NUMBER'; // Malformed number
    }
    if (i % 7 === 0) {
      row.join_date = 'not-a-date'; // Malformed date
    }
    if (i % 10 === 0) {
      row.first_name = ''; // Missing required
    }
    return row;
  });

  // 7. Missing-value CSV
  await writeCsvFile(path.join(fixturesDir, 'missing_values.csv'), 300, (i) => {
    const row = generateRandomRow(i);
    if (i % 2 === 0) row.phone = '';
    if (i % 3 === 0) row.department = '';
    if (i % 4 === 0) row.salary = '';
    return row;
  });

  // 8. Corrupted CSV (malformed quotes and premature lines)
  const corruptContent = `id,first_name,last_name,email,salary\n1,"Unclosed quote,Smith,john@test.com,50000\n2,Emma,Jones,emma@test.com,60000\n3,Corrupted\x00Binary\xFFData\n`;
  fs.writeFileSync(path.join(fixturesDir, 'corrupted.csv'), corruptContent, 'utf-8');
  console.log('Created Corrupted CSV: corrupted.csv');

  console.log('All test fixtures generated successfully in tests/fixtures/');
}

generateAllTestData().catch((err) => {
  console.error('Failed to generate test data:', err);
  process.exit(1);
});
