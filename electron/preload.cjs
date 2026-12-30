// Brücke zwischen Spiel und Desktop-Hülle: nur das Nötigste (Beenden).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'),
});
