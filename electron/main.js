const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'www');
const MIME = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
// Pastas escolhidas pelo usuário (jogos e saves). Só elas podem ser lidas ou gravadas.
const allowed = new Set();
const okDir = d => typeof d === 'string' && allowed.has(path.resolve(d));
const okName = n => typeof n === 'string' && n && n !== '..' && !/[\\/]/.test(n);
ipcMain.handle('retro:pick', async e => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0]; allowed.add(path.resolve(p));
  return { path: p, name: path.basename(p) || p };
});
ipcMain.handle('retro:allow', (e, d) => { if (typeof d === 'string' && fs.existsSync(d)) { allowed.add(path.resolve(d)); return true; } return false; });
ipcMain.handle('retro:list', (e, d) => {
  if (!okDir(d)) return [];
  try { return fs.readdirSync(d, { withFileTypes: true }).filter(x => x.isFile()).map(x => x.name); } catch (er) { return []; }
});
ipcMain.handle('retro:read', (e, d, n) => {
  if (!okDir(d) || !okName(n)) return null;
  try { return fs.readFileSync(path.join(d, n)); } catch (er) { return null; }
});
ipcMain.handle('retro:write', (e, d, n, u8) => {
  if (!okDir(d) || !okName(n)) throw new Error('pasta não liberada');
  fs.writeFileSync(path.join(d, n), Buffer.from(u8)); return true;
});
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const server = http.createServer((q, r) => {
  // jogos das pastas escolhidas, entregues em stream (só para a própria interface)
  if (q.url.startsWith('/_rom?')) {
    const u = new URL(q.url, 'http://x'), dir = u.searchParams.get('dir'), name = u.searchParams.get('name');
    const site = q.headers['sec-fetch-site'];
    if ((site && site !== 'same-origin') || !okDir(dir) || !okName(name)) { r.writeHead(403); return r.end(); }
    const f = path.join(dir, name);
    fs.stat(f, (e, st) => {
      if (e || !st.isFile()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size });
      fs.createReadStream(f).on('error', () => r.destroy()).pipe(r);
    });
    return;
  }
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d);
  });
});
const PORT = 38541; // porta fixa: o navegador interno guarda as ROMs por endereço
function open() {
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ fullscreen: true, autoHideMenuBar: true, backgroundColor: '#05060a', webPreferences: { backgroundThrottling: false, preload: path.join(__dirname, 'preload.js') } });
  w.loadURL('http://127.0.0.1:' + PORT + '/');
  w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') w.setFullScreen(!w.isFullScreen()); });
}
server.on('error', () => app.quit());
server.listen(PORT, '127.0.0.1', () => app.whenReady().then(open));
app.on('window-all-closed', () => app.quit());
