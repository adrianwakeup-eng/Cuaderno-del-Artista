const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  toggleFullscreen: () => ipcRenderer.send('window:toggle-fullscreen'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  decodeAudioToWav: (bytes, fileName) => ipcRenderer.invoke('audio:decode-to-wav', { bytes, fileName }),
  saveBinaryFile: (bytes, defaultName, options) =>
    ipcRenderer.invoke('file:save-binary', { bytes, defaultName, ...(options || {}) }),
  startNativeChessVoice: () => ipcRenderer.invoke('chess-voice:start'),
  stopNativeChessVoice: () => ipcRenderer.invoke('chess-voice:stop'),
  onNativeChessVoiceTranscript: (callback) => {
    const handler = (_event, transcript) => callback(String(transcript || ''));
    ipcRenderer.on('chess-voice:transcript', handler);
    return () => ipcRenderer.removeListener('chess-voice:transcript', handler);
  },
  onMaximizedChange: (callback) => {
    const handler = (_event, maximized) => callback(Boolean(maximized));
    ipcRenderer.on('window:maximized-change', handler);
    return () => ipcRenderer.removeListener('window:maximized-change', handler);
  },
});
