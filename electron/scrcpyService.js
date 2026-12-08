const { EventEmitter } = require('events');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]+$/;

function resolveScrcpyExecutable(configuredPath, env = process.env, platform = process.platform, fileSystem = fs) {
  const pathApi = platform === 'win32' ? path.win32 : path;
  const executableName = platform === 'win32' ? 'scrcpy.exe' : 'scrcpy';
  const candidates = [];
  if (configuredPath) {
    const configured = pathApi.resolve(configuredPath.trim().replace(/^"(.*)"$/, '$1'));
    if (pathApi.basename(configured).toLowerCase() === executableName) candidates.push(configured);
    candidates.push(pathApi.join(configured, executableName));
  }

  candidates.push(
    ...String(env.PATH || '')
      .split(pathApi.delimiter)
      .map((entry) => pathApi.join(entry.trim().replace(/^"(.*)"$/, '$1'), executableName)),
  );
  if (platform === 'win32') {
    candidates.push(
      env.ProgramFiles && pathApi.join(env.ProgramFiles, 'scrcpy', executableName),
      env['ProgramFiles(x86)'] && pathApi.join(env['ProgramFiles(x86)'], 'scrcpy', executableName),
      env.LOCALAPPDATA && pathApi.join(env.LOCALAPPDATA, 'Programs', 'scrcpy', executableName),
      env.USERPROFILE && pathApi.join(env.USERPROFILE, 'scoop', 'apps', 'scrcpy', 'current', executableName),
    );
  } else {
    candidates.push(
      pathApi.join(os.homedir(), '.local', 'bin', executableName),
      '/usr/local/bin/scrcpy',
      '/usr/bin/scrcpy',
    );
  }

  const executable = candidates.find((candidate) => {
    if (!candidate) return false;
    try {
      return fileSystem.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
  return executable || null;
}

class ScrcpyService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.env = options.env || process.env;
    this.platform = options.platform || process.platform;
    this.fs = options.fs || fs;
    this.spawn = options.spawn || spawn;
    this.execFile = options.execFile || execFileAsync;
    this.androidDevService = options.androidDevService;
    this.configuredPath = options.scrcpyPath || null;
    this.processes = new Map();
  }

  setScrcpyPath(scrcpyPath) {
    if (scrcpyPath !== null && typeof scrcpyPath !== 'string') {
      throw new TypeError('scrcpy path must be a file path string.');
    }
    const normalizedPath = scrcpyPath?.trim().replace(/^"(.*)"$/, '$1');
    this.configuredPath = normalizedPath
      ? (this.platform === 'win32' ? path.win32.resolve(normalizedPath) : path.resolve(normalizedPath))
      : null;
    return this.getInfo();
  }

  getInfo() {
    const executable = resolveScrcpyExecutable(this.configuredPath, this.env, this.platform, this.fs);
    return {
      available: Boolean(executable),
      executable,
      windowEmbeddingAvailable: this.platform === 'win32',
    };
  }

  async _verifyExecutable(executable) {
    try {
      const result = await this.execFile(executable, ['--version'], {
        timeout: 10000,
        windowsHide: true,
        env: this.env,
      });
      return String(result.stdout || result.stderr || '').trim();
    } catch (error) {
      const detail = String(error.stderr || error.message || 'The scrcpy version check failed.').trim();
      throw new Error(`Unable to run scrcpy at "${executable}": ${detail}`);
    }
  }

  async startMirror(serial) {
    if (this.platform !== 'win32') {
      throw new Error('In-IDE scrcpy window embedding is currently supported on Windows only.');
    }
    if (typeof serial !== 'string' || !DEVICE_ID_PATTERN.test(serial)) {
      throw new TypeError('Select a valid connected Android device before starting screen mirroring.');
    }
    const sdkInfo = this.androidDevService?.getSdkInfo();
    if (!sdkInfo?.adbAvailable) {
      throw new Error('ADB was not found. Configure the Android SDK and connect your Android phone.');
    }

    let devices;
    try {
      devices = await this.androidDevService.listDevices();
    } catch (error) {
      throw new Error(`Unable to check Android device authorization: ${error.message}`);
    }
    const device = devices.find((candidate) => candidate.serial === serial);
    if (!device) {
      throw new Error('The selected Android device disconnected. Reconnect it and refresh the device list.');
    }
    if (device.kind !== 'physical') {
      throw new Error('Physical Device Mirroring requires a USB-connected Android phone.');
    }
    if (device.state === 'unauthorized') {
      throw new Error('USB debugging is unauthorized. Unlock your phone and accept the RSA authorization prompt.');
    }
    if (device.state === 'offline') {
      throw new Error('The Android phone is offline in ADB. Reconnect USB, then refresh the device list.');
    }
    if (device.state !== 'device') {
      throw new Error(`The Android phone is not ready (ADB state: ${device.state}).`);
    }

    const info = this.getInfo();
    if (!info.executable) {
      throw new Error('scrcpy was not found. Install it from the official Genymobile/scrcpy GitHub repository, then configure the scrcpy executable path in CodeSync SDK settings.');
    }
    const existing = this.processes.get(serial);
    if (existing?.child.exitCode === null) {
      return { serial, pid: existing.child.pid, windowTitle: existing.windowTitle, status: existing.status };
    }

    await this._verifyExecutable(info.executable);
    const windowTitle = `CodeSync scrcpy ${serial}`;
    const args = ['--serial', serial, '--window-title', windowTitle, '--no-audio'];
    const child = this.spawn(info.executable, args, {
      cwd: path.dirname(info.executable),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: this.env,
    });
    const record = { child, serial, windowTitle, status: 'starting' };
    this.processes.set(serial, record);
    this.emit('event', { type: 'status', serial, pid: child.pid, status: 'starting' });
    child.stdout.on('data', (data) => this.emit('event', {
      type: 'output', serial, stream: 'stdout', chunk: data.toString(),
    }));
    child.stderr.on('data', (data) => this.emit('event', {
      type: 'output', serial, stream: 'stderr', chunk: data.toString(),
    }));
    child.once('error', (error) => {
      if (this.processes.get(serial) === record) this.processes.delete(serial);
      this.emit('event', { type: 'error', serial, error: `Unable to start scrcpy: ${error.message}` });
      this.emit('event', { type: 'status', serial, status: 'failed' });
    });
    child.once('exit', (code, signal) => {
      if (this.processes.get(serial) !== record) return;
      this.processes.delete(serial);
      this.emit('event', { type: 'status', serial, status: code === 0 ? 'stopped' : 'failed' });
      if (code !== 0 && code !== null) {
        this.emit('event', {
          type: 'error',
          serial,
          error: `scrcpy exited with code ${code}${signal ? ` (${signal})` : ''}. Check USB debugging, device authorization, and scrcpy output.`,
        });
      }
    });
    child.unref?.();
    return { serial, pid: child.pid, windowTitle, status: record.status };
  }

  markAttached(serial) {
    const record = this.processes.get(serial);
    if (!record || record.child.exitCode !== null) {
      throw new Error('scrcpy exited before its live screen could be attached.');
    }
    record.status = 'running';
    this.emit('event', { type: 'status', serial, pid: record.child.pid, status: 'running' });
    return true;
  }

  getMirror(serial) {
    const record = this.processes.get(serial);
    if (!record || record.child.exitCode !== null) return null;
    return { serial, pid: record.child.pid, windowTitle: record.windowTitle, status: record.status };
  }

  async stopMirror(serial) {
    const record = this.processes.get(serial);
    if (!record) return false;
    const { child } = record;
    if (child.exitCode !== null) {
      this.processes.delete(serial);
      return false;
    }
    if (this.platform === 'win32' && child.pid) {
      try {
        await this.execFile('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
          windowsHide: true,
          timeout: 10000,
        });
      } catch (error) {
        if (error.code !== 'ESRCH' && child.exitCode === null) throw error;
      }
    } else {
      child.kill('SIGTERM');
    }
    if (this.processes.get(serial) === record) this.processes.delete(serial);
    this.emit('event', { type: 'status', serial, status: 'stopped' });
    return true;
  }

  async close() {
    const results = await Promise.allSettled([...this.processes.keys()].map((serial) => this.stopMirror(serial)));
    const failures = results.filter((result) => result.status === 'rejected');
    if (failures.length) {
      throw new Error(`Unable to stop ${failures.length} scrcpy mirror process(es): ${failures.map((result) => result.reason.message).join('; ')}`);
    }
  }
}

module.exports = {
  DEVICE_ID_PATTERN,
  ScrcpyService,
  resolveScrcpyExecutable,
};
