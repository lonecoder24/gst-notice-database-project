const { contextBridge, ipcRenderer } = require('electron');

/**
 * Expose a minimal, typed surface area to the renderer process.
 * The renderer accesses these via window.electronAPI.*
 * nodeIntegration must be false and contextIsolation must be true for this to work.
 */
contextBridge.exposeInMainWorld('electronAPI', {
    /** Start the LAN sync Express server */
    startLanServer: (opts) => ipcRenderer.invoke('start-lan-server', opts),
    /** Stop the LAN sync server */
    stopLanServer: () => ipcRenderer.invoke('stop-lan-server'),
    /** Get Electron app paths (userData, exe dir, config file) */
    getAppPaths: () => ipcRenderer.invoke('get-app-paths'),
    /** Open a native folder-picker dialog and return the chosen path */
    selectDataFolder: () => ipcRenderer.invoke('select-data-folder'),
    /** Persist a new data path to config file and relaunch */
    updateDataPath: (path) => ipcRenderer.invoke('update-data-path', path),
});
