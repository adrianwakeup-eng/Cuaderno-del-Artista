const { app, BrowserWindow, dialog, ipcMain, protocol, session, shell, systemPreferences } = require('electron');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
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

// Native Save As dialog for exporting MP3 / audio / score files cleanly on macOS & Windows
ipcMain.handle('file:save-binary', async (_event, payload) => {
  if (!payload || !payload.bytes) {
    return { saved: false, canceled: false, error: 'Sin datos para guardar.' };
  }
  const defaultName = String(payload.defaultName || 'partitura.mp3').replace(/[<>:"/\\|?*]/g, '-');
  const ext = path.extname(defaultName).replace(/^\./, '').toLowerCase() || 'mp3';
  const defaultDir = app.getPath('music') || app.getPath('downloads') || app.getPath('desktop');
  const result = await dialog.showSaveDialog(mainWindow || undefined, {
    title: payload.title || 'Guardar audio MP3',
    defaultPath: path.join(defaultDir, defaultName),
    filters: [
      { name: payload.filterName || 'Audio MP3', extensions: [ext] },
      { name: 'Todos los archivos', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePath) {
    return { saved: false, canceled: true };
  }
  const buf = Buffer.from(payload.bytes);
  await fs.promises.writeFile(result.filePath, buf);
  return { saved: true, canceled: false, filePath: result.filePath };
});

function runExecFile(bin, args, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true }, (err, _stdout, stderr) => {
      if (err) {
        reject(new Error(stderr ? `${err.message}: ${stderr}` : err.message));
      } else {
        resolve();
      }
    });
  });
}

// Offline OS-native audio transcoder (decodes M4A, AAC, MP4, MOV, CAF, AIFF, WMA, OGG, OPUS, FLAC, 3GP, AMR, MP3 -> 22.05kHz mono WAV)
ipcMain.handle('audio:decode-to-wav', async (_event, payload) => {
  if (!payload || !payload.bytes) {
    throw new Error('No se recibieron datos de audio.');
  }
  const rawBuf = Buffer.from(payload.bytes);
  if (rawBuf.length === 0 || rawBuf.length > 120 * 1024 * 1024) {
    throw new Error('Tamaño de audio no válido (máx. 120 MB).');
  }
  const rawExt = path.extname(String(payload.fileName || '')).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const safeExt = rawExt && rawExt.length <= 8 ? rawExt : '.bin';
  const token = crypto.randomBytes(8).toString('hex');
  const tmpDir = os.tmpdir();
  const inPath = path.join(tmpDir, `cuaderno-audio-in-${token}${safeExt}`);
  const outPath = path.join(tmpDir, `cuaderno-audio-out-${token}.wav`);

  try {
    await fs.promises.writeFile(inPath, rawBuf);
    let converted = false;

    if (process.platform === 'darwin') {
      // macOS built-in CoreAudio converter (handles M4A, AAC, MP4, MOV, CAF, AIFF, ALAC, MP3, WAV, 3GP, AMR, FLAC)
      try {
        await runExecFile('/usr/bin/afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', '-c', '1', inPath, outPath]);
        converted = fs.existsSync(outPath);
      } catch {
        converted = false;
      }
    }

    if (!converted) {
      // Cross-platform ffmpeg fallback if available on system PATH
      const ffmpegBins = process.platform === 'win32'
        ? ['ffmpeg.exe', 'ffmpeg']
        : ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg', 'ffmpeg'];
      for (const bin of ffmpegBins) {
        try {
          await runExecFile(bin, ['-y', '-v', 'error', '-i', inPath, '-vn', '-ac', '1', '-ar', '22050', '-sample_fmt', 's16', outPath]);
          if (fs.existsSync(outPath)) {
            converted = true;
            break;
          }
        } catch {
          // try next binary
        }
      }
    }

    if (!converted && process.platform === 'win32') {
      // Built-in Windows Media Foundation transcoder via PowerShell (handles M4A, AAC, MP4, WMA, MP3, FLAC, WAV without external installs)
      const psScript = [
        'param([string]$inFile, [string]$outFile)',
        'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
        '$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation`1" })[0]',
        '$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncAction" })[0]',
        'function AwaitOp($op, $type) { $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); return $t.Result }',
        'function AwaitAct($act) { $t = $asTaskAction.Invoke($null, @($act)); $t.Wait() }',
        '$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]',
        '$null = [Windows.Media.Transcoding.MediaTranscoder,Windows.Media.Transcoding,ContentType=WindowsRuntime]',
        '$null = [Windows.Media.MediaProperties.MediaEncodingProfile,Windows.Media.MediaProperties,ContentType=WindowsRuntime]',
        '$src = AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($inFile)) ([Windows.Storage.StorageFile])',
        '$dir = [System.IO.Path]::GetDirectoryName($outFile)',
        '$name = [System.IO.Path]::GetFileName($outFile)',
        '$folder = AwaitOp ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($dir)) ([Windows.Storage.StorageFolder])',
        '$dst = AwaitOp ($folder.CreateFileAsync($name, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])',
        '$profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateWav([Windows.Media.MediaProperties.AudioEncodingQuality]::Low)',
        '$profile.Audio = [Windows.Media.MediaProperties.AudioEncodingProperties]::CreatePcm(22050, 1, 16)',
        '$transcoder = New-Object Windows.Media.Transcoding.MediaTranscoder',
        '$prep = AwaitOp ($transcoder.PrepareFileTranscodeAsync($src, $dst, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])',
        'if (-not $prep.CanTranscode) { throw "MediaTranscoder cannot transcode" }',
        'AwaitAct ($prep.TranscodeAsync())',
      ].join('\n');
      try {
        await runExecFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript, '-inFile', inPath, '-outFile', outPath], 60000);
        converted = fs.existsSync(outPath);
      } catch {
        converted = false;
      }
    }

    if (!converted) {
      throw new Error(`No hay decodificador nativo disponible para el formato ${safeExt}.`);
    }

    const wavBuffer = await fs.promises.readFile(outPath);
    return new Uint8Array(wavBuffer.buffer, wavBuffer.byteOffset, wavBuffer.byteLength);
  } finally {
    await fs.promises.unlink(inPath).catch(() => {});
    await fs.promises.unlink(outPath).catch(() => {});
  }
});

