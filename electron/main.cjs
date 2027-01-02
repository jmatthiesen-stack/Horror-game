// Desktop-Hülle für Windows: startet den Spielserver lokal und öffnet das Spiel in einem Fenster.
const { app, BrowserWindow, Menu, session, ipcMain, shell, dialog } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PORT = 8787;
process.env.PORT = String(PORT);
// Im Paket liegt Three.js (mit Beispiel-Modulen) als Zusatzressource neben dem Archiv
if (require('electron').app.isPackaged) process.env.THREE_DIR = path.join(process.resourcesPath, 'three');

let win = null;

async function startServer() {
  // server.js startet beim Import selbst den HTTP- und WebSocket-Server
  const serverFile = path.join(__dirname, '..', 'server.js');
  await import(pathToFileURL(serverFile).href);
}

function loadGame(attempt = 0) {
  win.loadURL(`http://localhost:${PORT}/`).catch(() => {
    if (attempt < 20) setTimeout(() => loadGame(attempt + 1), 250);
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    title: 'The Curse of Blackwood Forest',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#05070a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  // Links (z. B. der Update-Hinweis) im Browser öffnen, nicht im Spielfenster
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  Menu.setApplicationMenu(null);
  loadGame();
}

// Selbst-Update: prüft GitHub-Releases, lädt neue Version im Hintergrund und
// installiert sie beim nächsten Beenden. Nur im installierten Programm (nicht bei "electron .").
function setupAutoUpdate() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('error', (e) => console.error('Update-Fehler:', e?.message ?? e));
  autoUpdater.on('update-downloaded', (info) => console.log('Update geladen:', info.version));
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 30 * 60 * 1000);
}

// Nur eine Instanz gleichzeitig (Port ist fest)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  ipcMain.on('quit', () => app.quit());

  app.whenReady().then(async () => {
    // Mikrofon und Mausfang im Spiel erlauben
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(['media', 'pointerLock', 'fullscreen'].includes(permission));
    });
    await startServer();
    createWindow();
    setupAutoUpdate();
  });

  app.on('window-all-closed', () => app.quit());
}
