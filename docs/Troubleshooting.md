# Troubleshooting Guide — Background Job Processing System

## 1. Common Issues and Resolutions

### Issue: `connect ECONNREFUSED 127.0.0.1:5432` (PostgreSQL)
- **Cause**: PostgreSQL service is stopped or port 5432 is unreachable.
- **Resolution**:
  - Verify PostgreSQL service status in Windows Services: `Get-Service *postgres*`
  - Start the service: `Start-Service postgresql-x64-17`
  - In Docker mode, verify container: `docker compose ps postgres`

### Issue: `connect ECONNREFUSED 127.0.0.1:6379` (Redis)
- **Cause**: Redis server is stopped or bound only to internal WSL interface.
- **Resolution**:
  - Verify Redis is running: `wsl redis-cli ping`
  - In `/etc/redis/redis.conf`, ensure `bind 0.0.0.0` and `protected-mode no`.
  - Restart Redis service: `wsl -u root service redis-server restart`

### Issue: `File size exceeds the allowed limit`
- **Cause**: Uploaded file exceeds `MAX_FILE_SIZE_BYTES` (500MB).
- **Resolution**:
  - Increase `MAX_FILE_SIZE_BYTES` in `.env` if your hardware allows larger storage.

### Issue: Job stuck in `PENDING` state
- **Cause**: The background worker process is not running.
- **Resolution**:
  - Start the worker in a separate terminal: `npm run start:worker`
  - Verify BullMQ connection in worker logs.

### Issue: Excel row count limit (1,048,576 rows)
- **Cause**: Microsoft Excel specifications hard-cap worksheets to 1,048,576 rows.
- **Resolution**:
  - For datasets exceeding 1 million rows, select CSV or JSON/JSONL output formats.
