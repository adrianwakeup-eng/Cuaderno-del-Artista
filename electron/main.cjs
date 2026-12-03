const { app, BrowserWindow, ipcMain, protocol, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4',
  '.gz': 'application/gzip',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
};

const APP_SCHEME = 'app';
const APP_HOST = 'cuaderno-del-artista';

// Register custom privileged scheme BEFORE app.whenReady()
// Gives a fixed secure origin (IndexedDB/localStorage persist forever) with zero file:// bugs and zero firewall popups.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;

// Prevent multiple instances on Windows when clicking desktop shortcut again
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function resolveIconPath() {
  const filename = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const candidates = [
    path.join(__dirname, filename).replace('app.asar', 'app.asar.unpacked'),
    path.join(__dirname, filename),
    path.join(__dirname, '..', 'dist', 'app-icon.ico'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function registerAppProtocol() {
  const distDir = path.resolve(__dirname, '..', 'dist');

  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const reqUrl = new URL(request.url);
      let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (!relPath) {
        relPath = 'index.html';
      }

      const targetPath = path.resolve(distDir, relPath);
      const relativeCheck = path.relative(distDir, targetPath);
      if (relativeCheck.startsWith('..') || path.isAbsolute(relativeCheck)) {
        return new Response('Forbidden', { status: 403 });
      }

      let fileToServe = targetPath;
      let existsAsFile = false;
      try {
        const stat = await fs.promises.stat(targetPath);
        existsAsFile = stat.isFile();
      } catch {
        existsAsFile = false;
      }

      if (!existsAsFile) {
        // If URL looks like a static asset with extension, return 404; otherwise SPA fallback to index.html
        if (path.extname(relPath)) {
          return new Response('Not Found', { status: 404 });
        }
        fileToServe = path.join(distDir, 'index.html');
      }

      const stat = await fs.promises.stat(fileToServe);
      const totalSize = stat.size;
      const ext = path.extname(fileToServe).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=31536000';

      const rangeHeader = request.headers.get('range');
      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const parts = rangeHeader.replace(/bytes=/, '').split('-');
        const start = parts[0] ? parseInt(parts[0], 10) : 0;
        const end = parts[1] ? Math.min(parseInt(parts[1], 10), totalSize - 1) : totalSize - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${totalSize}` },
          });
        }
        const chunkLen = end - start + 1;
        const buf = Buffer.allocUnsafe(chunkLen);
        const fh = await fs.promises.open(fileToServe, 'r');
        try {
          await fh.read(buf, 0, chunkLen, start);
        } finally {
          await fh.close();
        }
        return new Response(buf, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkLen),
            'Cache-Control': cacheControl,
          },
        });
      }

      const data = await fs.promises.readFile(fileToServe);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(totalSize),
          'Cache-Control': cacheControl,
        },
      });
    } catch (err) {
      return new Response(`Error cargando recurso: ${String(err)}`, {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  });
}

async function createWindow() {
  const iconPath = resolveIconPath();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    frame: true,
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#1b1109',
    icon: iconPath,
    title: 'Cuaderno del Artista — Estudio de Crochet',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Clean native Windows window without File/Edit/View menu bar
  mainWindow.setMenu(null);

  // Disable Chromium's native visual pinch-zoom so Windows touchscreen pinch gestures
  // (e.g. ASUS VivoBook) go cleanly and smoothly to the app's own 25%-800% canvas zoom
  // without stalling or fighting the OS compositor.
  const lockNativeVisualZoom = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      const result = mainWindow.webContents.setVisualZoomLevelLimits(1, 1);
      if (result && typeof result.catch === 'function') {
        result.catch(() => {});
      }
      mainWindow.webContents.setZoomFactor(1);
    } catch {
      // ignore if webContents is not ready yet
    }
  };
  mainWindow.webContents.on('did-finish-load', lockNativeVisualZoom);
  mainWindow.webContents.on('did-navigate', lockNativeVisualZoom);

  let shown = false;
  const revealWindow = () => {
    if (!shown && mainWindow && !mainWindow.isDestroyed()) {
      shown = true;
      mainWindow.show();
    }
  };

  mainWindow.once('ready-to-show', revealWindow);
  // Guarantee window always becomes visible even if a font request is slow offline
  setTimeout(revealWindow, 2200);

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
  });

  // Open external links safely in default Windows browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(`${APP_SCHEME}://`) || url.startsWith('http://localhost:') || url.startsWith('http://127.0.0.1:')) {
      return { action: 'allow' };
    }
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Useful Windows shortcuts: F11 fullscreen, Ctrl+R reload, F12 DevTools
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow?.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === 'F12') {
      event.preventDefault();
      mainWindow?.webContents.toggleDevTools();
    } else if ((input.control || input.meta) && input.key.toLowerCase() === 'r') {
      event.preventDefault();
      mainWindow?.webContents.reload();
    }
  });

  // Show a readable recovery screen if loading fails
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    revealWindow();
    const safeDesc = String(errorDescription || 'Error desconocido').replace(/[<>&"]/g, '');
    mainWindow?.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(
        `<!doctype html><html lang="es"><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#1b1109;color:#f6e2be;font-family:Segoe UI,sans-serif;text-align:center;padding:24px;">
          <div style="max-width:460px;background:#2b1509;border:1px solid #c9954c;border-radius:16px;padding:28px;">
            <h2 style="margin-top:0;color:#ffebc2;">No se pudo cargar Cuaderno del Artista</h2>
            <p style="font-size:14px;color:#dfc499;">Código ${errorCode}: ${safeDesc}</p>
            <button onclick="location.href='${APP_SCHEME}://${APP_HOST}/'" style="margin-top:12px;padding:10px 20px;border:none;border-radius:8px;background:#b87b24;color:#fff;font-weight:600;cursor:pointer;">Reintentar</button>
          </div>
        </body></html>`
      )}`
    );
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    await mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/`);
  }
}

ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('window:close', () => mainWindow?.close());
ipcMain.on('window:toggle-fullscreen', () => {
  if (!mainWindow) return;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
});
ipcMain.handle('window:is-maximized', () => Boolean(mainWindow?.isMaximized()));

app.setAppUserModelId('com.cuadernodelartista.crochet');

app.whenReady().then(() => {
  registerAppProtocol();
  void createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
