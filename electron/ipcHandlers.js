// electron/ipcHandlers.js
const Store = require('electron-store');
const { ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');

const store = new Store({
  name: 'cloud-ide-auth',
  encryptionKey: 'your-secure-encryption-key-change-this',
});

let mainWindow = null;

const setMainWindow = (window) => {
  mainWindow = window;
};

const registerIpcHandlers = () => {
  console.log('🔄 Registering IPC handlers...');

  // Window controls
  ipcMain.on('window-minimize', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.on('window-maximize', () => {
    if (mainWindow) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    }
  });

  ipcMain.on('window-close', () => {
    if (mainWindow) mainWindow.close();
  });

  ipcMain.handle('window-is-maximized', () => {
    return mainWindow ? mainWindow.isMaximized() : false;
  });

  // Store methods
  ipcMain.handle('store-get', (event, key) => {
    return store.get(key);
  });

  ipcMain.handle('store-set', (event, key, value) => {
    store.set(key, value);
    return true;
  });

  ipcMain.handle('store-delete', (event, key) => {
    store.delete(key);
    return true;
  });

  // Folder open dialog
  ipcMain.handle('dialog-open-folder', async () => {
    if (!mainWindow) return null;

    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    return result.filePaths[0];
  });

  // ============================================================
  // ✅ IMAGE FILE READING HANDLER
  // ============================================================
  ipcMain.handle('fs-read-image', async (event, filePath) => {
    console.log('📷 [IPC] fs-read-image called for:', filePath);
    try {
      // Verify file exists and is a file
      const stats = await fs.promises.stat(filePath);
      if (!stats.isFile()) {
        return {
          success: false,
          error: 'Path is not a file'
        };
      }

      // Determine MIME type from extension
      const ext = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
        '.bmp': 'image/bmp',
        '.ico': 'image/x-icon',
        '.avif': 'image/avif'
      };

      const mimeType = mimeTypes[ext];
      if (!mimeType) {
        return {
          success: false,
          error: `Unsupported image format: ${ext}`
        };
      }

      // Read file as binary buffer
      const buffer = await fs.promises.readFile(filePath);
      
      // Convert to base64
      const base64 = buffer.toString('base64');
      
      // Return data URL
      const result = {
        success: true,
        data: `data:${mimeType};base64,${base64}`,
        mimeType,
        size: stats.size,
        fileName: path.basename(filePath)
      };
      console.log('📷 [IPC] Image read successfully:', result.fileName, result.size, 'bytes');
      return result;
    } catch (error) {
      console.error('[Image Read Error]', error);
      return {
        success: false,
        error: error.message || 'Failed to read image file'
      };
    }
  });

  // ============================================================
  // Prettier config discovery
  // ============================================================
  ipcMain.handle('prettier-file-exists', (event, targetPath) => {
    try {
      return fs.existsSync(targetPath) && fs.statSync(targetPath).isFile();
    } catch {
      return false;
    }
  });

  ipcMain.handle('prettier-read-file-safe', (event, targetPath) => {
    try {
      if (!fs.existsSync(targetPath)) return { success: false };
      const content = fs.readFileSync(targetPath, 'utf-8');
      return { success: true, content };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('prettier-parent-dir', (event, targetPath) => {
    const parent = path.dirname(targetPath);
    if (parent === targetPath) return null;
    return parent;
  });

  // Deep link handlers
  ipcMain.handle('get-deep-link-url', () => {
    return store.get('deepLinkUrl') || null;
  });

  ipcMain.handle('clear-deep-link', () => {
    store.delete('deepLinkUrl');
    return true;
  });

  console.log('✅ IPC handlers registered (including fs-read-image)');
};

module.exports = {
  registerIpcHandlers,
  setMainWindow,
};