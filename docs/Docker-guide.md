# Docker Deployment Guide — Background Job Processing System

## 1. Overview

The entire microservice suite, datastores, background workers, and frontend dashboard can be orchestrated with a single Docker Compose command.

Services configured:
1. `postgres` (PostgreSQL 17 Alpine)
2. `redis` (Redis 7 Alpine)
3. `api-gateway` (Port 5000)
4. `job-service` (Port 5001)
5. `file-service` (Port 5002)
6. `processing-service` (Port 5003)
7. `report-service` (Port 5004)
8. `worker` (Independent BullMQ Consumer)
9. `frontend` (Port 5173 mapped to Nginx Port 80)

---

## 2. Running with Docker Compose

### Start the entire stack in detached mode:
```bash
docker compose up -d --build
```

### View container status:
```bash
docker compose ps
```

### View live logs for all microservices:
```bash
docker compose logs -f
```

### View logs for a specific service (e.g. background worker):
```bash
docker compose logs -f worker
```

### Stop the entire stack:
```bash
docker compose down
```

---

## 3. Storage Persistence

Persistent data volumes are configured so data survives container restarts:
- `postgres_data`: Persistent PostgreSQL database records.
- `redis_data`: Redis append-only / snapshots.
- `uploads_data`: Raw uploaded datasets shared across File Service and Worker.
- `outputs_data`: Processed datasets, summary reports, and ZIP archives shared across Report Service and Worker.
- `temp_data`: Scratch disk space for external sorting chunks.
