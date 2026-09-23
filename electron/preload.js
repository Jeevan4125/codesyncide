const { contextBridge, ipcRenderer } = require('electron');

console.log('Preload script loaded!');

let pendingFolderPath = null;

ipcRenderer.on('open-folder-path', (event, folderPath) => {
  console.log('📁 Preload: open-folder-path event received, storing as pending:', folderPath);
  pendingFolderPath = folderPath;
});

// Route index.html Live Server requests back into the C2X renderer instead of
// allowing a generic file-open action to launch the operating-system browser.
ipcRenderer.on('open-live-server', (event, filePath) => {
  window.dispatchEvent(new CustomEvent('openLiveServer', {
    detail: { path: filePath },
  }));
});

// ============================================================
// SNAPSHOT API
// ============================================================
const snapshotApi = {
  create: (workspacePath, options) => {
    console.log('[Preload] snapshot.create called:', workspacePath);
    return ipcRenderer.invoke('snapshot:create', workspacePath, options);
  },
  list: (projectId) => {
    console.log('[Preload] snapshot.list called:', projectId);
    return ipcRenderer.invoke('snapshot:list', projectId);
  },
  get: (snapshotId) => {
    console.log('[Preload] snapshot.get called:', snapshotId);
    return ipcRenderer.invoke('snapshot:get', snapshotId);
  },
  getFiles: (snapshotId) => {
    console.log('[Preload] snapshot.getFiles called:', snapshotId);
    return ipcRenderer.invoke('snapshot:getFiles', snapshotId);
  },
  getFile: (snapshotId, filePath) => {
    console.log('[Preload] snapshot.getFile called:', snapshotId, filePath);
    return ipcRenderer.invoke('snapshot:getFile', snapshotId, filePath);
  },
  restore: (snapshotId, workspacePath, options) => {
    console.log('[Preload] snapshot.restore called:', snapshotId);
    return ipcRenderer.invoke('snapshot:restore', snapshotId, workspacePath, options);
  },
  compare: (snapshotAId, snapshotBId) => {
    console.log('[Preload] snapshot.compare called:', snapshotAId, snapshotBId);
    return ipcRenderer.invoke('snapshot:compare', snapshotAId, snapshotBId);
  },
  delete: (snapshotId) => {
    console.log('[Preload] snapshot.delete called:', snapshotId);
    return ipcRenderer.invoke('snapshot:delete', snapshotId);
  },
  rename: (snapshotId, newName) => {
    console.log('[Preload] snapshot.rename called:', snapshotId, newName);
    return ipcRenderer.invoke('snapshot:rename', snapshotId, newName);
  },
  star: (snapshotId) => {
    console.log('[Preload] snapshot.star called:', snapshotId);
    return ipcRenderer.invoke('snapshot:star', snapshotId);
  },
  unstar: (snapshotId) => {
    console.log('[Preload] snapshot.unstar called:', snapshotId);
    return ipcRenderer.invoke('snapshot:unstar', snapshotId);
  },
  getProjectId: (workspacePath) => {
    console.log('[Preload] snapshot.getProjectId called:', workspacePath);
    return ipcRenderer.invoke('snapshot:getProjectId', workspacePath);
  },
};

// ============================================================
// PREVIEW API
// ============================================================
const previewApi = {
  serveDirectory: (directory) => {
    console.log('[Preload] preview.serveDirectory called:', directory);
    return ipcRenderer.invoke('preview:serve-directory', directory);
  },
  start: (workspaceRoot, filePath, content) => {
    console.log('[Preload] preview.start called:', { workspaceRoot, filePath });
    return ipcRenderer.invoke('preview:start', { workspaceRoot, filePath, content });
  },
  stop: () => {
    console.log('[Preload] preview.stop called');
    return ipcRenderer.invoke('preview:stop');
  },
  getStatus: () => {
    console.log('[Preload] preview.getStatus called');
    return ipcRenderer.invoke('preview:getStatus');
  },
  setFileOverride: (filePath, content) => {
    console.log('[Preload] preview.setFileOverride called:', filePath);
    return ipcRenderer.invoke('preview:setFileOverride', { filePath, content });
  },
  clearFileOverride: (filePath) => {
    console.log('[Preload] preview.clearFileOverride called:', filePath);
    return ipcRenderer.invoke('preview:clearFileOverride', { filePath });
  },
  onReload: (callback) => {
    console.log('[Preload] preview.onReload registered');
    const listener = (_event, data) => {
      console.log('[Preload] preview reload event received:', data);
      callback(data);
    };
    ipcRenderer.on('preview:reload', listener);
    return () => {
      console.log('[Preload] preview.onReload unregistered');
      ipcRenderer.removeListener('preview:reload', listener);
    };
  },
};

