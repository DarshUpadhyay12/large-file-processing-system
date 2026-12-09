# Large File Processing System — Microservice Architecture

A high-performance, production-minded **Background Job Processing System** built using a microservices architecture. The system executes long-running data operations asynchronously in the background without keeping the user waiting, featuring **streaming chunk ingestion**, **memory-conscious operations**, and **external disk-backed sorting** for datasets up to 500MB.

---

## 🌟 Key Features

- **Asynchronous Execution**: Submitting a task (`POST /api/v1/jobs`) returns immediately with a unique Job ID (`JOB-xxxx`) and `PENDING` status while execution continues in background workers.
- **Microservices Architecture**:
  - **API Gateway (Port 5000)**: Central routing, rate limiting, and Swagger documentation.
  - **Job Management Service (Port 5001)**: Job creation, status tracking, progress updates, cancellation, and retry.
  - **File Service (Port 5002)**: Chunked file upload (CSV, XLSX), header inspection, and secure downloads.
  - **Processing Service (Port 5003)**: BullMQ queue manager, retry policies, and extensible processor registry.
  - **Report Service (Port 5004)**: Summary JSON, executive PDF reports, and ZIP packages.
  - **Independent Background Worker**: BullMQ consumer processing large datasets with zero whole-file RAM buffering.
  - **Frontend Dashboard (Port 5173)**: React 18, Vite 6, and Tailwind CSS SaaS dashboard.
- **Six Core Operations (Selectable in 1 Pipeline)**:
  1. **Duplicate Removal**: Column-specific comparison, case sensitivity, keep first/last, separate `duplicate_records.csv`.
  2. **Data Validation**: Required fields, emails, phone numbers, numeric bounds, dates, separate `invalid_records.csv` with `error_reason`.
  3. **Data Cleaning**: Trimming, text normalization, empty value defaults, date format normalization.
  4. **External Sorting**: Sorts datasets larger than RAM using multi-way external merge sort across temporary disk chunks.
  5. **Data Filtering**: Complex multi-condition filtering with `eq`, `neq`, `gt`, `lt`, `between`, `contains`, and `AND`/`OR` logic.
  6. **Data Summary**: Streaming calculation of row counts, missing values, unique values, numeric min/max/avg, generated as `summary.json` and a multi-page PDF executive report.
- **Multi-Format Output Exporters**: CSV, Excel (.xlsx), JSON Array, JSON Lines (.jsonl), PDF report, and bundled ZIP archive.
- **Extensible Processor Registry**: Prepared architecture supporting PDF processing, image processing, video processing, and general computation.
- **Comprehensive API Testing**: Complete Postman Collection (15 requests) and Environment file included.

---

## 🚀 Quick Start

> For detailed step-by-step setup instructions (Docker & Local), see **[HOW_TO_RUN.md](./HOW_TO_RUN.md)**.

### 1. Prerequisites
- Node.js v18+ (tested on v25.2.1)
- PostgreSQL running on port 5432
- Redis running on port 6379

### 2. Install Dependencies
```bash
npm install
```

### 3. Setup Database & Environment
```bash
# Verify .env settings (DB_HOST, DB_USER, DB_PASSWORD, REDIS_HOST)
npm run db:migrate
npm run generate:data
```

### 4. Start the Application
Run all microservices, worker, and frontend concurrently:
```bash
npm run dev
```

Or run with Docker Compose:
```bash
docker compose up -d --build
```

---

## 🌐 URLs

| Service / Interface | URL |
| :--- | :--- |
| **Frontend SaaS Dashboard** | [http://localhost:5173](http://localhost:5173) |
| **API Gateway** | [http://localhost:5000](http://localhost:5000) |
| **Swagger / OpenAPI Documentation** | [http://localhost:5000/api/docs](http://localhost:5000/api/docs) |
| **System Health Check** | [http://localhost:5000/health](http://localhost:5000/health) |

---

## 🧪 Automated Testing & Performance

Execute the automated test suite covering unit tests, full pipeline integration, and 20,000-row memory benchmarks:

```bash
npm run test
```

### Performance Benchmark Results (20,000 Rows):
- **Throughput**: ~4,787 rows/second
- **Total Execution Time**: 4.18 seconds
- **Memory Heap Delta**: 53.12 MB (Streaming execution without memory spikes)
- **External Merge Sort**: 4-way disk merge successfully sorted 20,000 records.

---

## 📮 Postman Testing (Mandatory Suite)

Import the provided files into Postman:
- Collection: `Large File Processing System.postman_collection.json`
- Environment: `Large File Processing System.postman_environment.json`

Select the **"Large File Processing System - Local"** environment and run the 15 requests in sequence.

---

## 📁 Project Structure

```
D:\Large-File-Processing-System/
├── services/
│   ├── api-gateway/            # Port 5000 (Routing, Swagger, Rate Limiter)
│   ├── job-service/            # Port 5001 (Job Creation, Status, Progress, History)
│   ├── file-service/           # Port 5002 (Uploads, Header Inspection, Downloads)
│   ├── processing-service/     # Port 5003 (BullMQ Queue Coordination, Modules)
│   ├── report-service/         # Port 5004 (PDF Reports, Summary JSON, ZIP Packaging)
│   └── worker/                 # Independent BullMQ Worker & Streaming Engine
├── shared/                     # Config, Sequelize Models, Migrations, Queue Client
├── frontend/                   # React 18 + Vite 6 + Tailwind CSS Dashboard
├── docker/                     # Dockerfiles and Nginx configuration
├── postman/                    # Postman Collection and Environment files
├── scripts/                    # Test data generation scripts
├── tests/                      # Unit, Integration, and Performance tests
├── docs/                       # Complete Architecture & Operation Guides
├── uploads/                    # Secure uploaded raw datasets
├── outputs/                    # Processed results, reports, and ZIP packages
├── temp/                       # Scratch disk space for external sorting chunks
├── docker-compose.yml          # Complete 9-service orchestration
└── package.json                # Root package configuration
```
