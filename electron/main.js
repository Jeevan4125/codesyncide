const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  clipboard,
  globalShortcut,
  screen,
  protocol,
  session,
} = require('electron');
const Store = require('electron-store');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { exec, spawn } = require('child_process');
const http = require('http');
const url = require('url');
const os = require('os');
const pty = require('node-pty');
const { GitService } = require('./gitService');
const { AndroidDevService } = require('./androidDevService');
const { registerAndroidIpcHandlers } = require('./androidIpcHandlers');
const { FlutterDevService } = require('./flutterDevService');
const { ScrcpyService } = require('./scrcpyService');
const { ApiTrafficService } = require('./apiTrafficService');
const { ExtensionService, normalizeRegistryUrl } = require('./extensions/extensionService');
const { NativeExtensionHost, validateNativeExtensionId } = require('./extensions/nativeExtensionHost');
const { ExtensionCliBridge } = require('./extensions/extensionCliBridge');

NativeExtensionHost.registerScheme(protocol);

console.log('Main process starting...');

const store = new Store({
  name: 'cloud-ide-auth',
  encryptionKey: 'your-secure-encryption-key-change-this',
});

const recentStore = new Store({
  name: 'recent-files',
});
const extensionStore = new Store({
  name: 'extensions',
});
const extensionService = new ExtensionService({ app, store: extensionStore });

let mainWindow = null;
let githubOAuthListenerCount = 0;
const pendingGitHubOAuthResults = [];
const childWindows = new Set();
let ipcHandlersRegistered = false;
let extensionIpcHandlersRegistered = false;
let gitIpcHandlersRegistered = false;
let globalShortcutsRegistered = false;
let staticPreviewServer = null;

// ============================================================
// SNAPSHOT MANAGER - Import from external file
// ============================================================
const { SnapshotManager } = require('./snapshotManager');
const snapshotManager = new SnapshotManager();
const gitService = new GitService();
const androidDevService = new AndroidDevService({
  paths: store.get('androidToolPaths', {}),
});
const flutterDevService = new FlutterDevService({
  flutterPath: store.get('flutterSdkPath', null),
  androidDevService,
});
const scrcpyService = new ScrcpyService({
  scrcpyPath: store.get('scrcpyPath', null),
  androidDevService,
});
const apiTrafficService = new ApiTrafficService();
const flutterRunWindows = new Map();
const pendingFlutterEvents = new Map();
const logcatWindows = new Map();
const sdkInstallWindows = new Map();
const scrcpyWindows = new Map();
const androidToolWindows = new Set();

function sendFlutterEvent(event) {
  const contents = flutterRunWindows.get(event.id);
  if (contents && !contents.isDestroyed()) {
    contents.send('flutter:event', event);
    if (event.type === 'status' && event.command === 'run' && ['stopped', 'failed'].includes(event.status)) {
      flutterRunWindows.delete(event.id);
    }
    return;
  }
  const pending = pendingFlutterEvents.get(event.id) || [];
  pending.push(event);
  pendingFlutterEvents.set(event.id, pending);
}

flutterDevService.onEvent(sendFlutterEvent);

androidDevService.on('logcatData', ({ serial, data }) => {
  const contents = logcatWindows.get(serial);
  if (contents && !contents.isDestroyed()) contents.send('android:logcat-data', { serial, data });
});
androidDevService.on('logcatError', ({ serial, error }) => {
  const contents = logcatWindows.get(serial);
  if (contents && !contents.isDestroyed()) contents.send('android:logcat-error', { serial, error });
});
androidDevService.on('sdkInstall', (event) => {
  const contents = sdkInstallWindows.get(event.packageId);
  if (contents && !contents.isDestroyed()) contents.send('android:sdk-install-event', event);
  if (event.type === 'status' && ['complete', 'failed'].includes(event.status)) {
    sdkInstallWindows.delete(event.packageId);
  }
});
androidDevService.on('processError', ({ avdName, error }) => {
  for (const contents of androidToolWindows) {
    if (!contents.isDestroyed()) contents.send('android:process-error', { avdName, error });
  }
});
androidDevService.on('emulatorStarted', ({ avdName, pid }) => {
  if (process.platform !== 'win32') return;
  void runAndroidWindowHost('hide', pid, avdName).catch((error) => {
    console.error(`[Android Emulator] Unable to hide standalone window for "${avdName}":`, error);
    for (const contents of androidToolWindows) {
      if (!contents.isDestroyed()) {
        contents.send('android:process-error', {
          avdName,
          error: `The emulator started, but CodeSync could not hide its separate window before embedding: ${error.message}`,
        });
      }
    }
  });
});
androidDevService.on('emulatorExit', ({ avdName, code }) => {
  if (code === 0 || code === null) return;
  for (const contents of androidToolWindows) {
    if (!contents.isDestroyed()) {
      contents.send('android:process-error', {
        avdName,
        error: `The Android Emulator process exited with code ${code}. Check the SDK components and hardware acceleration.`,
      });
    }
  }
});

scrcpyService.on('event', (event) => {
  const contents = scrcpyWindows.get(event.serial);
  if (contents && !contents.isDestroyed()) contents.send('scrcpy:event', event);
  if (event.type === 'status' && ['stopped', 'failed'].includes(event.status)) {
    scrcpyWindows.delete(event.serial);
  }
});

function getAndroidCallerWindow(event) {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) throw new Error('Android development tools are unavailable for this window.');
  if (!androidToolWindows.has(win.webContents)) {
    androidToolWindows.add(win.webContents);
    win.webContents.once('destroyed', () => {
      androidToolWindows.delete(win.webContents);
      for (const [serial, contents] of scrcpyWindows) {
        if (contents !== win.webContents) continue;
        scrcpyWindows.delete(serial);
        void scrcpyService.stopMirror(serial).catch((error) => {
          console.error(`[scrcpy] Failed to stop mirror for ${serial} after its window closed:`, error);
        });
      }
      for (const [serial, contents] of logcatWindows) {
        if (contents !== win.webContents) continue;
        logcatWindows.delete(serial);
        androidDevService.stopLogcat(serial);
      }
    });
  }
  return win;
}

function getAndroidSdkInfo() {
  return {
    ...androidDevService.getSdkInfo(),
    windowEmbeddingAvailable: process.platform === 'win32',
  };
}

