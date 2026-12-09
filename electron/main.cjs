/* eslint-disable @typescript-eslint/no-require-imports -- Electron main process is CommonJS. */
const { app, BrowserWindow, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const os = require('node:os');

let server;
let window;
let quitting = false;
let origin;
let serverReady = false;

async function migrateData(destination) {
  if (process.platform !== 'linux') return;
  const source = path.join(os.homedir(), 'Downloads', 'av-paper-reader', 'data', 'local-documents');
  try { await fs.access(destination); return; } catch (e) { if (e.code !== 'ENOENT') throw e; }
  try { await fs.access(source); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  const lock = path.join(source, '.database-lock');
  const deadline = Date.now() + 15000;
  while (true) {
    try { await fs.mkdir(lock); break; }
    catch (e) {
      if (e.code !== 'EEXIST' || Date.now() > deadline) throw new Error('原论文库正在使用，无法安全复制。请关闭其他阅读器后重试。');
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  // Keep the lock fresh while large PDF collections are copied.
  const heartbeat = setInterval(() => fs.utimes(lock, new Date(), new Date()).catch(() => {}), 10000);
  const temp = `${destination}.migration-${process.pid}`;
  try {
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.cp(source, temp, { recursive: true, errorOnExist: true, force: false,
      filter: sourcePath => sourcePath !== lock });
    await fs.rename(temp, destination);
  } finally {
    clearInterval(heartbeat);
    await fs.rm(temp, { recursive: true, force: true });
    await fs.rmdir(lock);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.on('error', reject);
    listener.listen(0, '127.0.0.1', () => {
      const port = listener.address().port;
      listener.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForServer(url) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error('本地服务提前退出。');
    if (!serverReady) { await new Promise(resolve => setTimeout(resolve, 100)); continue; }
    const ready = await new Promise(resolve => {
      const request = http.get(url, res => { res.resume(); resolve(true); });
      request.setTimeout(1000, () => request.destroy());
      request.on('error', () => resolve(false));
    });
    if (ready) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('本地服务启动超时。');
}

function openExternal(url) {
  try { if (['https:', 'http:'].includes(new URL(url).protocol)) void shell.openExternal(url); } catch { /* invalid URL */ }
}

async function start() {
  const dataDir = path.join(app.getPath('userData'), 'local-documents');
  await migrateData(dataDir);
  const serverDir = app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(app.getAppPath(), '.desktop-build', 'server');
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [path.join(serverDir, 'server.js')], {
    cwd: serverDir, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production', HOSTNAME: '127.0.0.1', PORT: String(port), APP_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  server.stdout.on('data', chunk => { const output = String(chunk); if (output.includes('Ready')) serverReady = true; console.log(output); });
  server.stderr.on('data', chunk => console.error(String(chunk)));
  server.on('error', error => console.error('Local server error:', error));
  server.on('exit', () => { if (!quitting && window) { dialog.showErrorBox('阅读器服务已停止', '本地服务意外退出，请重新打开应用。'); app.quit(); } });
  await waitForServer(origin);
  window = new BrowserWindow({ width: 1400, height: 950, minWidth: 800, minHeight: 600, title: '论文阅读器', webPreferences: { backgroundThrottling: false, contextIsolation: true, nodeIntegration: false, sandbox: true } });
  window.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (event, url) => {
    try { if (new URL(url).origin === origin) return; } catch { /* blocked */ }
    event.preventDefault(); openExternal(url);
  });
  await window.loadURL(origin);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.whenReady().then(start).catch(error => { dialog.showErrorBox('无法启动论文阅读器', String(error.message || error)); app.quit(); });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { quitting = true; if (server && server.exitCode === null) server.kill(); });
}
