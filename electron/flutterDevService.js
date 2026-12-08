const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');

const DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]+$/;
const execFileAsync = promisify(require('child_process').execFile);

function isFlutterProject(root, fileSystem = fs) {
  try {
    return fileSystem.statSync(path.join(root, 'pubspec.yaml')).isFile()
      && fileSystem.statSync(path.join(root, 'lib', 'main.dart')).isFile();
  } catch {
    return false;
  }
}

function detectFlutterProject(workspacePath, activeFilePath, fileSystem = fs) {
  if (!workspacePath) return null;
  const workspaceRoot = path.resolve(workspacePath);
  const resolvedFilePath = activeFilePath ? path.resolve(activeFilePath) : null;
  const fileRelativeToWorkspace = resolvedFilePath
    ? path.relative(workspaceRoot, resolvedFilePath)
    : '';
  const fileIsInWorkspace = resolvedFilePath
    && fileRelativeToWorkspace !== '..'
    && !fileRelativeToWorkspace.startsWith(`..${path.sep}`)
    && !path.isAbsolute(fileRelativeToWorkspace);
  let startPath = fileIsInWorkspace ? resolvedFilePath : workspaceRoot;
  try {
    if (fileSystem.statSync(startPath).isFile()) startPath = path.dirname(startPath);
  } catch {
    startPath = workspaceRoot;
  }

  let candidate = startPath;
  while (candidate === workspaceRoot || candidate.startsWith(`${workspaceRoot}${path.sep}`)) {
    if (isFlutterProject(candidate, fileSystem)) {
      return {
        root: candidate,
        mainPath: path.join(candidate, 'lib', 'main.dart'),
        hasAndroid: fileSystem.existsSync(path.join(candidate, 'android')),
        hasLockfile: fileSystem.existsSync(path.join(candidate, 'pubspec.lock')),
      };
    }
    if (candidate === workspaceRoot) break;
    candidate = path.dirname(candidate);
  }

  if (isFlutterProject(workspaceRoot, fileSystem)) {
    return {
      root: workspaceRoot,
      mainPath: path.join(workspaceRoot, 'lib', 'main.dart'),
      hasAndroid: fileSystem.existsSync(path.join(workspaceRoot, 'android')),
      hasLockfile: fileSystem.existsSync(path.join(workspaceRoot, 'pubspec.lock')),
    };
  }
  return null;
}