// Windows 100% offline native chess voice recognizer (System.Speech.Recognition)
let nativeChessVoiceProc = null;

function stopNativeChessVoice() {
  if (nativeChessVoiceProc) {
    try {
      nativeChessVoiceProc.kill();
    } catch {
      // ignore
    }
    nativeChessVoiceProc = null;
  }
}

ipcMain.handle('chess-voice:start', async () => {
  if (process.platform !== 'win32') {
    return { started: false, reason: 'unsupported-platform' };
  }
  stopNativeChessVoice();

  const psLines = [
    '$OutputEncoding = [System.Text.Encoding]::UTF8',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'Add-Type -AssemblyName System.Speech',
    '$recognizers = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()',
    'if (-not $recognizers -or $recognizers.Count -eq 0) { Write-Output "ERR:NO_RECOGNIZER"; exit 1 }',
    '$esRec = $recognizers | Where-Object { $_.Culture.Name -like "es*" } | Select-Object -First 1',
    '$chosen = if ($esRec) { $esRec } else { $recognizers[0] }',
    '$engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($chosen)',
    '$pieces = New-Object System.Speech.Recognition.Choices @("peon","caballo","alfil","torre","dama","reina","rey")',
    '$files = New-Object System.Speech.Recognition.Choices @("a","b","c","d","e","f","g","h","alfa","be","ce","de","efe","ge","hache")',
    '$ranks = New-Object System.Speech.Recognition.Choices @("uno","dos","tres","cuatro","cinco","seis","siete","ocho","1","2","3","4","5","6","7","8")',
    '$preps = New-Object System.Speech.Recognition.Choices @("a","en","por","hacia")',
    '$actions = New-Object System.Speech.Recognition.Choices @("enroque","enroque corto","enroque largo","deshacer","pista","nueva partida","girar tablero","cancelar","come","captura")',
    // Build grammar choices: piece + square (both orders), square only (both orders), piece only, actions
    '$sqLR = New-Object System.Speech.Recognition.GrammarBuilder; $sqLR.Append($files); $sqLR.Append($ranks)',
    '$sqRL = New-Object System.Speech.Recognition.GrammarBuilder; $sqRL.Append($ranks); $sqRL.Append($files)',
    '$sqAny = New-Object System.Speech.Recognition.Choices @($sqLR, $sqRL)',
    '$move1 = New-Object System.Speech.Recognition.GrammarBuilder; $move1.Append($pieces); $move1.Append($sqAny)',
    '$move2 = New-Object System.Speech.Recognition.GrammarBuilder; $move2.Append($pieces); $move2.Append($preps); $move2.Append($sqAny)',
    '$move3 = New-Object System.Speech.Recognition.GrammarBuilder; $move3.Append($sqAny); $move3.Append($preps); $move3.Append($sqAny)',
    '$move4 = New-Object System.Speech.Recognition.GrammarBuilder; $move4.Append($sqAny)',
    '$move5 = New-Object System.Speech.Recognition.GrammarBuilder; $move5.Append($pieces)',
    '$move6 = New-Object System.Speech.Recognition.GrammarBuilder; $move6.Append($actions)',
    '$root = New-Object System.Speech.Recognition.Choices @($move1, $move2, $move3, $move4, $move5, $move6)',
    '$gb = New-Object System.Speech.Recognition.GrammarBuilder($root)',
    '$gb.Culture = $chosen.Culture',
    '$grammar = New-Object System.Speech.Recognition.Grammar($gb)',
    '$engine.LoadGrammar($grammar)',
    '$engine.SetInputToDefaultAudioDevice()',
    'Write-Output ("READY:" + $chosen.Culture.Name)',
    'while ($true) {',
    '  $res = $engine.Recognize([TimeSpan]::FromSeconds(10))',
    '  if ($res -and $res.Confidence -ge 0.42) {',
    '    Write-Output ("TXT:" + $res.Text)',
    '  }',
    '}',
  ];

  return new Promise((resolve) => {
    let settled = false;
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psLines.join('\n')],
      { windowsHide: true }
    );
    nativeChessVoiceProc = child;

    const finish = (payload) => {
      if (!settled) {
        settled = true;
        resolve(payload);
      }
    };

    const readyTimer = setTimeout(() => {
      if (!settled) {
        stopNativeChessVoice();
        finish({ started: false, reason: 'timeout' });
      }
    }, 3500);

    let lineBuf = '';
    child.stdout.on('data', (chunk) => {
      lineBuf += chunk.toString('utf8');
      const lines = lineBuf.split(/\r?\n/);
      lineBuf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (line.startsWith('READY:')) {
          clearTimeout(readyTimer);
          finish({ started: true, culture: line.slice(6) });
        } else if (line.startsWith('TXT:')) {
          const text = line.slice(4).trim();
          if (text && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('chess-voice:transcript', text);
          }
        } else if (line.startsWith('ERR:')) {
          clearTimeout(readyTimer);
          stopNativeChessVoice();
          finish({ started: false, reason: line.slice(4) });
        }
      }
    });

    child.on('error', () => {
      clearTimeout(readyTimer);
      stopNativeChessVoice();
      finish({ started: false, reason: 'spawn-error' });
    });

    child.on('exit', () => {
      clearTimeout(readyTimer);
      if (nativeChessVoiceProc === child) nativeChessVoiceProc = null;
      finish({ started: false, reason: 'exited' });
    });
  });
});

