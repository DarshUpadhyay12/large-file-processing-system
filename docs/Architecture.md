# Architecture Documentation — Background Job Processing System

## 1. System Overview

The **Background Job Processing System** is a distributed, microservice-based architecture engineered to handle any long-running asynchronous operation without blocking clients. While designed generically to support diverse workloads (computational simulations, document conversions, media transformations), **Module 1 (Large CSV and Excel Processing)** is the primary reference implementation featuring streaming chunk-based ingestion, memory-conscious operations, and external disk-backed sorting.

---

## 2. Microservice Topology & Port Allocations

| Service | Port | Description & Responsibilities |
| :--- | :--- | :--- |
| **API Gateway** | `5000` | Reverse proxy, request routing, rate limiting, request validation, CORS, Swagger UI documentation aggregation, central error handling, and health aggregation. |
| **Job Management Service** | `5001` | Asynchronous job creation (`POST /api/v1/jobs`), deterministic job ID generation, job status and progress tracking, history, cancellation, and retry orchestration. |
| **File Service** | `5002` | Multipart upload handling (up to 500MB), MIME/extension validation, UUID safe naming, path traversal prevention, header inspection, and safe file download endpoints. |
| **Processing Service** | `5003` | BullMQ queue coordination, job configuration management, extensible processor module registry, retry policies, and queue telemetry. |
| **Report Service** | `5004` | Executive PDF report generation, JSON summary computation, ZIP result package creation, output artifact storage metadata, and secure binary streaming downloads. |
| **Background Worker** | N/A | Autonomous, decoupled worker process consuming jobs from Redis via BullMQ with configurable concurrency, streaming chunk-based processing, and graceful shutdown. |
| **Frontend Dashboard** | `5173` | React 18 SaaS dashboard built with Vite and Tailwind CSS. |

---

## 3. Asynchronous Job Lifecycle

```
[Client / Postman]
       │
       ▼ (1) POST /api/v1/jobs (immediate)
[API Gateway: 5000]
       │
       ▼ (2) Proxy
[Job Management Service: 5001]
       ├─► (3) Persist Job in PostgreSQL (Status: PENDING)
       ├─► (4) Enqueue to Redis via BullMQ
       └─► (5) Return 202 Accepted: { "jobId": "JOB-1001", "status": "PENDING" }
                                    ▲
                         User is free immediately!
                                    │
       ┌────────────────────────────┘
       ▼ (Worker processes in background)
[BullMQ Worker Process]
       ├─► (6) Consume Job from Redis Queue
       ├─► (7) Update PostgreSQL Status -> PROCESSING (1%)
       ├─► (8) Stream Large File in configurable Chunks
       ├─► (9) Execute Modular Pipeline (Clean -> Validate -> Dedup -> Filter -> Sort)
       ├─► (10) Generate Outputs (CSV, XLSX, JSON, JSONL, PDF, ZIP)
       ├─► (11) Update PostgreSQL Status -> COMPLETED (100%)
       └─► (12) Clean up temporary chunk files
```

---

## 4. Large File Processing Guarantees

1. **Zero Whole-File In-Memory Buffering**: Files are streamed using Node.js readable streams (`fs.createReadStream`, `csv-parse`, and `exceljs.stream.xlsx.WorkbookReader`).
2. **Backpressure Handling**: Writers monitor stream `.write()` drains to throttle stream consumption when internal buffers fill up.
3. **Memory-Conscious Deduplication**: 128-bit cryptographic MD5 hashing allows tracking hundreds of thousands of unique records within small RAM footprints.
4. **External Sorting for Datasets Exceeding RAM**: Datasets too large for memory are split into sorted temporary chunks on disk (`temp/`) and merged using a **K-Way Merge Heap**, ensuring dataset-wide sorting without exceeding memory limits.
5. **Temporary Storage Cleanup**: Intermediate sorting files are automatically deleted upon job finalization or failure.

---

## 5. Extensible Processor Registry Pattern

The worker architecture avoids coupling to CSV/Excel alone by utilizing an extensible `ProcessorRegistry`:

```javascript
class ProcessorRegistry {
  register(processor) { ... }
  get(jobType) { ... }
}
```

Registered Modules:
- `csv_excel_processing`: Full 6-operation streaming pipeline.
- `pdf_processing`: Extensible PDF operations (merge, split, extract text).
- `image_processing`: Extensible image transformations (resize, compress, format convert).
- `video_processing`: Extensible video operations (compression, format convert, thumbnails).
- `general_compute`: Generic long-running compute jobs with progress reporting and cancellation.
