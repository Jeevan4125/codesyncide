const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  clipboard,
  globalShortcut,
} = require('electron');
const Store = require('electron-store');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { exec, spawn } = require('child_process');
const os = require('os');
const pty = require('node-pty');

console.log('Main process starting...');

const store = new Store({
  name: 'cloud-ide-auth',
  encryptionKey: 'your-secure-encryption-key-change-this',
});

const recentStore = new Store({
  name: 'recent-files',
});

let mainWindow = null;
const childWindows = new Set();
let ipcHandlersRegistered = false;
let globalShortcutsRegistered = false;

// ============================================================
// TERMINAL PROCESS MANAGEMENT - UPDATED FOR WORKSPACE
// ============================================================
const terminalProcesses = new Map();

// Get the current workspace path from store
function getWorkspacePath() {
  try {
    const workspacePath = store.get('workspacePath');
    if (workspacePath && typeof workspacePath === 'string') {
      // Validate path exists
      const fsSync = require('fs');
      if (fsSync.existsSync(workspacePath) && fsSync.statSync(workspacePath).isDirectory()) {
        return workspacePath;
      }
    }
    return null;
  } catch (e) {
    console.error('[Terminal] Failed to get workspace path:', e);
    return null;
  }
}

function getShell(profile) {
  const platform = process.platform;
  
  if (platform === 'win32') {
    switch (profile) {
      case 'pwsh':
        // Check for pwsh.exe (PowerShell 7+)
        const pwshPaths = [
          'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
          'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
          'C:\\Program Files (x86)\\PowerShell\\7\\pwsh.exe'
        ];
        for (const p of pwshPaths) {
          try {
            require('fs').accessSync(p);
            return p;
          } catch (e) {
            // continue
          }
        }
        // Fall through to powershell
      case 'powershell':
        return 'powershell.exe';
      case 'cmd':
        return 'cmd.exe';
      default:
        // Try pwsh first, then powershell, then cmd
        try {
          require('fs').accessSync('C:\\Program Files\\PowerShell\\7\\pwsh.exe');
          return 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
        } catch (e) {
          try {
            require('fs').accessSync('C:\\Program Files\\PowerShell\\7\\pwsh.exe');
            return 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
          } catch (e2) {
            return 'powershell.exe';
          }
        }
    }
  } else if (platform === 'darwin') {
    switch (profile) {
      case 'zsh':
        return '/bin/zsh';
      case 'bash':
        return '/bin/bash';
      default:
        return '/bin/zsh';
    }
  } else {
    // Linux
    switch (profile) {
      case 'bash':
        return '/bin/bash';
      case 'zsh':
        return '/usr/bin/zsh';
      default:
        return '/bin/bash';
    }
  }
}

function getShellArgs(profile) {
  const platform = process.platform;
  
  if (platform === 'win32') {
    switch (profile) {
      case 'pwsh':
      case 'powershell':
        return ['-NoLogo', '-NoProfile'];
      case 'cmd':
        return [];
      default:
        return ['-NoLogo', '-NoProfile'];
    }
  } else {
    // Unix shells
    return [];
  }
}

function getDefaultCwd() {
  // First try workspace path from store
  const workspacePath = getWorkspacePath();
  if (workspacePath) {
    return workspacePath;
  }
  
  // Fallback to current working directory
  return process.cwd();
}

function createTerminalProcess(terminalId, options = {}) {
  const profile = options.profile || 'pwsh';
  const shell = getShell(profile);
  const args = getShellArgs(profile);
  
  // CRITICAL: Use the cwd from options, or get workspace path
  let cwd = options.cwd || getDefaultCwd();
  
  // Validate the cwd exists
  try {
    const fsSync = require('fs');
    if (!fsSync.existsSync(cwd) || !fsSync.statSync(cwd).isDirectory()) {
      console.warn(`[Terminal] Invalid cwd: ${cwd}, using default`);
      cwd = getDefaultCwd();
    }
  } catch (e) {
    console.warn(`[Terminal] Error validating cwd: ${cwd}, using default`);
    cwd = getDefaultCwd();
  }

  console.log(`[Terminal] Creating process for ${terminalId}: shell=${shell}, cwd=${cwd}`);

  try {
    // Use node-pty for proper interactive terminal
    const ptyProcess = pty.spawn(shell, args, {
      name: 'xterm-color',
      cols: options.cols || 80,
      rows: options.rows || 24,
      cwd: cwd,
      env: process.env,
    });

    terminalProcesses.set(terminalId, {
      process: ptyProcess,
      pid: ptyProcess.pid,
      cwd: cwd,
      profile: profile,
      shell: shell,
      cols: options.cols || 80,
      rows: options.rows || 24,
      createdAt: Date.now(),
    });

    // Set up data handler
    ptyProcess.onData((data) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:data', terminalId, data);
      }
    });

    ptyProcess.onExit(({ exitCode }) => {
      console.log(`[Terminal] Process exited for ${terminalId} with code ${exitCode}`);
      const proc = terminalProcesses.get(terminalId);
      if (proc) {
        proc.exitCode = exitCode;
        proc.status = 'exited';
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:exit', terminalId, exitCode);
      }
    });

    return {
      success: true,
      pid: ptyProcess.pid,
      cwd: cwd,
    };
  } catch (error) {
    console.error(`[Terminal] Failed to create process for ${terminalId}:`, error);
    return {
      success: false,
      error: error.message,
    };
  }
}

