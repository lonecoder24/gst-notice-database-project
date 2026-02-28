
const { app, BrowserWindow, screen, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { startServer, stopServer } = require('./server');

// Determine dev mode
const isDev = !app.isPackaged;

let baseDir;
let configPath;
let currentDataPath;

// --- DATA PATH CONFIGURATION LOGIC ---
if (!isDev) {
  // If running as a portable app (via NSIS), this env var is set to the folder containing the .exe
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    baseDir = process.env.PORTABLE_EXECUTABLE_DIR;
  } else {
    // Fallback for unpacked runs
    baseDir = path.dirname(app.getPath('exe'));
  }
} else {
  // In dev, use the project root
  baseDir = app.getAppPath();
}

// Config file lives next to the executable
configPath = path.join(baseDir, 'gst-nexus.config.json');

// Function to resolve where data should be stored
function resolveDataPath() {
  let customPath = null;

  // Check if a config file exists redirecting the data path
  if (fs.existsSync(configPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (config.dataPath && typeof config.dataPath === 'string') {
        customPath = config.dataPath;
      }
    } catch (e) {
      console.error("Error reading config file:", e);
    }
  }

  // Default behavior: Store data in a folder named 'GSTNexus_Data' next to the exe
  if (!customPath) {
    customPath = path.join(baseDir, 'GSTNexus_Data');
  }

  return customPath;
}

// Set the path immediately before app ready
currentDataPath = resolveDataPath();

if (!isDev) {
  // Ensure the folder exists
  if (!fs.existsSync(currentDataPath)) {
    try {
      fs.mkdirSync(currentDataPath, { recursive: true });
    } catch (e) {
      console.error("Could not create local data folder:", e);
      // Fallback to default user data if creation fails (e.g. read-only media)
    }
  }

  try {
    // Override the default UserData path (usually %APPDATA%)
    app.setPath('userData', currentDataPath);
  } catch (e) {
    console.error("Failed to set userData path:", e);
  }
}
// -------------------------------------------

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  const win = new BrowserWindow({
    width: Math.min(1440, width),
    height: Math.min(900, height),
    title: "GST Nexus",
    icon: path.join(__dirname, 'favicon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    autoHideMenuBar: true,
    backgroundColor: '#f1f5f9',
  });

  win.setMenuBarVisibility(false);

  const startUrl = isDev
    ? 'http://localhost:3000'
    : `file://${path.join(__dirname, 'index.html')}`;

  win.loadURL(startUrl);

  if (isDev) {
    win.webContents.openDevTools({ mode: 'detach' });
  }
}

app.whenReady().then(() => {
  createWindow();

  // LAN IPC Handlers
  ipcMain.handle('start-lan-server', async (event, { port, accessKey }) => {
    try {
      // Pass the current UserData path to the server so it uses the correct DB file
      const status = startServer(app.getPath('userData'), port, accessKey);
      return { success: true, ...status };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('stop-lan-server', async () => {
    try {
      stopServer();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // --- DATA PATH IPC HANDLERS ---

  // Get current paths info for the Admin UI
  ipcMain.handle('get-app-paths', () => {
    return {
      userData: app.getPath('userData'),
      executable: baseDir,
      configFile: configPath
    };
  });

  // Open Dialog to Select Folder
  ipcMain.handle('select-data-folder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Select Folder to Store Application Data'
    });

    if (result.canceled) return null;
    return result.filePaths[0];
  });

  // Save new path configuration and restart
  ipcMain.handle('update-data-path', async (event, newPath) => {
    try {
      // 1. Write config file next to exe
      const config = { dataPath: newPath };
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

      // 2. Relaunch app to apply changes
      app.relaunch();
      app.exit(0);

      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
});

app.on('window-all-closed', () => {
  stopServer(); // Ensure server stops
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
