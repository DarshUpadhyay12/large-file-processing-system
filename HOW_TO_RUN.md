# How to Run — Large File Processing System

This guide explains how to set up and run the **Large File Processing System** either with **Docker Compose** (easiest) or **locally with Node.js**.

---

## Option 1: Run with Docker Compose (Recommended)

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (with Docker Compose v2)

### Steps
1. **Clone the repository and enter the project folder:**
   ```bash
   git clone https://github.com/DarshUpadhyay12/large-file-processing-system.git
   cd large-file-processing-system
   ```

2. **Start all 9 containers (PostgreSQL, Redis, 5 microservices, Worker, and Frontend):**
   ```bash
   docker compose up -d --build
   ```

   *(Optional)* Scale background workers horizontally (e.g., 3 workers):
   ```bash
   docker compose up -d --build --scale worker=3
   ```

3. **Check container status and logs:**
   ```bash
   docker compose ps
   docker compose logs -f
   ```

4. **Access the application:**
   - **Frontend Dashboard:** http://localhost:5173
   - **API Gateway:** http://localhost:5000
   - **Swagger API Docs:** http://localhost:5000/api/docs
   - **System Health Check:** http://localhost:5000/health

5. **Stop the containers:**
   ```bash
   docker compose down
   ```

---

## Option 2: Run Locally (Node.js)

### Prerequisites
- **Node.js** v18+ (v20+ recommended)
- **PostgreSQL** 14+ running on port `5432` (with database `large_file_db` created)
- **Redis** 6+ running on port `6379`

### Steps
1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/DarshUpadhyay12/large-file-processing-system.git
   cd large-file-processing-system
   npm install
   ```

2. **Create and configure `.env`:**
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env
     ```
   - **macOS / Linux:**
     ```bash
     cp .env.example .env
     ```
   Verify your PostgreSQL and Redis settings in `.env`:
   ```env
   DB_HOST=127.0.0.1
   DB_PORT=5432
   DB_NAME=large_file_db
   DB_USER=postgres
   DB_PASSWORD=root
   REDIS_HOST=127.0.0.1
   REDIS_PORT=6379
   ```
   > **Note:** Make sure the `large_file_db` database exists in PostgreSQL before running migrations.

3. **Run database migrations:**
   ```bash
   npm run db:migrate
   ```

4. *(Optional)* **Generate sample test datasets:**
   ```bash
   npm run generate:data
   ```

5. **Start the entire system (all microservices, 2 workers, and frontend):**
   ```bash
   npm run dev
   ```

   Or start backend + 1 worker without the frontend:
   ```bash
   npm start
   ```

   Or run services individually in separate terminals:
   ```bash
   npm run start:gateway   # API Gateway (Port 5000)
   npm run start:job       # Job Service (Port 5001)
   npm run start:file      # File Service (Port 5002)
   npm run start:proc      # Processing Service (Port 5003)
   npm run start:report    # Report Service (Port 5004)
   npm run start:workers:2 # 2 Horizontal BullMQ Workers (or start:worker / start:workers:3)
   npm run start:frontend  # React + Vite Frontend (Port 5173)
   ```

6. **Open in browser:**
   - **Frontend Dashboard:** http://localhost:5173
   - **API Gateway:** http://localhost:5000
   - **Swagger API Docs:** http://localhost:5000/api/docs
   - **System Health Check:** http://localhost:5000/health

---

## Running Tests & Benchmarks

Run all automated tests:
```bash
npm test
```

Run unit or integration tests separately:
```bash
npm run test:unit
npm run test:integration
```

Run the worker scaling benchmark:
```bash
npm run benchmark:workers
```

---

## Testing with Postman

1. Open Postman and import:
   - `Large File Processing System.postman_collection.json`
   - `Large File Processing System.postman_environment.json`
2. Select the **Large File Processing System - Local** environment.
3. Run the requests against `http://localhost:5000`.