// ===========================
// DEEP LINK: register custom protocol "codesync://"
// ===========================
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('codesync', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('codesync');
}

// Single instance lock
const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }

    const deepLinkUrl = argv.find((arg) => arg.startsWith('codesync://'));
    if (deepLinkUrl) {
      handleDeepLink(deepLinkUrl);
    }
  });
}

/**
 * Creates a BrowserWindow.
 * options.isChildWindow -> true for windows opened via "New Window" / "Duplicate Workspace"
 * options.folderPathToOpen -> optional folder to auto-load once the renderer is ready
 */
function createWindow(options = {}) {
  const { isChildWindow = false, folderPathToOpen = null, isNewWindow = false } = options;
  console.log('Creating window...', options);

  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
    backgroundColor: '#1B1B1B',
    show: false,
  });

  if (isChildWindow) {
    childWindows.add(win);
  } else {
    mainWindow = win;
  }

  const isDev = process.env.NODE_ENV === 'development';
  console.log('Is dev mode?', isDev);

  if (isDev) {
    console.log('Loading from Vite dev server: http://localhost:5173');
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else {
    const indexPath = path.join(__dirname, '../dist/index.html');
    console.log('Loading from:', indexPath);
    win.loadFile(indexPath);
  }

  win.webContents.on('did-finish-load', () => {
    console.log('Page loaded successfully');
    
    if (isNewWindow) {
      console.log('🪟 New window - clearing session to prevent restoration');
      win.webContents.executeJavaScript(`
        try {
          localStorage.setItem('skipSessionRestore', 'true');
          console.log('🪟 Set skipSessionRestore flag');
        } catch(e) {
          console.error('Failed to set skipSessionRestore:', e);
        }
      `);
    }
    
    if (folderPathToOpen) {
      console.log('📁 Sending open-folder-path event with:', folderPathToOpen);
      win.webContents.send('open-folder-path', folderPathToOpen);

      const escapedPath = folderPathToOpen.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      win.webContents.executeJavaScript(`
        try {
          localStorage.setItem('pendingFolderPath', '${escapedPath}');
          console.log('📁 Set pendingFolderPath in localStorage');
        } catch(e) {
          console.error('Failed to set pendingFolderPath:', e);
        }
      `);
    }
  });

  win.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error('Failed to load:', errorCode, errorDescription);
  });

  win.once('ready-to-show', () => {
    console.log('Window ready to show');
    win.show();
  });

  win.on('closed', () => {
    console.log('Window closed');
    if (isChildWindow) {
      childWindows.delete(win);
    } else if (mainWindow === win) {
      mainWindow = null;
    }
  });

  win.on('maximize', () => {
    console.log('Window maximized');
    win.webContents.send('window-maximize-change', true);
  });

  win.on('unmaximize', () => {
    console.log('Window unmaximized');
    win.webContents.send('window-maximize-change', false);
  });

  if (!ipcHandlersRegistered) {
    registerIpcHandlers();
    registerTerminalHandlers();
    ipcHandlersRegistered = true;
  }
  if (!globalShortcutsRegistered) {
    registerGlobalShortcuts();
    globalShortcutsRegistered = true;
  }

  return win;
}

// ===========================
// WEBVIEW PERMISSIONS
// ===========================
app.on('web-contents-created', (event, contents) => {
  // Allow webview to load content
  contents.on('will-attach-webview', (event, webPreferences, params) => {
    // Strip away preload scripts to avoid conflicts
    delete webPreferences.preload;
    delete webPreferences.preloadURL;
    // Allow webview to load
    event.preventDefault();
  });
});