ipcMain.handle('chess-voice:stop', () => {
  stopNativeChessVoice();
  return { stopped: true };
});

app.setAppUserModelId('com.cuadernodelartista.crochet');

app.whenReady().then(() => {
  // Automatically allow microphone/audioCapture for our offline local app origin
  try {
    const isLocalOrigin = (url) =>
      typeof url === 'string' &&
      (url.startsWith(`${APP_SCHEME}://`) ||
        url.startsWith('http://localhost:') ||
        url.startsWith('http://127.0.0.1:'));

    session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
      const url = requestingOrigin || webContents?.getURL?.() || '';
      if (isLocalOrigin(url) && (permission === 'media' || permission === 'audioCapture' || permission === 'speech-recognition')) {
        return true;
      }
      return false;
    });

    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const url = webContents?.getURL?.() || '';
      if (isLocalOrigin(url) && (permission === 'media' || permission === 'audioCapture' || permission === 'speech-recognition')) {
        if (process.platform === 'darwin' && typeof systemPreferences?.askForMediaAccess === 'function') {
          systemPreferences
            .askForMediaAccess('microphone')
            .then((granted) => callback(Boolean(granted)))
            .catch(() => callback(true));
          return;
        }
        callback(true);
        return;
      }
      callback(false);
    });
  } catch {
    // ignore if session unavailable
  }

  registerAppProtocol();
  void createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('before-quit', () => {
  stopNativeChessVoice();
});

app.on('window-all-closed', () => {
  stopNativeChessVoice();
  if (process.platform !== 'darwin') app.quit();
});
