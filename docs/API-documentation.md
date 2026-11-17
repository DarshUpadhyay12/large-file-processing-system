# API Documentation — Background Job Processing System

The API is accessible directly via the API Gateway on port `5000` or interactive Swagger documentation at `http://localhost:5000/api/docs`.

---

## 1. System Endpoints

### Aggregated Health Check
- **Endpoint**: `GET /health` or `GET /api/health`
- **Description**: Returns aggregated health of all microservices, database, and Redis.
- **Response**:
```json
{
  "status": "healthy",
  "gateway": "healthy",
  "timestamp": "2026-11-17T09:20:00.000Z",
  "services": {
    "job-management-service": { "status": "healthy", "database": "connected" },
    "file-service": { "status": "healthy", "database": "connected" },
    "processing-service": { "status": "healthy", "database": "connected" },
    "report-service": { "status": "healthy", "database": "connected" }
  }
}
```

---

## 2. Job Management Endpoints (Port 5001 via Gateway)

### Create Background Job
- **Endpoint**: `POST /api/v1/jobs`
- **Description**: Creates a new background job and returns immediately with a unique job ID.
- **Request Body**:
```json
{
  "jobType": "csv_excel_processing",
  "fileId": "6c457f92-9382-4fa8-b2a1-e374bb56e01a",
  "outputFormats": ["csv", "excel", "json"],
  "operations": {
    "cleaning": { "enabled": true, "trimWhitespace": true },
    "validation": { "enabled": true, "requiredFields": ["email", "salary"] },
    "deduplication": { "enabled": true, "columns": ["email"], "keep": "first" },
    "filtering": { "enabled": true, "conditions": [{ "column": "salary", "operator": "gte", "value": "50000" }] },
    "sorting": { "enabled": true, "column": "salary", "direction": "desc", "type": "number" },
    "summary": { "enabled": true }
  }
}
```
- **Response** (`202 Accepted`):
```json
{
  "success": true,
  "data": {
    "jobId": "JOB-1001",
    "id": "6c457f92-9382-4fa8-b2a1-e374bb56e01a",
    "status": "PENDING",
    "jobType": "csv_excel_processing",
    "createdAt": "2026-11-17T09:20:00.000Z"
  }
}
```

### Get Job Details
- **Endpoint**: `GET /api/v1/jobs/:id`
- **Response** (`200 OK`): Full job metadata, operations, results, and error counts.

### Get Job Status
- **Endpoint**: `GET /api/v1/jobs/:id/status`
- **Response** (`200 OK`):
```json
{
  "success": true,
  "data": {
    "jobId": "JOB-1001",
    "status": "PROCESSING"
  }
}
```

### Get Job Progress
- **Endpoint**: `GET /api/v1/jobs/:id/progress`
- **Response** (`200 OK`):
```json
{
  "success": true,
  "data": {
    "jobId": "JOB-1001",
    "status": "PROCESSING",
    "progress": 75.0,
    "currentStage": "sorting",
    "processedRecords": 15000,
    "totalRecords": 20000
  }
}
```

### Retry Failed Job
- **Endpoint**: `POST /api/v1/jobs/:id/retry`
- **Response** (`200 OK`): Re-enqueues job to BullMQ.

### Cancel Job
- **Endpoint**: `POST /api/v1/jobs/:id/cancel`
- **Response** (`200 OK`): Cancels job execution.

---

## 3. File Endpoints (Port 5002 via Gateway)

### Upload File
- **Endpoint**: `POST /api/v1/files/upload`
- **Content-Type**: `multipart/form-data`
- **Payload**: `file` (CSV or XLSX up to 500MB)
- **Response** (`201 Created`):
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "id": "8f3e210a-3199-4c8d-8a02-ff7b6381bc20",
    "originalName": "employees.csv",
    "fileSize": 1848464,
    "fileExtension": ".csv",
    "columnHeaders": ["id", "first_name", "last_name", "email", "phone", "salary"]
  }
}
```

### Download Original File
- **Endpoint**: `GET /api/v1/files/:id/download`
- **Response**: Binary file stream.

---

## 4. Report & Download Endpoints (Port 5004 via Gateway)

### Download Generated Result File
- **Endpoint**: `GET /api/v1/reports/download/:jobId/:fileName`
- **Supported File Names**:
  - `cleaned_data.csv`
  - `cleaned_data.xlsx`
  - `cleaned_data.json`
  - `cleaned_data.jsonl`
  - `duplicate_records.csv`
  - `invalid_records.csv`
  - `sorted_data.csv`
  - `filtered_data.csv`
  - `summary.json`
  - `processing_report.pdf`
  - `results_package.zip`

### Get Summary JSON
- **Endpoint**: `GET /api/v1/reports/jobs/:jobId/summary`
- **Response** (`200 OK`): Comprehensive dataset analysis JSON.