// ===========================
// GLOBAL SHORTCUTS
// ===========================
function registerGlobalShortcuts() {
  console.log('Registering global shortcuts...');

  globalShortcut.register('CommandOrControl+N', () => {
    console.log('Shortcut: New File');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('shortcut', 'new-file');
    }
  });

  globalShortcut.register('CommandOrControl+Shift+N', () => {
    console.log('Shortcut: New Window');
    createWindow({ isChildWindow: true });
  });

  globalShortcut.register('CommandOrControl+W', () => {
    console.log('Shortcut: Close Window');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
  });

  globalShortcut.register('F11', () => {
    console.log('Shortcut: Toggle Full Screen');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  globalShortcut.register('CommandOrControl+Shift+I', () => {
    console.log('Shortcut: Toggle Dev Tools');
    if (mainWindow && !mainWindow.isDestroyed() && process.env.NODE_ENV === 'development') {
      mainWindow.webContents.toggleDevTools();
    }
  });

  console.log('✅ Global shortcuts registered');
}

// ===========================
// FILESYSTEM HELPERS
// ===========================

const IGNORED_DIR_NAMES = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache']);

function makeNodeId(fullPath) {
  return crypto.createHash('md5').update(fullPath).digest('hex');
}

async function buildTree(targetPath) {
  const stat = await fs.stat(targetPath);
  const name = path.basename(targetPath);

  if (!stat.isDirectory()) {
    return {
      id: makeNodeId(targetPath),
      name,
      type: 'file',
      path: targetPath,
    };
  }

  const entries = await fs.readdir(targetPath, { withFileTypes: true });

  const children = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.env') continue;
    if (IGNORED_DIR_NAMES.has(entry.name)) continue;

    const childPath = path.join(targetPath, entry.name);
    try {
      const childNode = await buildTree(childPath);
      children.push(childNode);
    } catch (err) {
      console.warn('Skipping unreadable entry:', childPath, err.message);
    }
  }

  children.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return {
    id: makeNodeId(targetPath),
    name,
    type: 'folder',
    path: targetPath,
    children,
  };
}

// ===========================
// RECENT FILES HELPERS
// ===========================

function addRecentFile(filePath) {
  const recent = recentStore.get('files', []);
  const filtered = recent.filter((f) => f.path !== filePath);
  const newEntry = {
    path: filePath,
    name: path.basename(filePath),
    timestamp: Date.now(),
  };
  filtered.unshift(newEntry);
  if (filtered.length > 20) filtered.pop();
  recentStore.set('files', filtered);
  console.log('📁 Added to recent files:', newEntry);
  return filtered;
}

function getRecentFiles() {
  return recentStore.get('files', []);
}

function clearRecentFiles() {
  recentStore.delete('files');
}

// ===========================
// GIT CLONE HELPERS
// ===========================

function isValidGitUrl(url) {
  if (!url || typeof url !== 'string') return false;

  const trimmed = url.trim();

  const httpsRegex =
    /^https:\/\/[a-zA-Z0-9][a-zA-Z0-9-._]*\.[a-zA-Z]{2,}(?::\d+)?\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(?:\.git)?$/;

  const sshRegex = /^git@[a-zA-Z0-9][a-zA-Z0-9-._]*:[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(?:\.git)?$/;

  return httpsRegex.test(trimmed) || sshRegex.test(trimmed);
}

function extractRepoName(repoUrl) {
  const trimmed = repoUrl.trim();

  let name = trimmed.replace(/\.git$/, '');

  const parts = name.split(/[/:]/);
  name = parts[parts.length - 1];

  name = name.split(/[?#]/)[0];

  return name;
}

function checkGitInstalled() {
  return new Promise((resolve) => {
    const git = spawn('git', ['--version']);
    let output = '';

    git.stdout.on('data', (data) => {
      output += data.toString();
    });

    git.on('close', (code) => {
      resolve(code === 0);
    });

    git.on('error', () => {
      resolve(false);
    });

    setTimeout(() => {
      git.kill();
      resolve(false);
    }, 5000);
  });
}

function cloneRepository(repoUrl, targetPath) {
  return new Promise((resolve, reject) => {
    let output = '';
    let errorOutput = '';

    const git = spawn('git', ['clone', repoUrl, targetPath], {
      stdio: 'pipe',
      env: process.env,
    });

    git.stdout.on('data', (data) => {
      output += data.toString();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('clone-progress', data.toString());
      }
    });

    git.stderr.on('data', (data) => {
      errorOutput += data.toString();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('clone-progress', data.toString());
      }
    });

    git.on('close', (code) => {
      if (code === 0) {
        resolve({ success: true, output, errorOutput });
      } else {
        let errorMessage = `Git clone failed with code ${code}`;

        if (errorOutput.includes('Repository not found')) {
          errorMessage = 'Repository not found. Please check the URL and your permissions.';
        } else if (errorOutput.includes('Authentication failed')) {
          errorMessage = 'Authentication failed. Please check your credentials.';
        } else if (errorOutput.includes('Permission denied')) {
          errorMessage = 'Permission denied. Please check your SSH keys or repository access.';
        } else if (errorOutput.includes('Could not resolve host')) {
          errorMessage = 'Network error. Please check your internet connection.';
        } else if (errorOutput.includes('Connection refused')) {
          errorMessage = 'Connection refused. Please check the repository URL.';
        } else if (errorOutput.includes('SSL certificate problem')) {
          errorMessage = 'SSL certificate problem. Please check your network configuration.';
        } else if (errorOutput.includes('not a git repository')) {
          errorMessage = 'Invalid Git repository URL.';
        } else if (errorOutput) {
          errorMessage = errorOutput.trim();
        }

        reject({ success: false, error: errorMessage, output: errorOutput });
      }
    });

    git.on('error', (err) => {
      reject({ success: false, error: err.message });
    });
  });
}

function getFileHistory(filePath) {
  return new Promise((resolve) => {
    if (!filePath || typeof filePath !== 'string') {
      resolve({ success: false, error: 'No file path provided' });
      return;
    }

    const dir = path.dirname(filePath);
    const fileName = path.basename(filePath);

    const FIELD_SEP = '\x1f';
    const RECORD_SEP = '\x1e';
    const format = `%H${FIELD_SEP}%h${FIELD_SEP}%an${FIELD_SEP}%aI${FIELD_SEP}%s${RECORD_SEP}`;
    const cmd = `git log --follow --pretty=format:"${format}" -- "${fileName}"`;

    exec(cmd, { cwd: dir, maxBuffer: 20 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        if (/not a git repository/i.test(stderr || '') || /not a git repository/i.test(error.message || '')) {
          resolve({ success: false, error: 'Not a git repository' });
          return;
        }
        resolve({ success: false, error: (stderr && stderr.trim()) || error.message });
        return;
      }

      const entries = stdout
        .split(RECORD_SEP)
        .map((rec) => rec.replace(/^\n/, '').trim())
        .filter(Boolean)
        .map((rec) => {
          const [hash, shortHash, author, date, message] = rec.split(FIELD_SEP);
          return { hash, shortHash, author, date, message };
        });

      resolve({ success: true, entries });
    });
  });
}

