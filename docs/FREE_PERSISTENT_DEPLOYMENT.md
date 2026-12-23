# Free persistent deployment

This deployment profile keeps the application on free tiers and stores uploaded files and generated artifacts in the user's Google Drive. The API still uses local temporary disk while processing; it never treats Render's temporary filesystem as durable storage.

## Free architecture

- Vercel Hobby: React/Vite frontend.
- Render Free Web Service: Docker API gateway, microservices and one background worker in a single service.
- Render Free Key Value: Redis transport/worker heartbeat. It is disposable; PostgreSQL is the source of truth and the worker re-enqueues PENDING/PROCESSING jobs after a restart.
- Neon Free: PostgreSQL. Free allowance currently includes 1 GB Postgres storage, 100 compute-hours/month and 5 GB public network transfer/month. Compute scales to zero after inactivity.
- Google Drive: durable originals and generated artifacts. The Google account's own storage quota applies.

No paid Render, Neon, Vercel or Google Cloud resources are provisioned by this repository. Do not select a paid plan or enable billing upgrades.

## 1. Create a Neon Free database

1. Create a Neon account and a new project on the Free plan.
2. Create/copy the pooled PostgreSQL connection string for the main branch.
3. Keep the connection string private. It is used as Render's `DATABASE_URL`.
4. Do not enable a paid plan or paid add-ons. Neon Free has hard usage limits; when exhausted, writes or compute can be paused until the quota resets.

## 2. Configure Google Drive OAuth

The app uses Drive API OAuth with a refresh token. It does not use a service account, because a service account does not consume the storage quota of a normal consumer Drive account.

1. In Google Cloud Console, create/select a project and enable **Google Drive API**.
2. Configure the OAuth consent screen for your account and create an OAuth client.
3. Obtain an OAuth refresh token with the scope `https://www.googleapis.com/auth/drive.file` and offline access. OAuth Playground can be used with your own OAuth client credentials.
4. Keep the client secret and refresh token private. Never commit them to GitHub.
5. Optionally create a dedicated folder in Drive and supply its folder ID as `GOOGLE_DRIVE_FOLDER_ID`. If omitted, files are created in Drive's root.

Required Render environment variables:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `GOOGLE_DRIVE_FOLDER_ID` (optional)
- `STORAGE_PROVIDER=google_drive`

The Drive adapter uses resumable uploads and downloads files to the Render temporary directory only while previewing or processing. Drive API quota and your Google account's storage quota still apply.

## 3. Deploy backend to Render

1. Connect the GitHub repository to Render.
2. Create a Blueprint from `render.yaml` on branch `feature/free-persistent-storage`.
3. Inspect the plan. It should contain only one Free web service and one Free Key Value instance. It must not create a paid resource or a Render database.
4. Supply `DATABASE_URL` and the Google OAuth variables as secret/manual environment values.
5. Apply only if the plan still shows Free resources.
6. After the first deploy, set `CORS_ORIGIN` to the exact Vercel production origin.

The Docker service listens on port 5000. The service health endpoint is `/health`.

## 4. Deploy frontend to Vercel

Set the Vercel project root directory to `frontend` and configure:
- `VITE_API_BASE_URL=https://YOUR-RENDER-SERVICE.onrender.com`

Deploy the `feature/free-persistent-storage` branch. Use the final Vercel production origin in Render's `CORS_ORIGIN`.

## 5. Verify

1. Open `/health` on Render and confirm all internal services report healthy.
2. Upload a small CSV and confirm a Google Drive object is created.
3. Run cleaning, validation, duplicate removal, filtering, sorting and summary/report exports.
4. Download the original and every output artifact.
5. Upload a small MP4 and test each supported FFmpeg operation.
6. Restart/redeploy the Render service and verify that originals/artifacts remain in Drive and pending jobs are recovered from PostgreSQL.

## Free-tier limitations

- Render Free services sleep after inactivity and may take time to wake. They have limited RAM/CPU and ephemeral local disk.
- Processing is therefore best-effort and temporary scratch files must fit available ephemeral disk.
- Neon Free is limited by compute-hours, Postgres storage and egress. Database compute can scale to zero.
- Google Drive is persistent but bounded by the Google account's available quota and API limits.
- A free-tier deployment is suitable for a demonstration and light use, not guaranteed always-on production or unlimited-size processing.
- The default Render upload limit in this profile is 250 MB. Larger uploads require careful resource testing before increasing it.

## Security

- Store all OAuth credentials and database URLs only in Render/Vercel environment settings.
- Do not make the Drive folder public. Downloads are proxied through the API.
- Rotate OAuth credentials if they are exposed.
- Review file-type validation and authentication before accepting untrusted public traffic.
