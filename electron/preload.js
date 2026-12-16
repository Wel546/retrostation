const { contextBridge, ipcRenderer } = require('electron');
// Ponte segura entre a interface e o Node: pastas de jogos e de saves
contextBridge.exposeInMainWorld('retroDesktop', {
  pickFolder: () => ipcRenderer.invoke('retro:pick'),
  allow: d => ipcRenderer.invoke('retro:allow', d),
  list: d => ipcRenderer.invoke('retro:list', d),
  readFile: (d, n) => ipcRenderer.invoke('retro:read', d, n),
  writeFile: (d, n, u8) => ipcRenderer.invoke('retro:write', d, n, u8)
});