// ============================================================
// TERMINAL IPC HANDLERS
// ============================================================
function registerTerminalHandlers() {
  console.log('[Terminal] Registering IPC handlers...');

  ipcMain.handle('terminal:create', async (event, terminalId, options) => {
    console.log(`[Terminal] Creating terminal ${terminalId} with options:`, options);
    const result = createTerminalProcess(terminalId, options);
    if (!result.success) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:error', terminalId, result.error);
      }
    }
    return result;
  });

  ipcMain.handle('terminal:write', async (event, terminalId, data) => {
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal) {
      return { success: false, error: 'Terminal not found' };
    }
    try {
      if (terminal.process && !terminal.process.destroyed) {
        terminal.process.write(data);
        return { success: true };
      } else {
        return { success: false, error: 'Process already destroyed' };
      }
    } catch (error) {
      console.error(`[Terminal] Failed to write to ${terminalId}:`, error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('terminal:resize', async (event, terminalId, cols, rows) => {
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal) {
      return { success: false, error: 'Terminal not found' };
    }
    try {
      if (terminal.process && !terminal.process.destroyed) {
        terminal.process.resize(cols, rows);
        terminal.cols = cols;
        terminal.rows = rows;
        return { success: true };
      } else {
        return { success: false, error: 'Process already destroyed' };
      }
    } catch (error) {
      console.error(`[Terminal] Failed to resize ${terminalId}:`, error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('terminal:kill', async (event, terminalId) => {
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal) {
      console.log(`[Terminal] No process found for ${terminalId}`);
      return { success: false, error: 'Terminal not found' };
    }
    try {
      if (terminal.process && !terminal.process.destroyed) {
        terminal.process.kill();
      }
      terminalProcesses.delete(terminalId);
      console.log(`[Terminal] Killed process for ${terminalId}`);
      return { success: true };
    } catch (error) {
      console.error(`[Terminal] Failed to kill process for ${terminalId}:`, error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('terminal:clear', async (event, terminalId) => {
    console.log(`[Terminal] Clear request for ${terminalId}`);
    return { success: true };
  });

  ipcMain.handle('terminal:status', async (event, terminalId) => {
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal) {
      return { exists: false };
    }
    return {
      exists: true,
      pid: terminal.pid,
      cwd: terminal.cwd,
      profile: terminal.profile,
      status: terminal.status || 'running',
      exitCode: terminal.exitCode,
    };
  });

  ipcMain.handle('terminal:restart', async (event, terminalId) => {
    console.log(`[Terminal] Restarting ${terminalId}`);
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal) {
      return { success: false, error: 'Terminal not found' };
    }
    
    try {
      if (terminal.process && !terminal.process.destroyed) {
        terminal.process.kill();
      }
      
      const options = {
        profile: terminal.profile,
        cwd: terminal.cwd,
        cols: terminal.cols || 80,
        rows: terminal.rows || 24,
      };
      
      terminalProcesses.delete(terminalId);
      
      const result = createTerminalProcess(terminalId, options);
      return result;
    } catch (error) {
      console.error(`[Terminal] Failed to restart ${terminalId}:`, error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('terminal:cwd', async (event, terminalId) => {
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal) {
      return { success: false, error: 'Terminal not found' };
    }
    return { success: true, cwd: terminal.cwd };
  });

  ipcMain.handle('workspace:set', async (event, workspacePath) => {
    console.log(`[Workspace] Setting workspace path: ${workspacePath}`);
    try {
      const fsSync = require('fs');
      if (!fsSync.existsSync(workspacePath) || !fsSync.statSync(workspacePath).isDirectory()) {
        return { success: false, error: 'Invalid workspace path' };
      }
      store.set('workspacePath', workspacePath);
      return { success: true };
    } catch (error) {
      console.error('[Workspace] Failed to set workspace:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('workspace:get', async () => {
    const workspacePath = getWorkspacePath();
    console.log(`[Workspace] Getting workspace path: ${workspacePath}`);
    return { success: true, path: workspacePath };
  });

  ipcMain.handle('workspace:clear', async () => {
    console.log('[Workspace] Clearing workspace path');
    store.delete('workspacePath');
    return { success: true };
  });

  // Clean up all terminals when app quits
  app.on('before-quit', () => {
    console.log('[Terminal] Cleaning up all terminal processes...');
    for (const [id, terminal] of terminalProcesses) {
      try {
        if (terminal.process && !terminal.process.destroyed) {
          terminal.process.kill();
        }
      } catch (e) {
        console.error(`[Terminal] Failed to cleanup ${id}:`, e);
      }
    }
    terminalProcesses.clear();
  });
}

// ===========================
// IPC HANDLERS - REGISTERED AFTER WINDOW CREATION (ONCE, PROCESS-WIDE)
// ===========================
function registerIpcHandlers() {
  console.log('Registering IPC handlers...');

  // Window controls
  ipcMain.on('window-minimize', (event) => {
    console.log('IPC: window-minimize called');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.minimize();
  });

  ipcMain.on('window-maximize', (event) => {
    console.log('IPC: window-maximize called');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (win.isMaximized()) {
        win.unmaximize();
      } else {
        win.maximize();
      }
    }
  });

  ipcMain.on('window-close', (event) => {
    console.log('IPC: window-close called');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.close();
  });

  ipcMain.handle('window-is-maximized', (event) => {
    console.log('IPC: window-is-maximized called');
    const win = BrowserWindow.fromWebContents(event.sender);
    return win ? win.isMaximized() : false;
  });

  // Window background
  ipcMain.handle('window-set-background-color', (event, hexColor) => {
    console.log('IPC: window-set-background-color called:', hexColor);
    try {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (win && !win.isDestroyed() && typeof hexColor === 'string') {
        win.setBackgroundColor(hexColor);
      }
      return { success: true };
    } catch (err) {
      console.error('window-set-background-color error:', err);
      return { success: false, error: err.message };
    }
  });

  let isQuitting = false;

  app.on('before-quit', async (e) => {
    if (isQuitting) return;
    e.preventDefault();
    isQuitting = true;

    const windows = BrowserWindow.getAllWindows();

    try {
      await Promise.all(
        windows.map((win) => {
          if (win.isDestroyed()) return Promise.resolve();
          return win.webContents.executeJavaScript(`
            (async () => {
              if (window.__saveSession) {
                try { await window.__saveSession(); } catch (e) { console.error('Session save failed:', e); }
              }
            })();
          `).catch((err) => console.error('executeJavaScript failed:', err));
        })
      );
    } catch (err) {
      console.error('Failed to flush sessions before quit:', err);
    }

    app.quit();
  });

  // ===========================
  // NEW WINDOW / CLOSE WINDOW
  // ===========================
  ipcMain.on('window-new', (event, folderPath) => {
    console.log('IPC: window-new called', folderPath);
    createWindow({ 
      isChildWindow: true, 
      folderPathToOpen: folderPath || null,
      isNewWindow: !folderPath
    });
  });

  ipcMain.on('window-close-current', (event) => {
    console.log('IPC: window-close-current called');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win.close();
    }
  });

  // Store methods
  ipcMain.handle('store-get', (event, key) => {
    console.log('IPC: store-get called for key:', key);
    return store.get(key);
  });

  ipcMain.handle('store-set', (event, key, value) => {
    console.log('IPC: store-set called for key:', key);
    store.set(key, value);
    return true;
  });

  ipcMain.handle('store-delete', (event, key) => {
    console.log('IPC: store-delete called for key:', key);
    store.delete(key);
    return true;
  });

  // Dialog
  ipcMain.handle('dialog-open-folder', async (event) => {
    console.log('IPC: dialog-open-folder called');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return null;

    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const folderPath = result.filePaths[0];
    console.log('📁 Folder selected:', folderPath);
    addRecentFile(folderPath);
    return folderPath;
  });

  // Recent files
  ipcMain.handle('get-recent-files', () => {
    return getRecentFiles();
  });

  ipcMain.handle('clear-recent-files', () => {
    clearRecentFiles();
    return true;
  });

  // ===========================
  // WORKSPACE FILE HANDLERS
  // ===========================
  ipcMain.handle('dialog-open-workspace-file', async (event) => {
    console.log('IPC: dialog-open-workspace-file called');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return null;

    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Code Workspace', extensions: ['code-workspace', 'json'] }],
    });

    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('workspace-read', async (event, filePath) => {
    console.log('IPC: workspace-read called:', filePath);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(content);
      return { success: true, data: parsed, path: filePath };
    } catch (err) {
      console.error('workspace-read error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('dialog-save-workspace-file', async (event, defaultName) => {
    console.log('IPC: dialog-save-workspace-file called:', defaultName);
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return null;

    const result = await dialog.showSaveDialog(win, {
      defaultPath: defaultName || 'workspace.code-workspace',
      filters: [{ name: 'Code Workspace', extensions: ['code-workspace'] }],
    });

    if (result.canceled || !result.filePath) return null;
    return result.filePath;
  });

  ipcMain.handle('workspace-write', async (event, filePath, data) => {
    console.log('IPC: workspace-write called:', filePath);
    try {
      await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
      addRecentFile(filePath);
      return { success: true };
    } catch (err) {
      console.error('workspace-write error:', err);
      return { success: false, error: err.message };
    }
  });

  // ===========================
  // GITHUB CLONE
  // ===========================
  ipcMain.handle('clone-repository', async (event, repoUrl, targetPath) => {
    console.log('IPC: clone-repository called:', repoUrl, targetPath);

    try {
      if (!isValidGitUrl(repoUrl)) {
        console.error('Invalid Git repository URL:', repoUrl);
        return {
          success: false,
          error: 'Invalid Git repository URL. Please use a valid HTTPS or SSH Git URL.',
        };
      }

      const gitInstalled = await checkGitInstalled();
      if (!gitInstalled) {
        console.error('Git is not installed');
        return {
          success: false,
          error: 'Git is not installed. Please install Git and restart the IDE.',
        };
      }

      const repoName = extractRepoName(repoUrl);
      if (!repoName) {
        console.error('Could not extract repository name from URL:', repoUrl);
        return {
          success: false,
          error: 'Could not determine repository name from URL.',
        };
      }

      const clonedRepoPath = path.join(targetPath, repoName);
      console.log('Cloning to:', clonedRepoPath);

      try {
        await fs.access(clonedRepoPath);
        return {
          success: false,
          error: `Folder "${repoName}" already exists in the selected location. Please choose a different folder.`,
        };
      } catch {
        // Folder doesn't exist, proceed with clone
      }

      await fs.mkdir(targetPath, { recursive: true });

      try {
        const cloneResult = await cloneRepository(repoUrl, clonedRepoPath);
        console.log('Clone completed successfully');
      } catch (cloneError) {
        console.error('Clone failed:', cloneError);
        try {
          await fs.rm(clonedRepoPath, { recursive: true, force: true });
        } catch (cleanupError) {
          console.error('Cleanup failed:', cleanupError);
        }
        return {
          success: false,
          error: cloneError.error || 'Failed to clone repository.',
        };
      }

      try {
        await fs.access(clonedRepoPath);
      } catch {
        return {
          success: false,
          error: 'Clone completed but repository folder not found.',
        };
      }

      let tree;
      try {
        tree = await buildTree(clonedRepoPath);
      } catch (treeError) {
        console.error('Failed to build tree:', treeError);
        return {
          success: false,
          error: 'Repository cloned but failed to load file tree.',
        };
      }

      addRecentFile(clonedRepoPath);

      return {
        success: true,
        tree,
        path: clonedRepoPath,
        repoName,
      };
    } catch (err) {
      console.error('clone-repository error:', err);
      return {
        success: false,
        error: err.message || 'An unexpected error occurred.',
      };
    }
  });

  // ===========================
  // FILE HISTORY (TIMELINE)
  // ===========================
  ipcMain.handle('file:get-history', async (event, filePath) => {
    console.log('IPC: file:get-history called for:', filePath);
    try {
      return await getFileHistory(filePath);
    } catch (err) {
      console.error('file:get-history error:', err);
      return { success: false, error: err.message };
    }
  });

  // ===========================
  // FILESYSTEM METHODS
  // ===========================
  ipcMain.handle('fs-read-tree', async (event, folderPath) => {
    console.log('IPC: fs-read-tree called for:', folderPath);
    try {
      const tree = await buildTree(folderPath);
      addRecentFile(folderPath);
      return { success: true, tree };
    } catch (err) {
      console.error('fs-read-tree error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-read-file', async (event, filePath) => {
    console.log('IPC: fs-read-file called for:', filePath);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return { success: true, content };
    } catch (err) {
      console.error('fs-read-file error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-read-image', async (event, filePath) => {
    console.log('📷 IPC: fs-read-image called for:', filePath);
    try {
      const stats = await fs.stat(filePath);
      console.log('📷 File size:', stats.size, 'bytes');
      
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

      const buffer = await fs.readFile(filePath);
      console.log('📷 Buffer length:', buffer.length, 'bytes');
      
      const base64 = buffer.toString('base64');
      console.log('📷 Base64 length:', base64.length);
      
      const dataUrl = `data:${mimeType};base64,${base64}`;
      console.log('📷 Data URL prefix:', dataUrl.substring(0, 50));
      
      return {
        success: true,
        data: dataUrl,
        mimeType,
        size: stats.size,
        fileName: path.basename(filePath)
      };
    } catch (err) {
      console.error('[Image Read Error]', err);
      return {
        success: false,
        error: err.message || 'Failed to read image file'
      };
    }
  });

  ipcMain.handle('fs-write-file', async (event, filePath, content) => {
    console.log('IPC: fs-write-file called for:', filePath);
    try {
      await fs.writeFile(filePath, content, 'utf-8');
      return { success: true };
    } catch (err) {
      console.error('fs-write-file error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-create-file', async (event, parentPath, name) => {
    console.log('IPC: fs-create-file called:', parentPath, name);
    try {
      const newPath = path.join(parentPath, name);
      await fs.writeFile(newPath, '', { flag: 'wx' });
      return { success: true, path: newPath };
    } catch (err) {
      console.error('fs-create-file error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-create-folder', async (event, parentPath, name) => {
    console.log('IPC: fs-create-folder called:', parentPath, name);
    try {
      const newPath = path.join(parentPath, name);
      await fs.mkdir(newPath);
      return { success: true, path: newPath };
    } catch (err) {
      console.error('fs-create-folder error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-delete-path', async (event, targetPath) => {
    console.log('IPC: fs-delete-path called:', targetPath);
    try {
      await fs.rm(targetPath, { recursive: true, force: true });
      return { success: true };
    } catch (err) {
      console.error('fs-delete-path error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-rename-path', async (event, targetPath, newName) => {
    console.log('IPC: fs-rename-path called:', targetPath, '->', newName);
    try {
      const parentDir = path.dirname(targetPath);
      const newPath = path.join(parentDir, newName);
      if (newPath === targetPath) {
        return { success: true, path: newPath };
      }
      try {
        await fs.access(newPath);
        return { success: false, error: 'A file or folder with that name already exists.' };
      } catch {
        // doesn't exist yet, good to proceed
      }
      await fs.rename(targetPath, newPath);
      return { success: true, path: newPath };
    } catch (err) {
      console.error('fs-rename-path error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-move-path', async (event, sourcePath, destFolderPath) => {
    console.log('IPC: fs-move-path called:', sourcePath, '->', destFolderPath);
    try {
      const fileName = path.basename(sourcePath);
      const destPath = path.join(destFolderPath, fileName);
      if (destPath === sourcePath) {
        return { success: true, path: destPath };
      }
      try {
        await fs.access(destPath);
        return {
          success: false,
          error: 'A file or folder with that name already exists in the destination.',
        };
      } catch {
        // doesn't exist yet, good to proceed
      }
      await fs.rename(sourcePath, destPath);
      return { success: true, path: destPath };
    } catch (err) {
      console.error('fs-move-path error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-duplicate-path', async (event, targetPath) => {
    console.log('IPC: fs-duplicate-path called:', targetPath);
    try {
      const parentDir = path.dirname(targetPath);
      const ext = path.extname(targetPath);
      const base = path.basename(targetPath, ext);

      let candidate = path.join(parentDir, `${base} copy${ext}`);
      let counter = 2;
      while (true) {
        try {
          await fs.access(candidate);
          candidate = path.join(parentDir, `${base} copy ${counter}${ext}`);
          counter += 1;
        } catch {
          break;
        }
      }

      const stat = await fs.stat(targetPath);
      if (stat.isDirectory()) {
        await fs.cp(targetPath, candidate, { recursive: true });
      } else {
        await fs.copyFile(targetPath, candidate);
      }
      return { success: true, path: candidate };
    } catch (err) {
      console.error('fs-duplicate-path error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-copy-path-to-clipboard', (event, targetPath) => {
    console.log('IPC: fs-copy-path-to-clipboard called:', targetPath);
    try {
      clipboard.writeText(targetPath);
      return { success: true };
    } catch (err) {
      console.error('fs-copy-path-to-clipboard error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-copy-relative-path-to-clipboard', (event, targetPath, rootPath) => {
    console.log('IPC: fs-copy-relative-path-to-clipboard called:', targetPath, rootPath);
    try {
      const relative = rootPath ? path.relative(rootPath, targetPath) : targetPath;
      clipboard.writeText(relative || path.basename(targetPath));
      return { success: true };
    } catch (err) {
      console.error('fs-copy-relative-path-to-clipboard error:', err);
      return { success: false, error: err.message };
    }
  });

  // ===========================
  // SESSION PERSISTENCE HANDLERS
  // ===========================
  ipcMain.handle('session:save', async (event, sessionData) => {
    console.log('[Session] Saving session via IPC');
    try {
      store.set('workspaceSession', sessionData);
      console.log('[Session] Session saved via IPC');
      return { success: true };
    } catch (err) {
      console.error('[Session] Save failed:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('session:load', async () => {
    console.log('[Session] Loading session via IPC');
    try {
      const session = store.get('workspaceSession');
      console.log('[Session] Session loaded via IPC:', session ? 'found' : 'not found');
      return session || null;
    } catch (err) {
      console.error('[Session] Load failed:', err);
      return null;
    }
  });

  ipcMain.handle('session:clear', async () => {
    console.log('[Session] Clearing session via IPC');
    try {
      store.delete('workspaceSession');
      console.log('[Session] Session cleared via IPC');
      return { success: true };
    } catch (err) {
      console.error('[Session] Clear failed:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-reveal-in-explorer', async (event, targetPath) => {
    console.log('IPC: fs-reveal-in-explorer called:', targetPath);
    try {
      shell.showItemInFolder(targetPath);
      return { success: true };
    } catch (err) {
      console.error('fs-reveal-in-explorer error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-open-with-default-app', async (event, targetPath) => {
    console.log('IPC: fs-open-with-default-app called:', targetPath);
    try {
      const err = await shell.openPath(targetPath);
      if (err) return { success: false, error: err };
      return { success: true };
    } catch (err) {
      console.error('fs-open-with-default-app error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-open-in-terminal', async (event, folderPath) => {
    console.log('IPC: fs-open-in-terminal called:', folderPath);
    try {
      const platform = process.platform;
      let command;
      if (platform === 'darwin') {
        command = `open -a Terminal "${folderPath}"`;
      } else if (platform === 'win32') {
        command = `start cmd /K "cd /d "${folderPath}""`;
      } else {
        command = `x-terminal-emulator --working-directory="${folderPath}" || gnome-terminal --working-directory="${folderPath}"`;
      }
      exec(command, (err) => {
        if (err) console.error('open-in-terminal exec error:', err);
      });
      return { success: true };
    } catch (err) {
      console.error('fs-open-in-terminal error:', err);
      return { success: false, error: err.message };
    }
  });

  // Save file dialog for untitled files
  ipcMain.handle('save-file-dialog', async (event, defaultName) => {
    console.log('IPC: save-file-dialog called:', defaultName);
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return null;

    const result = await dialog.showSaveDialog(win, {
      defaultPath: defaultName || 'Untitled.txt',
      properties: ['createDirectory'],
    });

    if (result.canceled || result.filePath === '') {
      return null;
    }

    return result.filePath;
  });

  // ===========================
  // CHECK FOR UPDATES
  // ===========================
  ipcMain.handle('check-for-updates', async () => {
    console.log('IPC: check-for-updates called');
    try {
      return {
        success: true,
        updateAvailable: false,
        version: app.getVersion(),
      };
    } catch (err) {
      console.error('check-for-updates error:', err);
      return { success: false, error: err.message };
    }
  });

  // ===========================
  // EXIT APP HANDLER
  // ===========================
  ipcMain.on('app-exit', () => {
    console.log('IPC: app-exit called');
    app.quit();
  });

  // ===========================
  // PRETTIER IPC HANDLERS
  // ===========================
  ipcMain.handle('prettier-file-exists', async (event, targetPath) => {
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('prettier-read-file-safe', async (event, targetPath) => {
    try {
      const content = await fs.readFile(targetPath, 'utf-8');
      return { success: true, content };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('prettier-parent-dir', async (event, targetPath) => {
    try {
      let currentDir = targetPath;
      for (let i = 0; i < 5; i++) {
        const parent = path.dirname(currentDir);
        if (parent === currentDir) break;
        currentDir = parent;
        try {
          await fs.access(path.join(currentDir, 'package.json'));
          return currentDir;
        } catch {
          // continue searching
        }
      }
      return null;
    } catch (err) {
      return null;
    }
  });

  console.log('✅ IPC handlers registered successfully');
}

// ===========================
// DEEP LINK HANDLER
// ===========================
function handleDeepLink(url) {
  console.log('Deep link received:', url);

  try {
    const parsed = new URL(url);
    const action = parsed.hostname || parsed.pathname.replace(/^\/+/, '');

    if (action === 'verified') {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
        mainWindow.webContents.send('email-verified');
      }
      store.set('deepLinkUrl', url);
    } else if (action === 'auth') {
      const params = new URLSearchParams(parsed.search);
      const token = params.get('token');
      if (token && mainWindow) {
        mainWindow.webContents.send('auth-token', token);
      }
    } else {
      console.warn('Unknown deep link action:', action);
    }
  } catch (err) {
    console.error('Failed to parse deep link URL:', err);
  }
}

app.on('open-url', (event, url) => {
  event.preventDefault();
  handleDeepLink(url);
});

app.on('will-quit', () => {
  console.log('Cleaning up global shortcuts...');
  globalShortcut.unregisterAll();
});

app.whenReady().then(() => {
  console.log('App ready');
  createWindow();

  const deepLinkUrl = process.argv.find((arg) => arg.startsWith('codesync://'));
  if (deepLinkUrl) {
    setTimeout(() => handleDeepLink(deepLinkUrl), 1500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
});