function resolveFlutterExecutable(configuredPath, env = process.env, platform = process.platform) {
  const pathApi = platform === 'win32' ? path.win32 : path;
  const executableName = platform === 'win32' ? 'flutter.bat' : 'flutter';
  const candidates = [];
  if (configuredPath) {
    const configured = pathApi.resolve(configuredPath.trim().replace(/^"(.*)"$/, '$1'));
    if (pathApi.basename(configured).toLowerCase() === executableName) candidates.push(configured);
    candidates.push(pathApi.join(configured, 'bin', executableName));
  }
  if (env.FLUTTER_ROOT) {
    const flutterRoot = env.FLUTTER_ROOT.trim().replace(/^"(.*)"$/, '$1');
    candidates.push(pathApi.join(flutterRoot, 'bin', executableName));
  }
  candidates.push(
    ...String(env.PATH || '')
      .split(pathApi.delimiter)
      .map((entry) => pathApi.join(entry.trim().replace(/^"(.*)"$/, '$1'), executableName)),
    pathApi.join(os.homedir(), 'development', 'flutter', 'bin', executableName),
    pathApi.join(os.homedir(), 'flutter', 'bin', executableName),
  );

  const executable = candidates.find((candidate) => {
    try {
      return fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
  if (!executable) return null;
  return {
    root: pathApi.dirname(pathApi.dirname(executable)),
    executable,
  };
}

function resolveFlutterRoot(configuredPath, env = process.env, platform = process.platform) {
  return resolveFlutterExecutable(configuredPath, env, platform)?.root || null;
}

class FlutterDevService {
  constructor(options = {}) {
    this.env = options.env || process.env;
    this.platform = options.platform || process.platform;
    this.spawn = options.spawn || spawn;
    this.execFile = options.execFile || execFileAsync;
    this.configuredPath = options.flutterPath || null;
    this.androidDevService = options.androidDevService || null;
    this.currentRun = null;
    this.closed = false;
    this.listeners = new Set();
  }

  setFlutterPath(flutterPath) {
    if (flutterPath !== null && typeof flutterPath !== 'string') {
      throw new TypeError('Flutter SDK path must be a string.');
    }
    const normalizedPath = flutterPath?.trim().replace(/^"(.*)"$/, '$1');
    this.configuredPath = normalizedPath ? path.resolve(normalizedPath) : null;
    return this.getSdkInfo();
  }

  _resolveFlutter() {
    return resolveFlutterExecutable(this.configuredPath, this.env, this.platform);
  }

  _resolveExecutable() {
    return this._resolveFlutter()?.executable || null;
  }

  getSdkInfo() {
    const flutter = this._resolveFlutter();
    return {
      available: Boolean(flutter),
      flutterRoot: flutter?.root || null,
      flutterPath: flutter?.executable || null,
    };
  }

  async runDoctor(id, workspacePath) {
    if (this.closed) throw new Error('Flutter service is shutting down.');
    const cwd = workspacePath && fs.existsSync(workspacePath) && fs.statSync(workspacePath).isDirectory()
      ? path.resolve(workspacePath)
      : os.homedir();
    this._emit({ type: 'status', id, command: 'doctor', status: 'running' });
    try {
      await this._exec(['doctor', '-v'], cwd, id, 'doctor');
      return { id };
    } catch (error) {
      this._emit({ type: 'error', id, command: 'doctor', error: error.message });
      this._emit({ type: 'status', id, command: 'doctor', status: 'failed' });
      throw error;
    }
  }

  detectProject(workspacePath, activeFilePath) {
    return detectFlutterProject(workspacePath, activeFilePath);
  }

  getRunStatus() {
    const run = this.currentRun;
    if (!run) return null;
    return {
      id: run.id,
      status: run.status,
      deviceId: run.deviceId,
      projectRoot: run.project.root,
    };
  }

  onEvent(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(event) {
    for (const listener of this.listeners) listener(event);
  }

  _createProcess(args, cwd) {
    const executable = this._resolveExecutable();
    if (!executable) throw new Error('Flutter SDK was not found. Configure the Flutter SDK path in Android Emulator settings.');
    if (this.platform === 'win32') {
      if (executable.includes('%')) {
        throw new Error('Flutter SDK paths containing percent signs are not supported by the Windows command processor.');
      }
      if (!Array.isArray(args) || args.some((argument) => typeof argument !== 'string' || !/^[A-Za-z0-9._:/=-]+$/.test(argument))) {
        throw new TypeError('Flutter command arguments contain characters that are unsafe for the Windows command processor.');
      }
      const commandProcessor = this.env.ComSpec || path.win32.join(this.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
      return this.spawn(commandProcessor, ['/d', '/c', 'call', executable, ...args], {
        cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: this._getProcessEnvironment(),
      });
    }
    return this.spawn(executable, args, {
      cwd,
      detached: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: this._getProcessEnvironment(),
    });
  }

  _getProcessEnvironment() {
    const env = { ...this.env };
    if (this.platform === 'win32') {
      const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path');
      const inheritedPath = pathKey ? env[pathKey] : '';
      for (const key of Object.keys(env)) {
        if (key.toLowerCase() === 'path') delete env[key];
      }

      const windowsRoot = env.SystemRoot || env.windir || 'C:\\Windows';
      const systemRoot = path.win32.join(windowsRoot, 'System32');
      const flutter = this._resolveFlutter();
      const candidatePaths = [
        ...String(inheritedPath || '').split(path.win32.delimiter),
        systemRoot,
        windowsRoot,
        path.win32.join(systemRoot, 'Wbem'),
        path.win32.join(systemRoot, 'WindowsPowerShell', 'v1.0'),
        flutter && path.win32.join(flutter.root, 'bin', 'mingit', 'cmd'),
        env.ProgramFiles && path.win32.join(env.ProgramFiles, 'Git', 'cmd'),
        env['ProgramFiles(x86)'] && path.win32.join(env['ProgramFiles(x86)'], 'Git', 'cmd'),
        env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, 'Programs', 'Git', 'cmd'),
      ];
      const seenPaths = new Set();
      env.PATH = candidatePaths
        .filter((entry) => typeof entry === 'string' && entry.trim())
        .map((entry) => entry.trim().replace(/^"(.*)"$/, '$1'))
        .filter((entry) => {
          const normalized = path.win32.normalize(entry).toLowerCase();
          if (seenPaths.has(normalized)) return false;
          seenPaths.add(normalized);
          return true;
        })
        .join(path.win32.delimiter);
    }

    if (this.androidDevService) {
      const android = this.androidDevService.getSdkInfo();
      if (android.sdkRoot) {
        env.ANDROID_HOME = android.sdkRoot;
        env.ANDROID_SDK_ROOT = android.sdkRoot;
        if (android.adbPath) {
          const delimiter = this.platform === 'win32' ? path.win32.delimiter : path.delimiter;
          env.PATH = [path.dirname(android.adbPath), env.PATH].filter(Boolean).join(delimiter);
        }
      }
      if (this.androidDevService.paths?.javaPath) env.JAVA_HOME = this.androidDevService.paths.javaPath;
    }
    return env;
  }

  async _exec(args, cwd, id, commandName, run = null) {
    const child = this._createProcess(args, cwd);
    if (run) run.child = child;
    return new Promise((resolve, reject) => {
      child.stdout.on('data', (data) => this._emit({
        type: 'output', id, command: commandName, stream: 'stdout', chunk: data.toString(),
      }));
      child.stderr.on('data', (data) => this._emit({
        type: 'output', id, command: commandName, stream: 'stderr', chunk: data.toString(),
      }));
      child.once('error', reject);
      child.once('close', (code) => {
        if (run?.child === child) run.child = null;
        if (code === 0) {
          this._emit({ type: 'status', id, command: commandName, status: 'complete' });
          resolve();
        } else {
          this._emit({ type: 'status', id, command: commandName, status: 'failed' });
          reject(new Error(`${commandName} failed with exit code ${code}.`));
        }
      });
    });
  }

  async runProject({ workspacePath, activeFilePath, deviceId, debug = true }) {
    if (this.closed) throw new Error('Flutter service is shutting down.');
    if (typeof deviceId !== 'string' || !DEVICE_ID_PATTERN.test(deviceId)) {
      throw new TypeError('Select a connected Android device before running the Flutter project.');
    }
    const project = this.detectProject(workspacePath, activeFilePath);
    if (!project) {
      throw new Error('No Flutter project was found. Open a folder containing pubspec.yaml and lib/main.dart.');
    }
    if (!this.getSdkInfo().available) {
      throw new Error('Flutter SDK was not found. Configure the Flutter SDK path in Android Emulator settings.');
    }
    if (this.androidDevService) {
      const android = this.androidDevService.getSdkInfo();
      if (!android.sdkAvailable) {
        throw new Error('Android SDK or ADB was not found. Configure the Android SDK path in Android Emulator settings.');
      }
      const device = (await this.androidDevService.listDevices()).find((item) => item.serial === deviceId);
      if (!device) throw new Error('The selected Android device is no longer connected. Refresh the device list.');
      if (device.state === 'unauthorized') {
        throw new Error('The Android device is unauthorized. Unlock the phone and accept the USB debugging authorization prompt.');
      }
      if (device.state === 'offline') throw new Error('The Android device is offline. Reconnect it and refresh the device list.');
      if (device.state !== 'device') throw new Error(`The Android device is not ready (ADB state: ${device.state}).`);
      if (!device.bootCompleted) throw new Error('The Android device is still booting. Wait for startup to finish and try again.');
    }
    if (this.currentRun) await this.stopRun();

    const run = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      child: null,
      project,
      deviceId,
      launched: false,
      status: 'preparing',
    };
    this.currentRun = run;
    void this._startRun(run, debug).catch((error) => {
      if (this.currentRun !== run) return;
      run.status = 'failed';
      this._emit({ type: 'error', id: run.id, command: 'run', error: error.message });
      this._emit({ type: 'status', id: run.id, command: 'run', status: 'failed' });
      this.currentRun = null;
    });
    return { id: run.id, projectRoot: project.root };
  }

  async _startRun(run, debug) {
    this._emit({ type: 'status', id: run.id, command: 'flutter:version', status: 'running' });
    await this._exec(['--version'], run.project.root, run.id, 'flutter:version', run);
    if (this.currentRun !== run) return;

    const pubspecPath = path.join(run.project.root, 'pubspec.yaml');
    const lockPath = path.join(run.project.root, 'pubspec.lock');
    let needsPubGet = !fs.existsSync(lockPath);
    if (!needsPubGet) {
      needsPubGet = fs.statSync(pubspecPath).mtimeMs > fs.statSync(lockPath).mtimeMs;
    }
    if (needsPubGet) {
      this._emit({ type: 'status', id: run.id, command: 'pub:get', status: 'running' });
      await this._exec(['pub', 'get'], run.project.root, run.id, 'pub:get', run);
    }
    if (this.currentRun !== run) return;

    const args = ['run', '--machine', '-d', run.deviceId, debug ? '--debug' : '--release'];
    const child = this._createProcess(args, run.project.root);
    run.child = child;
    run.status = 'starting';
    this._emit({ type: 'status', id: run.id, command: 'run', status: 'starting' });
    let stdoutBuffer = '';
    const processOutput = (stream, data) => {
      if (stream !== 'stdout') {
        this._emit({ type: 'output', id: run.id, command: 'run', stream, chunk: data.toString() });
        return;
      }
      stdoutBuffer += data.toString();
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() || '';
      for (const line of lines) {
        try {
          const message = JSON.parse(line);
          if (message.event === 'app.started' && message.params?.appId) {
            run.launched = true;
            run.status = 'running';
            this._emit({
              type: 'status',
              id: run.id,
              command: 'run',
              status: 'running',
              appId: message.params.appId,
              deviceId: run.deviceId,
            });
          }
          if (message.event === 'app.log' && message.params?.log) {
            this._emit({ type: 'output', id: run.id, command: 'run', stream: 'stdout', chunk: `${message.params.log}\n` });
          } else if (message.event === 'daemon.log' && message.params?.log) {
            this._emit({ type: 'output', id: run.id, command: 'run', stream: 'stderr', chunk: `${message.params.log}\n` });
          } else if (message.event === 'app.progress' && message.params?.message) {
            this._emit({ type: 'output', id: run.id, command: 'run', stream: 'stdout', chunk: `${message.params.message}\n` });
          } else if (message.event === 'app.stop' && message.params?.error) {
            this._emit({ type: 'error', id: run.id, command: 'run', error: message.params.error });
          } else if (message.event && message.event !== 'app.started') {
            const detail = message.params?.message || message.params?.log || message.params?.error
              || JSON.stringify(message.params || {});
            this._emit({
              type: 'output',
              id: run.id,
              command: 'run',
              stream: 'stdout',
              chunk: `[${message.event}] ${detail}\n`,
            });
          }
        } catch {
          if (line.trim()) this._emit({ type: 'output', id: run.id, command: 'run', stream: 'stdout', chunk: `${line}\n` });
        }
      }
    };
    child.stdout.on('data', (data) => processOutput('stdout', data));
    child.stderr.on('data', (data) => processOutput('stderr', data));
    child.once('error', (error) => {
      if (this.currentRun !== run) return;
      this._emit({ type: 'error', id: run.id, command: 'run', error: error.message });
    });
    child.once('close', (code) => {
      if (this.currentRun !== run) return;
      if (code === 0 && run.launched) {
        this._emit({ type: 'status', id: run.id, command: 'run', status: 'stopped' });
      } else {
        const error = code === 0
          ? 'Flutter exited without confirming that the application launched.'
          : `Flutter run failed with exit code ${code}.`;
        this._emit({ type: 'error', id: run.id, command: 'run', error });
        this._emit({ type: 'status', id: run.id, command: 'run', status: 'failed' });
      }
      this.currentRun = null;
    });
  }

  hotReload() {
    return this._sendRunCommand('r', 'hotReload');
  }

  hotRestart() {
    return this._sendRunCommand('R', 'hotRestart');
  }

  _sendRunCommand(command, label) {
    const run = this.currentRun;
    if (!run?.child || !run.launched || !run.child.stdin?.writable) {
      throw new Error(`Flutter ${label === 'hotReload' ? 'hot reload' : 'hot restart'} requires a running application.`);
    }
    run.child.stdin.write(`${command}\n`);
    return true;
  }

  async rebuild(options) {
    return this.runProject({ ...options, debug: true });
  }

  async stopRun() {
    const run = this.currentRun;
    if (!run) return false;
    this.currentRun = null;
    run.status = 'stopping';
    const child = run.child;
    if (child && child.exitCode === null) {
      if (this.platform === 'win32' && child.pid) {
        await this.execFile('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
          windowsHide: true,
          timeout: 10000,
        }).catch((error) => {
          if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error;
        });
      } else if (child.pid && this.platform !== 'win32') {
        try {
          process.kill(-child.pid, 'SIGTERM');
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      } else {
        child.kill('SIGTERM');
      }
    }
    this._emit({ type: 'status', id: run.id, command: 'run', status: 'stopped' });
    return true;
  }

  async close() {
    this.closed = true;
    if (this.currentRun) await this.stopRun();
  }
}

module.exports = {
  DEVICE_ID_PATTERN,
  FlutterDevService,
  detectFlutterProject,
  isFlutterProject,
  resolveFlutterExecutable,
  resolveFlutterRoot,
};