function runAndroidWindowHost(action, processId, avdName, options = {}, windowTitle = '') {
  if (process.platform !== 'win32') {
    return Promise.reject(new Error('Embedding an emulator window is supported only on Windows. The emulator remains available in its own window on this platform.'));
  }
  if (!Number.isInteger(processId) || processId <= 0) {
    return Promise.reject(new Error('A running CodeSync emulator process is required.'));
  }
  const scriptPath = app.isPackaged
    ? path.join(process.resourcesPath, 'androidWindowHost.ps1')
    : path.join(__dirname, 'androidWindowHost.ps1');
  const args = [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    scriptPath,
    '-Action',
    action,
    '-ProcessId',
    String(processId),
  ];
  if (avdName) args.push('-AvdName', avdName);
  if (windowTitle) args.push('-WindowTitle', windowTitle);
  for (const [key, value] of Object.entries(options)) args.push(`-${key}`, String(value));
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stdout = [];
    const stderr = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Native emulator window operation timed out.'));
    }, 35000);
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(stdout).toString('utf8').trim());
      else reject(new Error(Buffer.concat(stderr).toString('utf8').trim() || `Native window helper exited with code ${code}.`));
    });
  });
}

// ============================================================
// TERMINAL PROCESS MANAGEMENT
// ============================================================
const terminalProcesses = new Map();
const extensionHost = new NativeExtensionHost({
  app,
  BrowserWindow,
  protocol,
  session,
  ipcMain,
  extensionService,
  getMainWindow: () => mainWindow,
  services: {
    dialog,
    getWorkspacePath,
    createTerminal: createTerminalProcess,
    terminalProcesses,
    git: gitService,
  },
});
const extensionCliBridge = new ExtensionCliBridge({
  app,
  extensionService,
  extensionHost,
  setRegistry: (registryUrl) => {
    const validatedUrl = normalizeRegistryUrl(registryUrl);
    extensionStore.set('registryUrl', validatedUrl);
    return { registryUrl: validatedUrl };
  },
});

function getWorkspacePath() {
  try {
    const workspacePath = store.get('workspacePath');
    if (workspacePath && typeof workspacePath === 'string') {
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

function resolveExecutableCandidates(candidates) {
  const fs = require('fs');
  const path = require('path');

  const seen = new Set();
  const allCandidates = [];
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    allCandidates.push(candidate);
  }

  for (const candidate of allCandidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch (error) {
      // ignore invalid candidate paths
    }
  }

  const envPath = process.env.PATH || '';
  for (const entry of envPath.split(path.delimiter)) {
    for (const candidate of allCandidates) {
      const baseName = candidate.split(/[\\/]/).pop();
      if (!baseName) continue;
      const resolved = path.join(entry, baseName);
      try {
        if (resolved && fs.existsSync(resolved)) {
          return resolved;
        }
      } catch (error) {
        // ignore
      }
    }
  }

  return null;
}

function getAvailableShells() {
  const platform = process.platform;
  const profileMap = [
    { profile: 'pwsh', candidates: [
      'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
      'C:\\Program Files (x86)\\PowerShell\\7\\pwsh.exe',
      'pwsh.exe',
      'pwsh'
    ] },
    { profile: 'powershell', candidates: [
      'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      'powershell.exe',
      'powershell'
    ] },
    { profile: 'cmd', candidates: ['C:\\Windows\\System32\\cmd.exe', 'cmd.exe', 'cmd'] },
    { profile: 'bash', candidates: [
      'C:\\Program Files\\Git\\bin\\bash.exe',
      'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
      'bash.exe',
      'bash'
    ] },
    { profile: 'zsh', candidates: ['/bin/zsh', '/usr/bin/zsh', 'zsh'] },
  ];

  const available = [];
  for (const item of profileMap) {
    const command = resolveExecutableCandidates(item.candidates);
    const isAvailable = platform === 'win32'
      ? !['pwsh', 'powershell', 'cmd', 'bash', 'zsh'].includes(item.profile) || !!command
      : item.profile === 'zsh' || item.profile === 'bash' || item.profile === 'pwsh' ? !!command : true;

    if (isAvailable && command) {
      available.push({
        profile: item.profile,
        command,
        args: item.profile === 'cmd' ? [] : ['-NoLogo', '-NoProfile']
      });
    }
  }

  if (platform === 'win32' && available.length === 0) {
    return [{ profile: 'cmd', command: 'cmd.exe', args: [] }];
  }

  return available;
}

function getDefaultShellProfile() {
  const shells = getAvailableShells();
  const preferredOrder = ['pwsh', 'powershell', 'cmd', 'bash', 'zsh'];
  const found = preferredOrder
    .map((profile) => shells.find((shell) => shell.profile === profile))
    .find(Boolean);
  return found ? found.profile : (process.platform === 'win32' ? 'cmd' : 'bash');
}

function getEffectiveShellProfile(profile) {
  const shells = getAvailableShells();
  const requestedProfile = profile || getDefaultShellProfile();
  if (shells.some((shell) => shell.profile === requestedProfile)) {
    return requestedProfile;
  }
  return shells[0]?.profile || (process.platform === 'win32' ? 'cmd' : 'bash');
}

function getShell(profile) {
  const platform = process.platform;
  const shells = getAvailableShells();
  const normalizedProfile = getEffectiveShellProfile(profile);
  const match = shells.find((shell) => shell.profile === normalizedProfile);

  if (match) {
    return match.command;
  }

  if (platform === 'win32') {
    if (normalizedProfile === 'pwsh') return 'pwsh.exe';
    if (normalizedProfile === 'powershell') return 'powershell.exe';
    if (normalizedProfile === 'cmd') return 'cmd.exe';
    if (normalizedProfile === 'bash') return 'bash.exe';
    return 'cmd.exe';
  }

  if (normalizedProfile === 'zsh') return '/bin/zsh';
  if (normalizedProfile === 'bash') return '/bin/bash';
  return '/bin/bash';
}

function getShellArgs(profile) {
  const platform = process.platform;
  const normalizedProfile = getEffectiveShellProfile(profile);

  if (platform === 'win32') {
    switch (normalizedProfile) {
      case 'pwsh':
      case 'powershell':
        return ['-NoLogo', '-NoProfile'];
      case 'cmd':
        return [];
      case 'bash':
        return ['--login', '-i'];
      default:
        return ['-NoLogo', '-NoProfile'];
    }
  }

  if (normalizedProfile === 'bash') return ['--login', '-i'];
  if (normalizedProfile === 'zsh') return ['-l'];
  return [];
}

function getDefaultCwd() {
  const workspacePath = getWorkspacePath();
  if (workspacePath) {
    return workspacePath;
  }
  return process.cwd();
}

function contentTypeFor(filePath) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
  };
  return types[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

async function serveStaticDirectory(directory) {
  if (staticPreviewServer) {
    await new Promise((resolve) => staticPreviewServer.close(resolve));
    staticPreviewServer = null;
  }

  const root = path.resolve(directory);
  const server = http.createServer(async (request, response) => {
    try {
      const requestPath = decodeURIComponent(url.parse(request.url || '/').pathname || '/');
      const relativePath = requestPath === '/' ? 'index.html' : requestPath.replace(/^[/\\]+/, '');
      let filePath = path.resolve(root, relativePath);
      if (!filePath.startsWith(root + path.sep) && filePath !== root) {
        response.writeHead(403);
        response.end('Forbidden');
        return;
      }
      try {
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
      } catch {
        // SPA fallback below.
        filePath = path.join(root, 'index.html');
      }
      const data = await fs.readFile(filePath);
      response.writeHead(200, { 'Content-Type': contentTypeFor(filePath), 'Cache-Control': 'no-cache' });
      response.end(data);
    } catch (error) {
      response.writeHead(404);
      response.end('Not found');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  staticPreviewServer = server;
  return { success: true, url: `http://localhost:${server.address().port}` };
}

function createTerminalProcess(terminalId, options = {}) {
  const existingTerminal = terminalProcesses.get(terminalId);
  if (existingTerminal && existingTerminal.status !== 'exited' &&
      existingTerminal.process && !existingTerminal.process.destroyed) {
    return {
      success: true,
      pid: existingTerminal.pid,
      cwd: existingTerminal.cwd,
    };
  }
  if (existingTerminal) {
    terminalProcesses.delete(terminalId);
  }

  const profile = options.profile || 'pwsh';
  const shell = getShell(profile);
  const args = getShellArgs(profile);
  
  let cwd = options.cwd || (options.workspacePath === null
    ? require('os').homedir()
    : options.workspacePath || getDefaultCwd());
  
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

    ptyProcess.onData((data) => {
      if (terminalProcesses.get(terminalId)?.process !== ptyProcess) return;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:data', terminalId, data);
      }
    });

    ptyProcess.onExit(({ exitCode }) => {
      console.log(`[Terminal] Process exited for ${terminalId} with code ${exitCode}`);
      const proc = terminalProcesses.get(terminalId);
      if (!proc || proc.process !== ptyProcess) return;
      proc.exitCode = exitCode;
      proc.status = 'exited';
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

function execCommand(command) {
  return new Promise((resolve, reject) => {
    exec(command, { windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
        return;
      }
      resolve(stdout);
    });
  });
}

async function getListeningPorts() {
  if (process.platform === 'win32') {
    const output = await execCommand('netstat -ano -p tcp');
    const rows = output.split(/\r?\n/).map((line) => {
      const match = line.trim().match(/^TCP\s+(.+?):(\d+)\s+\S+\s+LISTENING\s+(\d+)$/i);
      if (!match) return null;
      const address = match[1].replace(/^\[|\]$/g, '');
      return { address, port: Number(match[2]), pid: Number(match[3]) };
    }).filter(Boolean);

    const processNames = await Promise.all(rows.map(async (row) => {
      try {
        const task = await execCommand(`tasklist /FI "PID eq ${row.pid}" /FO CSV /NH`);
        const name = task.trim().match(/^"([^"]+)"/);
        return { ...row, process: name ? name[1] : 'Unknown process' };
      } catch {
        return { ...row, process: 'Unknown process' };
      }
    }));
    return processNames;
  }

  const output = await execCommand('lsof -nP -iTCP -sTCP:LISTEN -F pcPn');
  const ports = [];
  let processName = 'Unknown process';
  let pid = 0;
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('c')) processName = line.slice(1);
    if (line.startsWith('p')) pid = Number(line.slice(1));
    const match = line.match(/^n(?:\S+:)?(\d+)$/);
    if (match) ports.push({ address: 'localhost', port: Number(match[1]), pid, process: processName });
  }
  return ports;
}

// ===========================
// DEEP LINK
// ===========================
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('codesync', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('codesync');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    } else {
      createWindow();
    }

    const deepLinkUrl = argv.find((arg) => arg.startsWith('codesync://'));
    if (deepLinkUrl) {
      handleDeepLink(deepLinkUrl);
    }
  });
}