// ============================================================
// EXPOSE TO RENDERER
// ============================================================
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => {
    console.log('Preload: minimize called');
    ipcRenderer.send('window-minimize');
  },
  maximize: () => {
    console.log('Preload: maximize called');
    ipcRenderer.send('window-maximize');
  },
  close: () => {
    console.log('Preload: close called');
    ipcRenderer.send('window-close');
  },
  isMaximized: () => {
    console.log('Preload: isMaximized called');
    return ipcRenderer.invoke('window-is-maximized');
  },
  onMaximizeChange: (callback) => {
    console.log('Preload: onMaximizeChange registered');
    const handler = (event, isMaximized) => {
      callback(isMaximized);
    };
    ipcRenderer.on('window-maximize-change', handler);
    return () => {
      ipcRenderer.removeListener('window-maximize-change', handler);
    };
  },
  minimizeWindow: () => {
    console.log('Preload: minimizeWindow called');
    ipcRenderer.send('window-minimize');
  },
  maximizeWindow: () => {
    console.log('Preload: maximizeWindow called');
    ipcRenderer.send('window-maximize');
  },
  closeWindow: () => {
    console.log('Preload: closeWindow called');
    ipcRenderer.send('window-close');
  },

  // Workspace API
  workspace: {
    set: (path) => {
      console.log('[Preload] workspace.set called:', path);
      return ipcRenderer.invoke('workspace:set', path);
    },
    get: () => {
      console.log('[Preload] workspace.get called');
      return ipcRenderer.invoke('workspace:get');
    },
    clear: () => {
      console.log('[Preload] workspace.clear called');
      return ipcRenderer.invoke('workspace:clear');
    },
  },

  // Window background
  setWindowBackgroundColor: (hexColor) => {
    console.log('Preload: setWindowBackgroundColor called:', hexColor);
    return ipcRenderer.invoke('window-set-background-color', hexColor);
  },

  // New Window / Close Window
  openNewWindow: (folderPath) => {
    console.log('Preload: openNewWindow called', folderPath);
    ipcRenderer.send('window-new', folderPath || null);
  },
  closeCurrentWindow: () => {
    console.log('Preload: closeCurrentWindow called');
    ipcRenderer.send('window-close-current');
  },
  onOpenFolderPath: (callback) => {
    console.log('Preload: onOpenFolderPath registered');

    const handler = (event, folderPath) => {
      console.log('Preload: onOpenFolderPath received via IPC:', folderPath);
      callback(folderPath);
    };
    ipcRenderer.on('open-folder-path', handler);

    if (pendingFolderPath) {
      console.log('📁 Preload: Found pending folder path:', pendingFolderPath);
      const path = pendingFolderPath;
      pendingFolderPath = null;
      setTimeout(() => {
        console.log('📁 Preload: Calling callback with pending path:', path);
        callback(path);
      }, 50);
    }

    return () => {
      ipcRenderer.removeListener('open-folder-path', handler);
    };
  },

  // Shortcut methods
  onShortcut: (callback) => {
    console.log('Preload: onShortcut registered');
    const handler = (event, action) => {
      callback(action);
    };
    ipcRenderer.on('shortcut', handler);
    return () => {
      ipcRenderer.removeListener('shortcut', handler);
    };
  },
  removeShortcutListener: () => {
    console.log('Preload: removeShortcutListener called');
    ipcRenderer.removeAllListeners('shortcut');
  },

  // Store methods
  getStore: (key) => {
    console.log('Preload: getStore called for key:', key);
    return ipcRenderer.invoke('store-get', key);
  },
  setStore: (key, value) => {
    console.log('Preload: setStore called for key:', key);
    return ipcRenderer.invoke('store-set', key, value);
  },
  deleteStore: (key) => {
    console.log('Preload: deleteStore called for key:', key);
    return ipcRenderer.invoke('store-delete', key);
  },

  // Email verification
  onEmailVerified: (callback) => {
    console.log('Preload: onEmailVerified registered');
    const handler = () => callback();
    ipcRenderer.on('email-verified', handler);
    return () => ipcRenderer.removeListener('email-verified', handler);
  },

  // Clone progress listener
  onCloneProgress: (callback) => {
    console.log('Preload: onCloneProgress registered');
    const handler = (event, data) => {
      callback(data);
    };
    ipcRenderer.on('clone-progress', handler);
    return () => {
      ipcRenderer.removeListener('clone-progress', handler);
    };
  },

  // Filesystem methods
  openFolderDialog: () => {
    console.log('Preload: openFolderDialog called');
    return ipcRenderer.invoke('dialog-open-folder');
  },
  readTree: (folderPath) => {
    console.log('Preload: readTree called for:', folderPath);
    return ipcRenderer.invoke('fs-read-tree', folderPath);
  },
  readFile: (filePath) => {
    console.log('Preload: readFile called for:', filePath);
    return ipcRenderer.invoke('fs-read-file', filePath);
  },
  readImage: (filePath) => {
    console.log('📷 Preload: readImage called for:', filePath);
    return ipcRenderer.invoke('fs-read-image', filePath);
  },
  writeFile: (filePath, content) => {
    console.log('Preload: writeFile called for:', filePath);
    return ipcRenderer.invoke('fs-write-file', filePath, content);
  },
  createFile: (parentPath, name) => {
    console.log('Preload: createFile called:', parentPath, name);
    return ipcRenderer.invoke('fs-create-file', parentPath, name);
  },
  createFolder: (parentPath, name) => {
    console.log('Preload: createFolder called:', parentPath, name);
    return ipcRenderer.invoke('fs-create-folder', parentPath, name);
  },
  deletePath: (targetPath) => {
    console.log('Preload: deletePath called:', targetPath);
    return ipcRenderer.invoke('fs-delete-path', targetPath);
  },
  renamePath: (targetPath, newName) => {
    console.log('Preload: renamePath called:', targetPath, newName);
    return ipcRenderer.invoke('fs-rename-path', targetPath, newName);
  },
  movePath: (sourcePath, destFolderPath) => {
    console.log('Preload: movePath called:', sourcePath, destFolderPath);
    return ipcRenderer.invoke('fs-move-path', sourcePath, destFolderPath);
  },
  duplicatePath: (targetPath) => {
    console.log('Preload: duplicatePath called:', targetPath);
    return ipcRenderer.invoke('fs-duplicate-path', targetPath);
  },
  copyPathToClipboard: (targetPath) => {
    console.log('Preload: copyPathToClipboard called:', targetPath);
    return ipcRenderer.invoke('fs-copy-path-to-clipboard', targetPath);
  },
  copyRelativePathToClipboard: (targetPath, rootPath) => {
    console.log('Preload: copyRelativePathToClipboard called:', targetPath, rootPath);
    return ipcRenderer.invoke('fs-copy-relative-path-to-clipboard', targetPath, rootPath);
  },
  revealInExplorer: (targetPath) => {
    console.log('Preload: revealInExplorer called:', targetPath);
    return ipcRenderer.invoke('fs-reveal-in-explorer', targetPath);
  },
  openWithDefaultApp: (targetPath) => {
    console.log('Preload: openWithDefaultApp called:', targetPath);
    return ipcRenderer.invoke('fs-open-with-default-app', targetPath);
  },
  openInTerminal: (folderPath) => {
    console.log('Preload: openInTerminal called:', folderPath);
    return ipcRenderer.invoke('fs-open-in-terminal', folderPath);
  },
  saveFileDialog: (defaultName) => {
    console.log('Preload: saveFileDialog called:', defaultName);
    return ipcRenderer.invoke('save-file-dialog', defaultName);
  },

  // File History
  getFileHistory: (filePath) => {
    console.log('Preload: getFileHistory called:', filePath);
    return ipcRenderer.invoke('file:get-history', filePath);
  },

  // Recent files
  getRecentFiles: () => {
    console.log('Preload: getRecentFiles called');
    return ipcRenderer.invoke('get-recent-files');
  },
  clearRecentFiles: () => {
    console.log('Preload: clearRecentFiles called');
    return ipcRenderer.invoke('clear-recent-files');
  },

  // GitHub Clone
  cloneRepository: (repoUrl, targetPath) => {
    console.log('Preload: cloneRepository called:', repoUrl, targetPath);
    return ipcRenderer.invoke('clone-repository', repoUrl, targetPath);
  },

  // Session persistence methods
  sessionSave: (sessionData) => {
    console.log('[Preload] sessionSave called');
    return ipcRenderer.invoke('session:save', sessionData);
  },
  sessionLoad: () => {
    console.log('[Preload] sessionLoad called');
    return ipcRenderer.invoke('session:load');
  },
  sessionClear: () => {
    console.log('[Preload] sessionClear called');
    return ipcRenderer.invoke('session:clear');
  },

  // Workspace File Methods
  openWorkspaceFileDialog: () => {
    console.log('Preload: openWorkspaceFileDialog called');
    return ipcRenderer.invoke('dialog-open-workspace-file');
  },
  readWorkspaceFile: (filePath) => {
    console.log('Preload: readWorkspaceFile called:', filePath);
    return ipcRenderer.invoke('workspace-read', filePath);
  },
  saveWorkspaceFileDialog: (defaultName) => {
    console.log('Preload: saveWorkspaceFileDialog called:', defaultName);
    return ipcRenderer.invoke('dialog-save-workspace-file', defaultName);
  },
  writeWorkspaceFile: (filePath, data) => {
    console.log('Preload: writeWorkspaceFile called:', filePath);
    return ipcRenderer.invoke('workspace-write', filePath, data);
  },

  // External URL opening
  openExternal: (url) => {
    console.log('[Preload] openExternal called:', url);
    return ipcRenderer.invoke('open-external', url);
  },

  // Prettier methods
  prettierFileExists: (targetPath) => {
    console.log('Preload: prettierFileExists called:', targetPath);
    return ipcRenderer.invoke('prettier-file-exists', targetPath);
  },
  prettierReadFileSafe: (targetPath) => {
    console.log('Preload: prettierReadFileSafe called:', targetPath);
    return ipcRenderer.invoke('prettier-read-file-safe', targetPath);
  },
  prettierParentDir: (targetPath) => {
    console.log('Preload: prettierParentDir called:', targetPath);
    return ipcRenderer.invoke('prettier-parent-dir', targetPath);
  },

  // Check for updates
  checkForUpdates: () => {
    console.log('Preload: checkForUpdates called');
    return ipcRenderer.invoke('check-for-updates');
  },

  // Exit app
  exitApp: () => {
    console.log('Preload: exitApp called');
    ipcRenderer.send('app-exit');
  },

  // Terminal API
  terminal: {
    listPorts: () => {
      console.log('[Preload] terminal.listPorts called');
      return ipcRenderer.invoke('ports:listening');
    },
    killPortProcess: (pid) => {
      console.log('[Preload] terminal.killPortProcess called:', pid);
      return ipcRenderer.invoke('ports:kill', pid);
    },
    create: (terminalId, options) => {
      console.log('Preload: terminal.create called:', terminalId, options);
      return ipcRenderer.invoke('terminal:create', terminalId, options);
    },
    listShells: () => {
      console.log('Preload: terminal.listShells called');
      return ipcRenderer.invoke('terminal:list-shells');
    },
    write: (terminalId, data) => {
      console.log('Preload: terminal.write called:', terminalId, data);
      return ipcRenderer.invoke('terminal:write', terminalId, data);
    },
    output: (terminalId, data) => {
      return ipcRenderer.invoke('terminal:output', terminalId, data);
    },
    resize: (terminalId, cols, rows) => {
      console.log('Preload: terminal.resize called:', terminalId, cols, rows);
      return ipcRenderer.invoke('terminal:resize', terminalId, cols, rows);
    },
    kill: (terminalId) => {
      console.log('Preload: terminal.kill called:', terminalId);
      return ipcRenderer.invoke('terminal:kill', terminalId);
    },
    clear: (terminalId) => {
      console.log('Preload: terminal.clear called:', terminalId);
      return ipcRenderer.invoke('terminal:clear', terminalId);
    },
    restart: (terminalId) => {
      console.log('Preload: terminal.restart called:', terminalId);
      return ipcRenderer.invoke('terminal:restart', terminalId);
    },
    getStatus: (terminalId) => {
      console.log('Preload: terminal.getStatus called:', terminalId);
      return ipcRenderer.invoke('terminal:status', terminalId);
    },
    getCwd: (terminalId) => {
      console.log('Preload: terminal.getCwd called:', terminalId);
      return ipcRenderer.invoke('terminal:cwd', terminalId);
    },
    onData: (callback) => {
      console.log('Preload: terminal.onData registered');
      const handler = (event, terminalId, data) => {
        callback(terminalId, data);
      };
      ipcRenderer.on('terminal:data', handler);
      return () => {
        ipcRenderer.removeListener('terminal:data', handler);
      };
    },
    onOutput: (callback) => {
      const handler = (event, terminalId, data) => {
        callback(terminalId, data);
      };
      ipcRenderer.on('terminal:output', handler);
      return () => {
        ipcRenderer.removeListener('terminal:output', handler);
      };
    },
    onExit: (callback) => {
      console.log('Preload: terminal.onExit registered');
      const handler = (event, terminalId, code) => {
        callback(terminalId, code);
      };
      ipcRenderer.on('terminal:exit', handler);
      return () => {
        ipcRenderer.removeListener('terminal:exit', handler);
      };
    },
    onError: (callback) => {
      console.log('Preload: terminal.onError registered');
      const handler = (event, terminalId, error) => {
        callback(terminalId, error);
      };
      ipcRenderer.on('terminal:error', handler);
      return () => {
        ipcRenderer.removeListener('terminal:error', handler);
      };
    }
  },

  // Preview API
  preview: previewApi,

  // Snapshot API
  snapshot: snapshotApi,
});

console.log('Preload: electronAPI exposed to window');
console.log('Preload: ✅ preview API exposed');
console.log('Preload: ✅ terminal API exposed');
console.log('Preload: ✅ snapshot API exposed');