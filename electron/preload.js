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

const apiTrafficApi = {
  scanProject: (workspacePath) => ipcRenderer.invoke('api-traffic:scan-project', workspacePath),
  loadScan: (workspacePath) => ipcRenderer.invoke('api-traffic:load-scan', workspacePath),
  replay: (workspacePath, request) => ipcRenderer.invoke('api-traffic:replay', workspacePath, request),
  history: (workspacePath) => ipcRenderer.invoke('api-traffic:history', workspacePath),
};

const extensionsApi = {
  search: (options) => ipcRenderer.invoke('extensions:search', options),
  details: (id) => ipcRenderer.invoke('extensions:details', id),
  trustSigningKey: (id, fingerprint) => ipcRenderer.invoke('extensions:trust-signing-key', id, fingerprint),
  revokeSigningKey: (id, fingerprint) => ipcRenderer.invoke('extensions:revoke-signing-key', id, fingerprint),
  installed: () => ipcRenderer.invoke('extensions:installed'),
  logs: (id) => ipcRenderer.invoke('extensions:logs', id),
  installedDetails: (id) => ipcRenderer.invoke('extensions:installed-details', id),
  openFolder: (id) => ipcRenderer.invoke('extensions:open-folder', id),
  copyId: (id) => ipcRenderer.invoke('extensions:copy-id', id),
  issueReport: (id) => ipcRenderer.invoke('extensions:issue-report', id),
  submitIssueReport: (id, report) => ipcRenderer.invoke('extensions:submit-issue-report', id, report),
  storageInfo: (id) => ipcRenderer.invoke('extensions:storage-info', id),
  clearData: (id) => ipcRenderer.invoke('extensions:clear-data', id),
  configuration: (id) => ipcRenderer.invoke('extensions:configuration', id),
  setConfiguration: (id, settingId, value) =>
    ipcRenderer.invoke('extensions:set-configuration', id, settingId, value),
  resetConfiguration: (id, settingId) =>
    ipcRenderer.invoke('extensions:reset-configuration', id, settingId),
  updates: () => ipcRenderer.invoke('extensions:updates'),
  recommendations: (workspacePath) => ipcRenderer.invoke('extensions:recommendations', workspacePath),
  downloadVsix: (id, options) => ipcRenderer.invoke('extensions:download-vsix', id, options),
  install: (id, options) => ipcRenderer.invoke('extensions:install', id, options),
  cancelInstall: (id) => ipcRenderer.invoke('extensions:cancel-install', id),
  uninstall: (id) => ipcRenderer.invoke('extensions:uninstall', id),
  setEnabled: (id, enabled) => ipcRenderer.invoke('extensions:set-enabled', id, enabled),
  reload: (id) => ipcRenderer.invoke('extensions:reload', id),
  loadDevelopment: () => ipcRenderer.invoke('extensions:load-development'),
  grantPermissions: (id, permissions) =>
    ipcRenderer.invoke('extensions:grant-permissions', id, permissions),
  commands: () => ipcRenderer.invoke('extensions:commands'),
  executeCommand: (commandId) => ipcRenderer.invoke('extensions:execute-command', commandId),
  respondRendererRequest: (requestId, result) =>
    ipcRenderer.invoke('extensions:renderer-response', requestId, result),
  emitEvent: (name, payload) => ipcRenderer.invoke('extensions:emit-event', name, payload),
  setRegistry: (registryUrl) => ipcRenderer.invoke('extensions:set-registry', registryUrl),
  onCommandChange: (callback) => {
    const handler = (_event, commands) => callback(commands);
    ipcRenderer.on('extensions:commands-changed', handler);
    return () => ipcRenderer.removeListener('extensions:commands-changed', handler);
  },
  onRuntimeStatus: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('extensions:runtime-status', handler);
    return () => ipcRenderer.removeListener('extensions:runtime-status', handler);
  },
  onRendererRequest: (callback) => {
    const handler = (_event, request) => callback(request);
    ipcRenderer.on('extensions:renderer-request', handler);
    return () => ipcRenderer.removeListener('extensions:renderer-request', handler);
  },
  onLanguageConfiguration: (callback) => {
    const handler = (_event, configuration) => callback(configuration);
    ipcRenderer.on('extensions:language-configuration', handler);
    return () => ipcRenderer.removeListener('extensions:language-configuration', handler);
  },
  onDiagnostics: (callback) => {
    const handler = (_event, diagnostics) => callback(diagnostics);
    ipcRenderer.on('extensions:diagnostics', handler);
    return () => ipcRenderer.removeListener('extensions:diagnostics', handler);
  },
  onDebugOutput: (callback) => {
    const handler = (_event, output) => callback(output);
    ipcRenderer.on('extensions:debug-output', handler);
    return () => ipcRenderer.removeListener('extensions:debug-output', handler);
  },
  onLog: (callback) => {
    const handler = (_event, entry) => callback(entry);
    ipcRenderer.on('extensions:log', handler);
    return () => ipcRenderer.removeListener('extensions:log', handler);
  },
  onProgress: (callback) => {
    const handler = (_event, progress) => callback(progress);
    ipcRenderer.on('extensions:progress', handler);
    return () => ipcRenderer.removeListener('extensions:progress', handler);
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

  android: {
    getSdkInfo: () => ipcRenderer.invoke('android:get-sdk-info'),
    setPaths: (paths) => ipcRenderer.invoke('android:set-paths', paths),
    pickSdkRoot: () => ipcRenderer.invoke('android:pick-sdk-root'),
    listAvds: (forceRefresh) => ipcRenderer.invoke('android:list-avds', forceRefresh),
    listDeviceProfiles: () => ipcRenderer.invoke('android:list-device-profiles'),
    listSystemImages: () => ipcRenderer.invoke('android:list-system-images'),
    installSystemImage: (packageId) => ipcRenderer.invoke('android:install-system-image', packageId),
    respondToSdkInstall: (packageId, accepted) => ipcRenderer.invoke('android:sdk-install-input', packageId, accepted),
    createAvd: (options) => ipcRenderer.invoke('android:create-avd', options),
    deleteAvd: (name) => ipcRenderer.invoke('android:delete-avd', name),
    renameAvd: (name, newName) => ipcRenderer.invoke('android:rename-avd', name, newName),
    listDevices: () => ipcRenderer.invoke('android:list-devices'),
    startEmulator: (avdName) => ipcRenderer.invoke('android:start-emulator', avdName),
    stopEmulator: (serial) => ipcRenderer.invoke('android:stop-emulator', serial),
    restartEmulator: (serial, avdName) => ipcRenderer.invoke('android:restart-emulator', serial, avdName),
    attachEmulator: (options) => ipcRenderer.invoke('android:attach-emulator', options),
    startLogcat: (serial, packageName) => ipcRenderer.invoke('android:start-logcat', serial, packageName),
    stopLogcat: (serial) => ipcRenderer.invoke('android:stop-logcat', serial),
    navigateDevice: (serial, action) => ipcRenderer.invoke('android:navigate-device', serial, action),
    rotateDevice: (serial) => ipcRenderer.invoke('android:rotate-device', serial),
    saveScreenshot: (serial, model) => ipcRenderer.invoke('android:save-screenshot', serial, model),
    onLogcatData: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('android:logcat-data', listener);
      return () => ipcRenderer.removeListener('android:logcat-data', listener);
    },
    onLogcatError: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('android:logcat-error', listener);
      return () => ipcRenderer.removeListener('android:logcat-error', listener);
    },
    onProcessError: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('android:process-error', listener);
      return () => ipcRenderer.removeListener('android:process-error', listener);
    },
    onSdkInstallEvent: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('android:sdk-install-event', listener);
      return () => ipcRenderer.removeListener('android:sdk-install-event', listener);
    },
  },
  scrcpy: {
    getInfo: () => ipcRenderer.invoke('scrcpy:get-info'),
    setPath: (scrcpyPath) => ipcRenderer.invoke('scrcpy:set-path', scrcpyPath),
    pickPath: () => ipcRenderer.invoke('scrcpy:pick-path'),
    start: (serial) => ipcRenderer.invoke('scrcpy:start', serial),
    stop: (serial) => ipcRenderer.invoke('scrcpy:stop', serial),
    restart: (serial) => ipcRenderer.invoke('scrcpy:restart', serial),
    attachWindow: (options) => ipcRenderer.invoke('scrcpy:attach-window', options),
    onEvent: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('scrcpy:event', listener);
      return () => ipcRenderer.removeListener('scrcpy:event', listener);
    },
  },
  flutter: {
    getSdkInfo: () => ipcRenderer.invoke('flutter:get-sdk-info'),
    setSdkPath: (flutterPath) => ipcRenderer.invoke('flutter:set-sdk-path', flutterPath),
    pickSdkRoot: () => ipcRenderer.invoke('flutter:pick-sdk-root'),
    detectProject: (workspacePath, activeFilePath) =>
      ipcRenderer.invoke('flutter:detect-project', workspacePath, activeFilePath),
    getRunStatus: () => ipcRenderer.invoke('flutter:get-run-status'),
    doctor: (workspacePath) => ipcRenderer.invoke('flutter:doctor', workspacePath),
    run: (options) => ipcRenderer.invoke('flutter:run', options),
    rebuild: (options) => ipcRenderer.invoke('flutter:rebuild', options),
    hotReload: (id) => ipcRenderer.invoke('flutter:hot-reload', id),
    hotRestart: (id) => ipcRenderer.invoke('flutter:hot-restart', id),
    stop: (id) => ipcRenderer.invoke('flutter:stop', id),
    onEvent: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('flutter:event', listener);
      return () => ipcRenderer.removeListener('flutter:event', listener);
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
  broadcastSettings: (settings) => {
    ipcRenderer.send('settings-sync:broadcast', settings);
  },
  onSettingsSync: (callback) => {
    const handler = (_event, settings) => callback(settings);
    ipcRenderer.on('settings-sync:update', handler);
    return () => ipcRenderer.removeListener('settings-sync:update', handler);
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
  validatePath: (folderPath) => ipcRenderer.invoke('fs-validate-path', folderPath),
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

  // Controlled Git operations; renderer never receives arbitrary command access.
  git: {
    status: (workspacePath) => ipcRenderer.invoke('git:status', workspacePath),
    initialize: (workspacePath) => ipcRenderer.invoke('git:initialize', workspacePath),
    stage: (workspacePath, files) => ipcRenderer.invoke('git:stage', workspacePath, files),
    stageAll: (workspacePath) => ipcRenderer.invoke('git:stageAll', workspacePath),
    unstage: (workspacePath, file) => ipcRenderer.invoke('git:unstage', workspacePath, file),
    unstageAll: (workspacePath) => ipcRenderer.invoke('git:unstageAll', workspacePath),
    discard: (workspacePath, file, confirmed) => ipcRenderer.invoke('git:discard', workspacePath, file, confirmed),
    resolveConflict: (workspacePath, file, choice) => ipcRenderer.invoke('git:resolveConflict', workspacePath, file, choice),
    diff: (workspacePath, file, staged) => ipcRenderer.invoke('git:diff', workspacePath, file, staged),
    commit: (workspacePath, message) => ipcRenderer.invoke('git:commit', workspacePath, message),
    commitAll: (workspacePath, message) => ipcRenderer.invoke('git:commitAll', workspacePath, message),
    branches: (workspacePath) => ipcRenderer.invoke('git:branches', workspacePath),
    createBranch: (workspacePath, name) => ipcRenderer.invoke('git:createBranch', workspacePath, name),
    renameBranch: (workspacePath, oldName, newName) => ipcRenderer.invoke('git:renameBranch', workspacePath, oldName, newName),
    switchBranch: (workspacePath, name, confirmed) => ipcRenderer.invoke('git:switchBranch', workspacePath, name, confirmed),
    deleteBranch: (workspacePath, name, force) => ipcRenderer.invoke('git:deleteBranch', workspacePath, name, force),
    remotes: (workspacePath) => ipcRenderer.invoke('git:remotes', workspacePath),
    addRemote: (workspacePath, name, url) => ipcRenderer.invoke('git:addRemote', workspacePath, name, url),
    removeRemote: (workspacePath, name) => ipcRenderer.invoke('git:removeRemote', workspacePath, name),
    renameRemote: (workspacePath, oldName, newName) => ipcRenderer.invoke('git:renameRemote', workspacePath, oldName, newName),
    setRemoteUrl: (workspacePath, name, url) => ipcRenderer.invoke('git:setRemoteUrl', workspacePath, name, url),
    fetch: (workspacePath, remote) => ipcRenderer.invoke('git:fetch', workspacePath, remote),
    pull: (workspacePath, options) => ipcRenderer.invoke('git:pull', workspacePath, options),
    push: (workspacePath, remote) => ipcRenderer.invoke('git:push', workspacePath, remote),
    sync: (workspacePath, options) => ipcRenderer.invoke('git:sync', workspacePath, options),
    history: (workspacePath, limit) => ipcRenderer.invoke('git:history', workspacePath, limit),
    commitDetails: (workspacePath, hash) => ipcRenderer.invoke('git:commitDetails', workspacePath, hash),
    fileHistory: (workspacePath, file, limit) => ipcRenderer.invoke('git:fileHistory', workspacePath, file, limit),
    commitFileDiff: (workspacePath, hash, file) => ipcRenderer.invoke('git:commitFileDiff', workspacePath, hash, file),
    graph: (workspacePath, limit) => ipcRenderer.invoke('git:graph', workspacePath, limit),
    blame: (workspacePath, file) => ipcRenderer.invoke('git:blame', workspacePath, file),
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
  onGitHubOAuthResult: (callback) => {
    const handler = (_event, result) => callback(result);
    ipcRenderer.on('github-oauth-result', handler);
    ipcRenderer.send('github-oauth:ready');
    return () => {
      ipcRenderer.removeListener('github-oauth-result', handler);
      ipcRenderer.send('github-oauth:not-ready');
    };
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
  apiTraffic: apiTrafficApi,
  extensions: extensionsApi,
});

console.log('Preload: electronAPI exposed to window');
console.log('Preload: ✅ preview API exposed');
console.log('Preload: ✅ terminal API exposed');
console.log('Preload: ✅ snapshot API exposed');