function createWindow(options = {}) {
  const { isChildWindow = false, folderPathToOpen = null, isNewWindow = false } = options;
  console.log('Creating window...', options);
  ensureIpcHandlersRegistered();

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
    githubOAuthListenerCount = 0;
  }

  const isDev = process.env.NODE_ENV === 'development';
  console.log('Is dev mode?', isDev);

  if (isDev) {
    const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5174';
    console.log(`Loading from Vite dev server: ${devServerUrl}`);
    win.loadURL(devServerUrl);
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
      githubOAuthListenerCount = 0;
      if (childWindows.size === 0) void extensionHost.dispose();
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

  if (!globalShortcutsRegistered) {
    registerGlobalShortcuts();
    globalShortcutsRegistered = true;
  }

  return win;
}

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
const MAX_TREE_NODES = 3000;
const MAX_TREE_DEPTH = 32;

function makeNodeId(fullPath) {
  return crypto.createHash('md5').update(fullPath).digest('hex');
}

async function buildTree(targetPath, state = { nodes: 0, truncated: false }, depth = 0) {
  if (state.nodes >= MAX_TREE_NODES) {
    state.truncated = true;
    return null;
  }
  state.nodes += 1;
  const name = path.basename(targetPath);

  let entries;
  try {
    entries = await fs.readdir(targetPath, { withFileTypes: true });
  } catch {
    return {
      id: makeNodeId(targetPath),
      name,
      type: 'file',
      path: targetPath,
    };
  }

  const children = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.env') continue;
    if (IGNORED_DIR_NAMES.has(entry.name)) continue;
    if (state.nodes >= MAX_TREE_NODES) {
      state.truncated = true;
      break;
    }

    const childPath = path.join(targetPath, entry.name);
    if (entry.isDirectory() && depth < MAX_TREE_DEPTH) {
      const childNode = await buildTree(childPath, state, depth + 1);
      if (childNode) children.push(childNode);
    } else if (entry.isFile()) {
      state.nodes += 1;
      children.push({
        id: makeNodeId(childPath),
        name: entry.name,
        type: 'file',
        path: childPath,
      });
    }
    if (state.nodes % 250 === 0) await new Promise((resolve) => setImmediate(resolve));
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
// GIT HELPERS
// ===========================
function isValidGitUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  const httpsRegex = /^https:\/\/[a-zA-Z0-9][a-zA-Z0-9-._]*\.[a-zA-Z]{2,}(?::\d+)?\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(?:\.git)?$/;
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

  ipcMain.handle('terminal:output', async (event, terminalId, data) => {
    if (!terminalProcesses.has(terminalId)) {
      return { success: false, error: 'Terminal not found' };
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('terminal:output', terminalId, String(data));
    }
    return { success: true };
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

  ipcMain.handle('terminal:list-shells', async () => {
    const shells = getAvailableShells();
    return { success: true, shells: shells.map((shell) => ({
      profile: shell.profile,
      command: shell.command,
    })) };
  });

  ipcMain.handle('terminal:clear', async (event, terminalId) => {
    console.log(`[Terminal] Clear request for ${terminalId}`);
    const terminal = terminalProcesses.get(terminalId);
    if (!terminal || !terminal.process || terminal.process.destroyed) {
      return { success: false, error: 'Terminal not found' };
    }

    try {
      terminal.process.write('\x1bc');
      return { success: true };
    } catch (error) {
      console.error(`[Terminal] Failed to clear ${terminalId}:`, error);
      return { success: false, error: error.message };
    }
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
// CONTROLLED GIT IPC HANDLERS
// ===========================
function registerGitIpcHandlers() {
  if (gitIpcHandlersRegistered) return;
  const gitOperations = {
    status: (workspacePath) => gitService.status(workspacePath),
    initialize: (workspacePath) => gitService.initialize(workspacePath),
    stage: (workspacePath, files) => gitService.stage(workspacePath, files),
    stageAll: (workspacePath) => gitService.stageAll(workspacePath),
    unstage: (workspacePath, file) => gitService.unstage(workspacePath, file),
    unstageAll: (workspacePath) => gitService.unstageAll(workspacePath),
    discard: (workspacePath, file, confirmed) => gitService.discard(workspacePath, file, confirmed),
    resolveConflict: (workspacePath, file, choice) => gitService.resolveConflict(workspacePath, file, choice),
    diff: (workspacePath, file, staged) => gitService.diff(workspacePath, file, staged),
    commit: (workspacePath, message) => gitService.commit(workspacePath, message),
    commitAll: (workspacePath, message) => gitService.commitAll(workspacePath, message),
    branches: (workspacePath) => gitService.branches(workspacePath),
    createBranch: (workspacePath, name) => gitService.createBranch(workspacePath, name),
    renameBranch: (workspacePath, oldName, newName) => gitService.renameBranch(workspacePath, oldName, newName),
    switchBranch: (workspacePath, name, confirmed) => gitService.switchBranch(workspacePath, name, confirmed),
    deleteBranch: (workspacePath, name, force) => gitService.deleteBranch(workspacePath, name, force),
    remotes: async (workspacePath) => ({ success: true, remotes: await gitService.getRemotes(await gitService.requireRepository(workspacePath)) }),
    addRemote: (workspacePath, name, url) => gitService.addRemote(workspacePath, name, url),
    removeRemote: (workspacePath, name) => gitService.removeRemote(workspacePath, name),
    renameRemote: (workspacePath, oldName, newName) => gitService.renameRemote(workspacePath, oldName, newName),
    setRemoteUrl: (workspacePath, name, url) => gitService.setRemoteUrl(workspacePath, name, url),
    fetch: (workspacePath, remote) => gitService.fetch(workspacePath, remote),
    pull: (workspacePath, options) => gitService.pull(workspacePath, options),
    push: (workspacePath, remote) => gitService.push(workspacePath, remote),
    sync: (workspacePath, options) => gitService.sync(workspacePath, options),
    history: (workspacePath, limit) => gitService.history(workspacePath, limit),
    commitDetails: (workspacePath, hash) => gitService.commitDetails(workspacePath, hash),
    fileHistory: (workspacePath, file, limit) => gitService.fileHistory(workspacePath, file, limit),
    commitFileDiff: (workspacePath, hash, file) => gitService.commitFileDiff(workspacePath, hash, file),
    graph: (workspacePath, limit) => gitService.graph(workspacePath, limit),
    blame: (workspacePath, file) => gitService.blame(workspacePath, file),
  };

  const normalizePathForCompare = (p) => {
    if (!p) return '';
    const resolved = path.resolve(p).replace(/\\/g, '/').replace(/\/$/, '');
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };

  const getActiveGitWorkspace = (requestedPath) => {
    const activePath = getWorkspacePath();
    const reqNorm = requestedPath ? normalizePathForCompare(requestedPath) : null;
    const actNorm = activePath ? normalizePathForCompare(activePath) : null;

    if (requestedPath) {
      if (actNorm && reqNorm && reqNorm !== actNorm && !reqNorm.startsWith(actNorm + '/')) {
        console.warn(`[Git IPC] Requested path "${requestedPath}" differs from active workspace "${activePath}".`);
      }
      return path.resolve(requestedPath);
    }
    if (activePath) {
      return path.resolve(activePath);
    }
    throw new Error('Open a workspace before using Source Control.');
  };

  for (const [operation, handler] of Object.entries(gitOperations)) {
    ipcMain.handle(`git:${operation}`, async (_event, ...args) => {
      try {
        const [requestedPath, ...operationArgs] = args;
        return await handler(getActiveGitWorkspace(requestedPath), ...operationArgs);
      } catch (error) {
        return { success: false, error: error.message || 'Git operation failed.' };
      }
    });
  }
  gitIpcHandlersRegistered = true;
  console.log(`[Git] Registered ${Object.keys(gitOperations).length} Git IPC operations.`);
}

// ===========================
// MAIN IPC HANDLERS
// ===========================
function registerIpcHandlers() {
  console.log('Registering IPC handlers...');

  registerAndroidIpcHandlers({
    ipcMain,
    androidDevService,
    getAndroidCallerWindow,
    getAndroidSdkInfo,
    store,
    dialog,
    logcatWindows,
    sdkInstallWindows,
  });
  ipcMain.handle('android:attach-emulator', async (event, options) => {
    const win = getAndroidCallerWindow(event);
    const { avdName, bounds, visible = true } = options || {};
    const processId = androidDevService.getEmulatorPid(avdName);
    if (!processId) throw new Error('Start this AVD from CodeSync before embedding it.');
    if (!bounds || !['x', 'y', 'width', 'height'].every((key) => Number.isInteger(bounds[key])) ||
        bounds.width < 1 || bounds.height < 1) {
      throw new TypeError('Valid emulator panel bounds are required.');
    }
    if (!visible) return runAndroidWindowHost('hide', processId, avdName);
    const nativeHandle = win.getNativeWindowHandle();
    const parentHandle = nativeHandle.length >= 8
      ? nativeHandle.readBigUInt64LE(0).toString()
      : String(nativeHandle.readUInt32LE(0));
    const scaleFactor = screen.getDisplayMatching(win.getBounds()).scaleFactor;
    await runAndroidWindowHost('attach', processId, avdName, {
      ParentHandle: parentHandle,
      X: Math.round(bounds.x * scaleFactor),
      Y: Math.round(bounds.y * scaleFactor),
      Width: Math.max(1, Math.round(bounds.width * scaleFactor)),
      Height: Math.max(1, Math.round(bounds.height * scaleFactor)),
    });
    return { success: true };
  });
  ipcMain.handle('android:save-screenshot', async (event, serial, model) => {
    const win = getAndroidCallerWindow(event);
    if (typeof model !== 'string') throw new TypeError('Android device model must be a string.');
    const safeModel = model.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 80) || 'android-device';
    const result = await dialog.showSaveDialog(win, {
      defaultPath: `${safeModel}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`,
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false, path: null };
    const image = await androidDevService.captureScreenshot(serial);
    await fs.writeFile(result.filePath, image);
    return { saved: true, path: result.filePath };
  });

  ipcMain.handle('scrcpy:get-info', (event) => {
    getAndroidCallerWindow(event);
    return scrcpyService.getInfo();
  });
  ipcMain.handle('scrcpy:set-path', (event, scrcpyPath) => {
    getAndroidCallerWindow(event);
    const info = scrcpyService.setScrcpyPath(scrcpyPath);
    store.set('scrcpyPath', scrcpyPath || null);
    return info;
  });
  ipcMain.handle('scrcpy:pick-path', async (event) => {
    const win = getAndroidCallerWindow(event);
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: process.platform === 'win32' ? [{ name: 'scrcpy executable', extensions: ['exe'] }] : undefined,
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const info = scrcpyService.setScrcpyPath(result.filePaths[0]);
    store.set('scrcpyPath', result.filePaths[0]);
    return info;
  });
  ipcMain.handle('scrcpy:start', async (event, serial) => {
    getAndroidCallerWindow(event);
    const owner = scrcpyWindows.get(serial);
    if (owner && owner !== event.sender) {
      throw new Error('This Android phone is already mirrored in another CodeSync window.');
    }
    scrcpyWindows.set(serial, event.sender);
    try {
      return await scrcpyService.startMirror(serial);
    } catch (error) {
      scrcpyWindows.delete(serial);
      throw error;
    }
  });
  ipcMain.handle('scrcpy:stop', async (event, serial) => {
    getAndroidCallerWindow(event);
    const owner = scrcpyWindows.get(serial);
    if (owner && owner !== event.sender) throw new Error('This mirror session belongs to another CodeSync window.');
    const stopped = await scrcpyService.stopMirror(serial);
    scrcpyWindows.delete(serial);
    return stopped;
  });
  ipcMain.handle('scrcpy:restart', async (event, serial) => {
    getAndroidCallerWindow(event);
    const owner = scrcpyWindows.get(serial);
    if (owner && owner !== event.sender) throw new Error('This mirror session belongs to another CodeSync window.');
    await scrcpyService.stopMirror(serial);
    scrcpyWindows.set(serial, event.sender);
    try {
      return await scrcpyService.startMirror(serial);
    } catch (error) {
      scrcpyWindows.delete(serial);
      throw error;
    }
  });
  ipcMain.handle('scrcpy:attach-window', async (event, options) => {
    const win = getAndroidCallerWindow(event);
    const { serial, bounds, visible = true } = options || {};
    if (typeof serial !== 'string' || scrcpyWindows.get(serial) !== event.sender) {
      throw new Error('The scrcpy mirror session does not belong to this window.');
    }
    const mirror = scrcpyService.getMirror(serial);
    if (!mirror?.pid) throw new Error('Start scrcpy mirroring before attaching the phone screen.');
    if (!visible) return runAndroidWindowHost('hide', mirror.pid, '', {}, mirror.windowTitle);
    if (!bounds || !['x', 'y', 'width', 'height'].every((key) => Number.isInteger(bounds[key])) ||
        bounds.width < 1 || bounds.height < 1) {
      throw new TypeError('Valid phone screen bounds are required.');
    }
    const nativeHandle = win.getNativeWindowHandle();
    const parentHandle = nativeHandle.length >= 8
      ? nativeHandle.readBigUInt64LE(0).toString()
      : String(nativeHandle.readUInt32LE(0));
    const scaleFactor = screen.getDisplayMatching(win.getBounds()).scaleFactor;
    await runAndroidWindowHost('attach', mirror.pid, '', {
      ParentHandle: parentHandle,
      X: Math.round(bounds.x * scaleFactor),
      Y: Math.round(bounds.y * scaleFactor),
      Width: Math.max(1, Math.round(bounds.width * scaleFactor)),
      Height: Math.max(1, Math.round(bounds.height * scaleFactor)),
    }, mirror.windowTitle);
    scrcpyService.markAttached(serial);
    return { success: true };
  });

  ipcMain.handle('flutter:get-sdk-info', (event) => {
    getAndroidCallerWindow(event);
    return flutterDevService.getSdkInfo();
  });
  ipcMain.handle('flutter:set-sdk-path', (event, flutterPath) => {
    getAndroidCallerWindow(event);
    const info = flutterDevService.setFlutterPath(flutterPath);
    store.set('flutterSdkPath', flutterPath || null);
    return info;
  });
  ipcMain.handle('flutter:pick-sdk-root', async (event) => {
    const win = getAndroidCallerWindow(event);
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (result.canceled || result.filePaths.length === 0) return null;
    const info = flutterDevService.setFlutterPath(result.filePaths[0]);
    store.set('flutterSdkPath', result.filePaths[0]);
    return info;
  });
  ipcMain.handle('flutter:detect-project', (event, workspacePath, activeFilePath) => {
    getAndroidCallerWindow(event);
    return flutterDevService.detectProject(workspacePath, activeFilePath);
  });
  ipcMain.handle('flutter:get-run-status', (event) => {
    getAndroidCallerWindow(event);
    const status = flutterDevService.getRunStatus();
    if (!status || flutterRunWindows.get(status.id) !== event.sender) return null;
    return status;
  });
  ipcMain.handle('flutter:doctor', async (event, workspacePath) => {
    getAndroidCallerWindow(event);
    const id = `doctor-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    flutterRunWindows.set(id, event.sender);
    try {
      return await flutterDevService.runDoctor(id, workspacePath);
    } finally {
      flutterRunWindows.delete(id);
      pendingFlutterEvents.delete(id);
    }
  });
  ipcMain.handle('flutter:run', async (event, options) => {
    getAndroidCallerWindow(event);
    const currentRun = flutterDevService.getRunStatus();
    if (currentRun && flutterRunWindows.get(currentRun.id) !== event.sender) {
      throw new Error('A Flutter run is already active in another CodeSync window.');
    }
    const result = await flutterDevService.runProject(options || {});
    flutterRunWindows.set(result.id, event.sender);
    for (const pending of pendingFlutterEvents.get(result.id) || []) {
      event.sender.send('flutter:event', pending);
    }
    pendingFlutterEvents.delete(result.id);
    return result;
  });
  ipcMain.handle('flutter:hot-reload', (event, id) => {
    getAndroidCallerWindow(event);
    if (flutterRunWindows.get(id) !== event.sender) throw new Error('Flutter run session does not belong to this window.');
    return flutterDevService.hotReload();
  });
  ipcMain.handle('flutter:hot-restart', (event, id) => {
    getAndroidCallerWindow(event);
    if (flutterRunWindows.get(id) !== event.sender) throw new Error('Flutter run session does not belong to this window.');
    return flutterDevService.hotRestart();
  });
  ipcMain.handle('flutter:stop', async (event, id) => {
    getAndroidCallerWindow(event);
    if (flutterRunWindows.get(id) !== event.sender) throw new Error('Flutter run session does not belong to this window.');
    const stopped = await flutterDevService.stopRun();
    flutterRunWindows.delete(id);
    pendingFlutterEvents.delete(id);
    return stopped;
  });
  ipcMain.handle('flutter:rebuild', async (event, options) => {
    getAndroidCallerWindow(event);
    const currentRun = flutterDevService.getRunStatus();
    if (currentRun && flutterRunWindows.get(currentRun.id) !== event.sender) {
      throw new Error('A Flutter run is already active in another CodeSync window.');
    }
    const result = await flutterDevService.rebuild(options || {});
    flutterRunWindows.set(result.id, event.sender);
    for (const pending of pendingFlutterEvents.get(result.id) || []) {
      event.sender.send('flutter:event', pending);
    }
    pendingFlutterEvents.delete(result.id);
    return result;
  });
  ipcMain.on('flutter:subscribe', (event) => {
    getAndroidCallerWindow(event);
  });

  ipcMain.on('github-oauth:ready', (event) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    githubOAuthListenerCount += 1;
    while (pendingGitHubOAuthResults.length) {
      mainWindow.webContents.send('github-oauth-result', pendingGitHubOAuthResults.shift());
    }
  });
  ipcMain.on('github-oauth:not-ready', (event) => {
    if (mainWindow && event.sender === mainWindow.webContents) {
      githubOAuthListenerCount = Math.max(0, githubOAuthListenerCount - 1);
    }
  });

  ipcMain.handle('open-external', async (_event, targetUrl) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(targetUrl);
    } catch {
      throw new Error('Invalid external URL.');
    }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'github.com') {
      throw new Error('Only GitHub authorization URLs may be opened externally.');
    }
    await shell.openExternal(parsedUrl.toString());
    return { success: true };
  });

  ipcMain.handle('preview:serve-directory', async (event, directory) => {
    try {
      return await serveStaticDirectory(directory);
    } catch (error) {
      console.error('[Preview] Failed to serve directory:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('ports:listening', async () => {
    try {
      const ports = await getListeningPorts();
      return {
        success: true,
        ports: ports
          .filter((port) => port.port > 0 && port.port < 65536)
          .map((port) => ({
            ...port,
            url: `http://localhost:${port.port}`,
          }))
          .sort((a, b) => a.port - b.port || a.pid - b.pid),
      };
    } catch (error) {
      console.error('[Ports] Failed to list listening ports:', error);
      return { success: false, ports: [], error: error.message };
    }
  });

  ipcMain.handle('ports:kill', async (event, pid) => {
    const processId = Number(pid);
    if (!Number.isInteger(processId) || processId <= 0 || processId === process.pid) {
      return { success: false, error: 'Invalid process ID' };
    }

    try {
      process.kill(processId);
      return { success: true };
    } catch (error) {
      console.error(`[Ports] Failed to terminate process ${processId}:`, error);
      return { success: false, error: error.message };
    }
  });

  registerSnapshotHandlers();
  ipcMain.handle('api-traffic:scan-project', async (_event, workspacePath) => {
    try { return { success: true, result: await apiTrafficService.scanProject(workspacePath) }; }
    catch (error) { return { success: false, error: error.message || 'Unable to scan the project.' }; }
  });
  ipcMain.handle('api-traffic:load-scan', async (_event, workspacePath) => {
    try { return { success: true, result: await apiTrafficService.loadScan(workspacePath) }; }
    catch (error) { return { success: false, error: error.message || 'Unable to load the project scan.' }; }
  });
  ipcMain.handle('api-traffic:replay', async (_event, workspacePath, payload) => {
    try { return { success: true, result: await apiTrafficService.replay(workspacePath, payload) }; }
    catch (error) { return { success: false, error: error.message || 'Unable to replay the request.' }; }
  });
  ipcMain.handle('api-traffic:history', async (_event, workspacePath) => {
    try { return { success: true, result: await apiTrafficService.history(workspacePath) }; }
    catch (error) { return { success: false, error: error.message || 'Unable to load request history.' }; }
  });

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

    try {
      await Promise.all([flutterDevService.close(), scrcpyService.close(), androidDevService.close()]);
    } catch (err) {
      console.error('Failed to stop Android development processes before quit:', err);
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

  ipcMain.on('settings-sync:broadcast', (event, settings) => {
    if (
      settings === null ||
      typeof settings !== 'object' ||
      Array.isArray(settings)
    ) {
      console.warn('[Settings Sync] Ignoring an invalid settings payload.');
      return;
    }

    const entries = Object.entries(settings);
    if (
      entries.length > 500 ||
      entries.some(
        ([key, value]) =>
          key.length > 256 ||
          !(
            typeof value === 'boolean' ||
            typeof value === 'string' ||
            (typeof value === 'number' && Number.isFinite(value))
          ),
      ) ||
      JSON.stringify(settings).length > 64_000
    ) {
      console.warn('[Settings Sync] Ignoring an oversized or invalid settings payload.');
      return;
    }

    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (!senderWindow || senderWindow.isDestroyed()) return;

    BrowserWindow.getAllWindows().forEach((window) => {
      if (window !== senderWindow && !window.isDestroyed()) {
        window.webContents.send('settings-sync:update', settings);
      }
    });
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
  // FILE HISTORY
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
      const treeState = { nodes: 0, truncated: false };
      const tree = await buildTree(folderPath, treeState);
      addRecentFile(folderPath);
      return { success: true, tree, truncated: treeState.truncated };
    } catch (err) {
      console.error('fs-read-tree error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('fs-validate-path', async (_event, targetPath) => {
    if (typeof targetPath !== 'string' || !targetPath.trim()) return { success: false };
    try {
      const stat = await fs.stat(targetPath);
      return { success: stat.isDirectory() };
    } catch {
      return { success: false };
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
  // SESSION PERSISTENCE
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
      const fileName = String(targetPath || '').split(/[\\/]/).pop()?.toLowerCase();
      if (fileName === 'index.html') {
        event.sender.send('open-live-server', targetPath);
        return { success: true, internal: true };
      }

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
    return {
      success: false,
      version: app.getVersion(),
      error: 'No C2X update releases have been published yet.',
    };
  });

  // ===========================
  // EXIT APP
  // ===========================
  ipcMain.on('app-exit', () => {
    console.log('IPC: app-exit called');
    app.quit();
  });

  // ===========================
  // PRETTIER HANDLERS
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

function registerExtensionIpcHandlers() {
  if (extensionIpcHandlersRegistered) return;
  const handleExtensionRequest = async (event, name, operation) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      return { success: false, error: 'Extension requests are only available to the C2X renderer.' };
    }
    try {
      return { success: true, ...(await operation()) };
    } catch (error) {
      console.error(`[Extensions] ${name} failed:`, error);
      return {
        success: false,
        error: error.message || `${name} failed.`,
        ...(error.code ? { errorCode: error.code } : {}),
        ...(error.signingKey ? { signingKey: error.signingKey } : {}),
      };
    }
  };

  ipcMain.handle('extensions:search', (event, options) =>
    handleExtensionRequest(event, 'Search', async () => extensionService.search(options)));
  ipcMain.handle('extensions:details', (event, id) =>
    handleExtensionRequest(event, 'Details', async () => ({ extension: await extensionService.getDetails(id) })));
  ipcMain.handle('extensions:trust-signing-key', (event, id, fingerprint) =>
    handleExtensionRequest(event, 'Trust registry signing key', async () => ({
      trust: await extensionService.trustSigningKey(id, fingerprint),
    })));
  ipcMain.handle('extensions:revoke-signing-key', (event, id, fingerprint) =>
    handleExtensionRequest(event, 'Revoke registry signing key', async () => ({
      revocation: await extensionService.revokeSigningKey(id, fingerprint),
    })));
  ipcMain.handle('extensions:installed', (event) =>
    handleExtensionRequest(event, 'List installed extensions', async () => ({ extensions: extensionHost.listInstalled() })));
  ipcMain.handle('extensions:logs', (event, id) =>
    handleExtensionRequest(event, 'Read extension runtime logs', async () => ({
      logs: extensionHost.getRuntimeLogs(id),
    })));
  ipcMain.handle('extensions:installed-details', (event, id) =>
    handleExtensionRequest(event, 'Installed extension details', async () => ({ extension: await extensionService.readInstalledManifest(id) })));
  ipcMain.handle('extensions:open-folder', (event, id) =>
    handleExtensionRequest(event, 'Open extension folder', async () => {
      const directory = extensionHost.getExtensionFolder(id);
      const openError = await shell.openPath(directory);
      if (openError) throw new Error(`Could not open extension folder: ${openError}`);
      return { path: directory };
    }));
  ipcMain.handle('extensions:copy-id', (event, id) =>
    handleExtensionRequest(event, 'Copy extension ID', async () => {
      const extensionId = validateNativeExtensionId(id);
      if (!extensionService.getInstalledRecord(extensionId)) {
        throw new Error(`Extension ${extensionId} is not installed.`);
      }
      clipboard.writeText(extensionId);
      return { id: extensionId };
    }));
  ipcMain.handle('extensions:issue-report', (event, id) =>
    handleExtensionRequest(event, 'Prepare extension issue report', async () => {
      const extensionId = validateNativeExtensionId(id);
      const record = extensionService.getInstalledRecord(extensionId);
      if (!record) throw new Error(`Extension ${extensionId} is not installed.`);
      const runtime = extensionHost.listInstalled().find((item) => item.id === extensionId)?.runtimeStatus;
      const report = [
        'C2X Extension Issue Report',
        `Extension: ${extensionId}`,
        `Extension version: ${record.version || 'unknown'}`,
        `C2X version: ${app.getVersion()}`,
        `Runtime state: ${runtime?.state || 'unknown'}`,
        `Generated: ${new Date().toISOString()}`,
      ].join('\n');
      const supportURL = [record.support, record.repository]
        .find((candidate) => {
          if (typeof candidate !== 'string') return false;
          try {
            return new URL(candidate).protocol === 'https:';
          } catch {
            return false;
          }
        }) || null;
      return { report, supportURL };
    }));
  ipcMain.handle('extensions:submit-issue-report', (event, id, report) =>
    handleExtensionRequest(event, 'Copy extension issue report', async () => {
      const extensionId = validateNativeExtensionId(id);
      const record = extensionService.getInstalledRecord(extensionId);
      if (!record) throw new Error(`Extension ${extensionId} is not installed.`);
      if (typeof report !== 'string' || report.length > 5000 ||
          !report.includes(`Extension: ${extensionId}`)) {
        throw new TypeError('Issue report is invalid or too large.');
      }
      clipboard.writeText(report);
      const supportURL = [record.support, record.repository]
        .find((candidate) => {
          if (typeof candidate !== 'string') return false;
          try {
            return new URL(candidate).protocol === 'https:';
          } catch {
            return false;
          }
        });
      if (supportURL) await shell.openExternal(supportURL);
      return { copied: true, openedSupport: Boolean(supportURL) };
    }));
  ipcMain.handle('extensions:storage-info', (event, id) =>
    handleExtensionRequest(event, 'Read extension storage usage', async () => ({
      storage: await extensionHost.getStorageInfo(id),
    })));
  ipcMain.handle('extensions:configuration', (event, id) =>
    handleExtensionRequest(event, 'Read extension configuration', async () => ({
      configuration: await extensionHost.readExtensionSettings(id),
    })));
  ipcMain.handle('extensions:set-configuration', (event, id, settingId, value) =>
    handleExtensionRequest(event, 'Update extension configuration', async () => ({
      result: await extensionHost.updateExtensionSetting(id, settingId, value),
    })));
  ipcMain.handle('extensions:reset-configuration', (event, id, settingId) =>
    handleExtensionRequest(event, 'Reset extension configuration', async () => ({
      result: await extensionHost.resetExtensionSetting(id, settingId),
    })));
  ipcMain.handle('extensions:clear-data', (event, id) =>
    handleExtensionRequest(event, 'Clear extension data', async () => ({
      result: await extensionHost.clearExtensionData(id),
    })));
  ipcMain.handle('extensions:updates', (event) =>
    handleExtensionRequest(event, 'Check for updates', async () => ({ updates: await extensionService.getUpdates() })));
  ipcMain.handle('extensions:recommendations', (event, workspacePath) =>
    handleExtensionRequest(event, 'Load workspace recommendations', async () => ({
      extensions: await extensionService.getRecommendations(workspacePath),
    })));
  ipcMain.handle('extensions:download-vsix', (event, id, options) =>
    handleExtensionRequest(event, 'Download VSIX', async () => ({
      downloadedPackage: await extensionService.downloadVsix(id, options, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('extensions:progress', progress);
      }),
    })));
  ipcMain.handle('extensions:install', (event, id, options) =>
    handleExtensionRequest(event, 'Install', async () => {
      const previous = extensionService.getInstalledRecord(id);
      const wasActive = Boolean(previous?.native && extensionHost.isActive(id));
      const updating = Boolean(previous);
      if (wasActive) await extensionHost.deactivate(id);
      let extension;
      try {
        extension = await extensionService.install(id, {
          ...options,
          deferFinalize: updating,
        }, (progress) => {
          if (!event.sender.isDestroyed()) event.sender.send('extensions:progress', progress);
        });
        if (extension.native) await extensionHost.refreshDeclaredCommands(extension.id);
        if (extension.native && extension.enabled) {
          if (wasActive) await extensionHost.activate(extension.id);
          else if (updating) await extensionHost.activateWhenReady(extension.id);
          else {
            try {
              await extensionHost.activateWhenReady(extension.id);
            } catch (error) {
              extensionHost.logForId(extension.id, `Installed but not activated: ${error.message}`, 'error', error.stack);
            }
          }
        }
        if (updating) await extensionService.commitInstall(extension.id);
      } catch (error) {
        if (updating) {
          if (wasActive) await extensionHost.deactivate(id);
          try {
            await extensionService.rollbackInstall(id);
            if (previous.native) await extensionHost.refreshDeclaredCommands(id);
          } catch (rollbackError) {
            throw new Error(
              `Update failed (${error.message}) and the previous extension could not be restored (${rollbackError.message}).`,
            );
          }
          if (previous.native && previous.enabled) {
            try {
              if (wasActive) await extensionHost.activate(id);
              else await extensionHost.activateWhenReady(id);
            } catch (restoreError) {
              throw new Error(
                `Update failed and version ${previous.version} was restored, but the previous runtime could not recover: ${restoreError.message}.`,
              );
            }
          }
        }
        throw error;
      }
      return {
        extension: {
          ...extension,
          runtimeStatus: extensionHost.listInstalled().find((item) => item.id === extension.id)?.runtimeStatus,
        },
      };
    }));
  ipcMain.handle('extensions:cancel-install', (event, id) =>
    handleExtensionRequest(event, 'Cancel install', async () => ({
      cancelled: extensionService.cancelInstall(id),
    })));
  ipcMain.handle('extensions:uninstall', (event, id) =>
    handleExtensionRequest(event, 'Uninstall', async () => extensionHost.uninstall(id)));
  ipcMain.handle('extensions:set-enabled', (event, id, enabled) =>
    handleExtensionRequest(event, 'Change enabled state', async () => ({
      extension: await extensionHost.setEnabled(id, enabled),
    })));
  ipcMain.handle('extensions:reload', (event, id) =>
    handleExtensionRequest(event, 'Reload extension', async () => ({
      runtime: await extensionHost.reloadExtension(id),
    })));
  ipcMain.handle('extensions:load-development', async (event) => {
    if (!extensionHost.isDevelopmentMode()) {
      return { success: false, error: 'Loading unpacked extensions is available only in an unpackaged development build.' };
    }
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      return { success: false, error: 'Development extensions can only be loaded by the C2X renderer.' };
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Load Unpacked C2X Extension',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return { success: true, canceled: true };
    try {
      const extension = await extensionHost.loadDevelopmentExtension(result.filePaths[0]);
      return { success: true, extension };
    } catch (error) {
      console.error('[Extensions] Loading unpacked extension failed:', error);
      return { success: false, error: error.message || 'Could not load unpacked extension.' };
    }
  });
  ipcMain.handle('extensions:grant-permissions', (event, id, permissions) =>
    handleExtensionRequest(event, 'Grant extension permissions', async () => ({
      grant: await extensionHost.grantPermissions(id, permissions),
    })));
  ipcMain.handle('extensions:set-registry', (event, registryUrl) =>
    handleExtensionRequest(event, 'Set registry', async () => {
      const validatedUrl = normalizeRegistryUrl(registryUrl);
      extensionStore.set('registryUrl', validatedUrl);
      return { registryUrl: validatedUrl };
    }));

  extensionIpcHandlersRegistered = true;
  console.log('Extensions IPC handlers registered');
}

function ensureIpcHandlersRegistered() {
  if (ipcHandlersRegistered) return;
  extensionHost.registerIpcHandlers();
  registerExtensionIpcHandlers();
  registerIpcHandlers();
  registerTerminalHandlers();
  ipcHandlersRegistered = true;
  console.log('API Traffic IPC handlers registered');
}

// ===========================
// DEEP LINK HANDLER
// ===========================
function handleDeepLink(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'codesync:') return;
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
    } else if (action === 'github') {
      const status = parsed.searchParams.get('status');
      if (status !== 'connected' && status !== 'error') return;
      const reason = parsed.searchParams.get('reason');
      const result = {
        status,
        reason: reason && /^[a-z0-9_]{1,64}$/i.test(reason) ? reason : null,
      };
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
      if (mainWindow && githubOAuthListenerCount > 0) {
        mainWindow.webContents.send('github-oauth-result', result);
      } else {
        pendingGitHubOAuthResults.push(result);
        if (pendingGitHubOAuthResults.length > 10) pendingGitHubOAuthResults.shift();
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
  if (!mainWindow && app.isReady()) createWindow();
  handleDeepLink(url);
});

app.on('will-quit', () => {
  void extensionCliBridge.stop().catch((error) => {
    console.error('[Extensions] Failed to stop local CLI bridge:', error);
  });
  console.log('Cleaning up global shortcuts...');
  globalShortcut.unregisterAll();
});

app.whenReady().then(async () => {
  console.log('App ready');
  registerGitIpcHandlers();
  createWindow();
  try {
    await extensionHost.initialize();
    await extensionCliBridge.start();
  } catch (error) {
    console.error('[Extensions] Native extension host initialization failed:', error);
  }

  const deepLinkUrl = process.argv.find((arg) => arg.startsWith('codesync://'));
  if (deepLinkUrl) {
    setTimeout(() => handleDeepLink(deepLinkUrl), 1500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      if (extensionHost.started) {
        void extensionHost.restoreEnabledExtensions().catch((error) => {
          console.error('[Extensions] Could not restore native extensions:', error);
        });
      }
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