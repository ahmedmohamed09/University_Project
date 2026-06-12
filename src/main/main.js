const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const isDev = process.env.ELECTRON_DEV === 'true' || !app.isPackaged;

let mainWindow;

function createWindow() {
  const iconPath = path.join(__dirname, '../../public/favicon.ico');
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 650,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0a0a0f',
    icon: iconPath,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../build/index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Window controls
ipcMain.on('window-minimize', () => mainWindow.minimize());
ipcMain.on('window-maximize', () => {
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('window-close', () => mainWindow.close());

// Local IP detection — prefer private LAN IPs over VPN/tunnel adapters
ipcMain.handle('get-local-ip', () => {
  const os = require('os');
  const nets = os.networkInterfaces();
  let fallback = null;
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        const addr = net.address;
        // Check if it's a private LAN range
        if (addr.startsWith('192.168.') || addr.startsWith('10.') ||
            (addr.startsWith('172.') && parseInt(addr.split('.')[1], 10) >= 16 && parseInt(addr.split('.')[1], 10) <= 31)) {
          return addr;
        }
        if (!fallback) fallback = addr;
      }
    }
  }
  return fallback || 'localhost';
});