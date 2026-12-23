# Google Drive storage setup

The backend uses OAuth refresh-token authentication. It cannot create the Google OAuth client or grant access to a Drive account automatically.

## 1. Create a Google Cloud project

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Select or create a project.
3. Enable the **Google Drive API**.
4. Configure the Google Auth consent screen. While the app is in testing mode, add the Google account that owns the Drive as a test user.

## 2. Create OAuth credentials

1. In Google Auth Platform, open **Clients** and create an OAuth client.
2. Choose **Web application**.
3. For the OAuth Playground flow, add this authorized redirect URI: `https://developers.google.com/oauthplayground`.
4. Save the generated client ID and client secret.

Official instructions: [Create access credentials](https://developers.google.com/workspace/guides/create-credentials) and [OAuth 2.0 for web server applications](https://developers.google.com/identity/protocols/oauth2/web-server).

## 3. Generate an offline refresh token

1. Open [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/).
2. Open its settings and enable **Use your own OAuth credentials**. Enter the client ID and client secret.
3. In Step 1, request the scope `https://www.googleapis.com/auth/drive.file`.
4. Authorize with the Google account that should own the uploaded files.
5. Exchange the authorization code in Step 2 and copy the **refresh token**. The flow must use offline access so that the backend can obtain new access tokens without the browser session.
6. Keep the refresh token private. Never paste it into GitHub, source code, or chat.

Google documents offline access and refresh tokens in its [OAuth web-server guide](https://developers.google.com/identity/protocols/oauth2/web-server#offline).

## 4. Configure Render

Open the [Render service environment settings](https://dashboard.render.com/web/srv-dclov1s0916s73a1t310) and add/update:

- `STORAGE_PROVIDER=google_drive`
- `GOOGLE_CLIENT_ID` = OAuth client ID
- `GOOGLE_CLIENT_SECRET` = OAuth client secret
- `GOOGLE_REFRESH_TOKEN` = refresh token
- `GOOGLE_DRIVE_FOLDER_ID` = optional; leave blank initially to store files in Drive root

Save changes and deploy the service. Do not commit these values to GitHub or put them in `.env.example`.

## 5. Verify

After deployment:

- `GET /api/v1/processing/storage` should report `configured: true`.
- Upload a small test file from the website.
- Confirm the file appears in the selected Drive account.
- Run a small processing job and download its output.

The diagnostic endpoint returns missing variable names only. It never returns credential values.
