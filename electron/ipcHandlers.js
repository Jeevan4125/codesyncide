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

// ============================================================
// SNAPSHOT MANAGER
// ============================================================
const { SnapshotManager } = require('./snapshotManager');
const snapshotManager = new SnapshotManager();

// ============================================================
// SNAPSHOT IPC HANDLERS
// ============================================================
function registerSnapshotHandlers() {
  console.log('[Snapshot] Registering snapshot IPC handlers...');

  ipcMain.handle('snapshot:create', async (event, workspacePath, options) => {
    try {
      console.log('[Snapshot] Creating snapshot for:', workspacePath);
      const snapshot = await snapshotManager.createSnapshot(workspacePath, options);
      return { success: true, snapshot };
    } catch (error) {
      console.error('[Snapshot] Create failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to create snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:list', async (event, projectId) => {
    try {
      console.log('[Snapshot] Listing snapshots for:', projectId);
      const snapshots = await snapshotManager.listSnapshots(projectId);
      return { success: true, snapshots };
    } catch (error) {
      console.error('[Snapshot] List failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to list snapshots'
      };
    }
  });

  ipcMain.handle('snapshot:get', async (event, snapshotId) => {
    try {
      console.log('[Snapshot] Getting snapshot:', snapshotId);
      const snapshot = await snapshotManager.getSnapshot(snapshotId);
      if (!snapshot) {
        return { success: false, error: 'Snapshot not found' };
      }
      return { success: true, snapshot };
    } catch (error) {
      console.error('[Snapshot] Get failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to get snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:getFiles', async (event, snapshotId) => {
    try {
      console.log('[Snapshot] Getting files for snapshot:', snapshotId);
      const files = await snapshotManager.getSnapshotFiles(snapshotId);
      return { success: true, files };
    } catch (error) {
      console.error('[Snapshot] Get files failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to get snapshot files'
      };
    }
  });

  ipcMain.handle('snapshot:getFile', async (event, snapshotId, filePath) => {
    try {
      console.log('[Snapshot] Getting file:', filePath);
      const file = await snapshotManager.getSnapshotFile(snapshotId, filePath);
      if (!file) {
        return { success: false, error: 'File not found' };
      }
      return { success: true, file };
    } catch (error) {
      console.error('[Snapshot] Get file failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to get file'
      };
    }
  });

  ipcMain.handle('snapshot:restore', async (event, snapshotId, workspacePath, options) => {
    try {
      console.log('[Snapshot] Restoring snapshot:', snapshotId);
      const result = await snapshotManager.restoreSnapshot(
        snapshotId,
        workspacePath,
        options || { createSafetySnapshot: true }
      );
      return { success: true, ...result };
    } catch (error) {
      console.error('[Snapshot] Restore failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to restore snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:compare', async (event, snapshotAId, snapshotBId) => {
    try {
      console.log('[Snapshot] Comparing snapshots:', snapshotAId, snapshotBId);
      const result = await snapshotManager.compareSnapshots(snapshotAId, snapshotBId);
      return { success: true, ...result };
    } catch (error) {
      console.error('[Snapshot] Compare failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to compare snapshots'
      };
    }
  });

  ipcMain.handle('snapshot:delete', async (event, snapshotId) => {
    try {
      console.log('[Snapshot] Deleting snapshot:', snapshotId);
      const result = await snapshotManager.deleteSnapshot(snapshotId);
      return { success: true, ...result };
    } catch (error) {
      console.error('[Snapshot] Delete failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to delete snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:rename', async (event, snapshotId, newName) => {
    try {
      console.log('[Snapshot] Renaming snapshot:', snapshotId, newName);
      const result = await snapshotManager.renameSnapshot(snapshotId, newName);
      return { success: true, ...result };
    } catch (error) {
      console.error('[Snapshot] Rename failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to rename snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:star', async (event, snapshotId) => {
    try {
      console.log('[Snapshot] Starring snapshot:', snapshotId);
      const result = await snapshotManager.starSnapshot(snapshotId);
      return { success: true, ...result };
    } catch (error) {
      console.error('[Snapshot] Star failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to star snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:unstar', async (event, snapshotId) => {
    try {
      console.log('[Snapshot] Unstarring snapshot:', snapshotId);
      const result = await snapshotManager.unstarSnapshot(snapshotId);
      return { success: true, ...result };
    } catch (error) {
      console.error('[Snapshot] Unstar failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to unstar snapshot'
      };
    }
  });

  ipcMain.handle('snapshot:getProjectId', async (event, workspacePath) => {
    try {
      console.log('[Snapshot] Getting project ID for:', workspacePath);
      const projectId = await snapshotManager.getProjectIdFromWorkspace(workspacePath);
      return { success: true, projectId };
    } catch (error) {
      console.error('[Snapshot] Get project ID failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to get project ID'
      };
    }
  });

  console.log('[Snapshot] ✅ Snapshot IPC handlers registered');
}

// ============================================================
// MAIN IPC HANDLERS
// ============================================================
function registerIpcHandlers() {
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

  // Image file reading
  ipcMain.handle('fs-read-image', async (event, filePath) => {
    console.log('📷 [IPC] fs-read-image called for:', filePath);
    try {
      const stats = await fs.promises.stat(filePath);
      if (!stats.isFile()) {
        return {
          success: false,
          error: 'Path is not a file'
        };
      }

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

      const buffer = await fs.promises.readFile(filePath);
      const base64 = buffer.toString('base64');
      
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

  // Prettier config discovery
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

  // ============================================================
  // REGISTER SNAPSHOT HANDLERS
  // ============================================================
  registerSnapshotHandlers();

  console.log('✅ IPC handlers registered successfully');
}

module.exports = {
  registerIpcHandlers,
  setMainWindow,
};