# Postman Testing Guide — Background Job Processing System

This guide outlines how to import and execute the comprehensive automated API testing suite using **Postman**.

---

## 1. Postman Files

The test suite is provided in two locations:

| File | Location | Description |
| :--- | :--- | :--- |
| **Collection File** | `Large File Processing System.postman_collection.json` (and `postman/`) | Contains all 15 test requests, automated assertions, and variable extractions. |
| **Environment File** | `Large File Processing System.postman_environment.json` (and `postman/`) | Environment configuration with `baseUrl`, `fileId`, `jobId`, `invalidFileId`. |

---

## 2. Importing into Postman

1. Open Postman.
2. Click **Import** in the upper left corner.
3. Drag and drop both:
   - `Large File Processing System.postman_collection.json`
   - `Large File Processing System.postman_environment.json`
4. In the upper right environment selector, choose **"Large File Processing System - Local"**.

---

## 3. Recommended Execution Order

Execute the collection requests in sequence (or use the **Postman Collection Runner**):

| # | Request Name | Method | Expected Status | Key Validations |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Gateway Health Check | `GET /health` | `200 OK` | Verifies gateway is online. |
| **2** | Service Health Checks | `GET /api/health` | `200 OK` | Verifies all 4 downstream services. |
| **3** | Upload File | `POST /api/v1/files/upload` | `201 Created` | Uploads test CSV, **automatically extracts `fileId`**. |
| **4** | Create Processing Job | `POST /api/v1/jobs` | `202 Accepted` | Submits pipeline job, **automatically extracts `jobId`**. |
| **5** | Get Job Details | `GET /api/v1/jobs/{{jobId}}` | `200 OK` | Checks job metadata and config. |
| **6** | Get Job Status | `GET /api/v1/jobs/{{jobId}}/status` | `200 OK` | Checks lightweight status polling. |
| **7** | Get Job Progress | `GET /api/v1/jobs/{{jobId}}/progress` | `200 OK` | Asserts progress between 0 and 100%. |
| **8** | Get All Jobs | `GET /api/v1/jobs` | `200 OK` | Asserts paginated job history array. |
| **9** | Retry Failed Job | `POST /api/v1/jobs/{{jobId}}/retry` | `200` or `409` | Tests idempotent retry behavior. |
| **10** | Cancel Job | `POST /api/v1/jobs/{{jobId}}/cancel` | `200` or `409` | Tests safe cancellation. |
| **11** | Get Processing Results | `GET /api/v1/jobs/{{jobId}}/results` | `200 OK` | Lists generated artifact objects. |
| **12** | Download Output File | `GET /api/v1/reports/download/{{jobId}}/cleaned_data.csv` | `200` or `404` | Downloads processed artifact. |
| **13** | Get Processing History | `GET /api/v1/jobs/{{jobId}}/history` | `200 OK` | Checks stage audit trail. |
| **14** | Invalid File Upload | `POST /api/v1/files/upload` | `400` or `415` | Negative test: empty body rejection. |
| **15** | Invalid Job Request | `POST /api/v1/jobs` | `400` or `404` | Negative test: invalid fileId rejection. |
