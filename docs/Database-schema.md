# Database Schema Documentation — Background Job Processing System

The system uses **PostgreSQL 17** with **Sequelize ORM** managing migrations and schema definitions. Large binary files are stored on disk / volumes, while metadata and operational metrics are persisted in relational tables.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    files ||--o{ processing_jobs : "has"
    processing_jobs ||--o{ job_operations : "executes"
    processing_jobs ||--o{ processing_results : "generates"
    processing_jobs ||--o{ job_errors : "logs"

    files {
        uuid id PK
        string original_name
        string stored_name
        text file_path
        bigint file_size
        string mime_type
        string file_extension
        integer row_count
        jsonb column_headers
        string status
        timestamp created_at
        timestamp updated_at
    }

    processing_jobs {
        uuid id PK
        string custom_job_id UK
        string job_type
        uuid file_id FK
        string status
        integer priority
        float progress
        string current_stage
        integer total_records
        integer processed_records
        integer successful_records
        integer failed_records
        integer duplicate_records
        jsonb config
        text error_message
        timestamp started_at
        timestamp completed_at
        integer duration_ms
        timestamp created_at
        timestamp updated_at
    }

    job_operations {
        uuid id PK
        uuid job_id FK
        string operation_name
        integer operation_order
        string status
        jsonb parameters
        integer records_in
        integer records_out
        integer duration_ms
        timestamp created_at
        timestamp updated_at
    }

    processing_results {
        uuid id PK
        uuid job_id FK
        string file_type
        string file_name
        text file_path
        bigint file_size
        string mime_type
        string download_url
        integer record_count
        timestamp created_at
        timestamp updated_at
    }

    job_errors {
        uuid id PK
        uuid job_id FK
        integer row_number
        string column_name
        string error_code
        text error_message
        jsonb raw_data
        timestamp created_at
    }
```

---

## 2. Table Specifications

### `files`
- Primary key: `id` (UUID v4)
- Indexes: `status`, `created_at`
- Stores metadata of original uploaded datasets.

### `processing_jobs`
- Primary key: `id` (UUID v4)
- Unique key: `custom_job_id` (e.g. `JOB-1001`)
- Foreign key: `file_id` -> `files.id` (ON DELETE CASCADE, Nullable for compute tasks)
- Indexes: `custom_job_id`, `job_type`, `file_id`, `status`, `created_at`
- Status enum values: `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`

### `job_operations`
- Primary key: `id` (UUID v4)
- Foreign key: `job_id` -> `processing_jobs.id` (ON DELETE CASCADE)
- Tracks stage-by-stage pipeline execution metrics (`records_in`, `records_out`, duration).

### `processing_results`
- Primary key: `id` (UUID v4)
- Foreign key: `job_id` -> `processing_jobs.id` (ON DELETE CASCADE)
- Records generated output artifacts: `cleaned_data`, `duplicate_records`, `invalid_records`, `sorted_data`, `filtered_data`, `summary_json`, `report_pdf`, `bundle_zip`.

### `job_errors`
- Primary key: `id` (UUID v4)
- Foreign key: `job_id` -> `processing_jobs.id` (ON DELETE CASCADE)
- Captures row-level validation errors with exact row numbers, column names, error codes, and raw JSON row data.
