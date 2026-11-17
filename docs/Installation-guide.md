# Installation and Local Development Guide

## 1. System Requirements

- **Operating System**: Windows 10/11, macOS, or Linux
- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **PostgreSQL**: PostgreSQL 14+ (Local service or Docker container)
- **Redis**: Redis 6+ (Local service, WSL2, or Docker container)
- **Disk Space**: At least 5GB free for file storage and temporary sort chunks.

---

## 2. Quick Local Setup

### Step 1: Clone or Navigate to Directory
```bash
cd D:\Large-File-Processing-System
```

### Step 2: Install Node Dependencies
```bash
npm install
```

### Step 3: Configure Environment Variables
Copy the template and verify database and redis credentials:
```bash
copy .env.example .env
```
Ensure your PostgreSQL credentials in `.env` match your local instance:
```env
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=large_file_db
DB_USER=postgres
DB_PASSWORD=root
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
```

### Step 4: Run Database Migrations
```bash
npm run db:migrate
```

### Step 5: Generate Test Fixtures
```bash
npm run generate:data
```
Creates `small.csv`, `medium.csv`, `large.csv` (20,000 rows), `sample_excel.xlsx`, `duplicate_heavy.csv`, `invalid_records.csv`, and `missing_values.csv` in `tests/fixtures/`.

### Step 6: Start All Services & Worker
Run all microservices, worker, and frontend concurrently:
```bash
npm run dev
```

Or start individual services independently:
```bash
npm run start:gateway  # Port 5000
npm run start:job      # Port 5001
npm run start:file     # Port 5002
npm run start:proc     # Port 5003
npm run start:report   # Port 5004
npm run start:worker   # BullMQ Consumer
npm run start:frontend # Port 5173
```

---

## 3. URLs

- **Frontend Dashboard**: [http://localhost:5173](http://localhost:5173)
- **API Gateway**: [http://localhost:5000](http://localhost:5000)
- **Swagger Documentation**: [http://localhost:5000/api/docs](http://localhost:5000/api/docs)
- **System Health Check**: [http://localhost:5000/health](http://localhost:5000/health)
