import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

export async function captureScreenshot(url, outputPath, options = {}) {
  const { width = 1920, height = 1080, waitMs = 2000 } = options;
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

  // Ensure output dir exists
  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const port = 9222 + Math.floor(Math.random() * 100);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    `--window-size=${width},${height}`
  ]);

  try {
    // Wait for Chrome CDP to be available
    let versionData = null;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`);
        if (res.ok) {
          versionData = await res.json();
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }

    if (!versionData) {
      throw new Error('Chrome CDP port did not respond');
    }

    // Create a new target page
    const newTabRes = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
    const tabData = await newTabRes.json();
    const wsUrl = tabData.webSocketDebuggerUrl;

    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    let msgId = 1;
    function sendCommand(method, params = {}) {
      return new Promise((resolve) => {
        const id = msgId++;
        const handler = (evt) => {
          const res = JSON.parse(evt.data);
          if (res.id === id) {
            ws.removeEventListener('message', handler);
            resolve(res.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    // Enable Page and Network domains
    await sendCommand('Page.enable');
    await sendCommand('Network.enable');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false
    });

    // Navigate to URL
    await sendCommand('Page.navigate', { url });

    // Wait for page load and React hydration / API fetch
    await new Promise((r) => setTimeout(r, waitMs));

    // Capture screenshot
    const screenshotData = await sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    });

    if (!screenshotData || !screenshotData.data) {
      throw new Error('No screenshot data returned from Chrome CDP');
    }

    const buffer = Buffer.from(screenshotData.data, 'base64');
    fs.writeFileSync(outputPath, buffer);
    console.log(`Saved screenshot: ${outputPath} (${(buffer.length / 1024).toFixed(1)} KB)`);

    ws.close();
    return outputPath;
  } finally {
    try {
      chromeProc.kill('SIGKILL');
    } catch {}
  }
}

// CLI test
if (process.argv[1] && process.argv[1].includes('capture-screenshot.js')) {
  const url = process.argv[2] || 'http://localhost:5173';
  const out = process.argv[3] || 'screenshots/01_main_dashboard.png';
  captureScreenshot(url, out)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
