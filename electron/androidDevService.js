const { EventEmitter } = require('events');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]+$/;
const AVD_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

function parseAvds(output) {
  return String(output)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .map((line) => line.startsWith('Name:') ? line.slice(5).trim() : line)
    .filter((line) => line && !/^-+$/.test(line) && AVD_NAME_PATTERN.test(line));
}

function parseDeviceProfiles(output) {
  const profiles = [];
  let current = null;
  for (const line of String(output).split(/\r?\n/)) {
    const idMatch = line.match(/^\s*id:\s*\d+\s+or\s+"([^"]+)"/);
    if (idMatch) {
      if (current?.name) profiles.push(current);
      current = { id: idMatch[1], name: '' };
      continue;
    }
    const nameMatch = line.match(/^\s*Name:\s*(.+)$/);
    if (nameMatch && current) current.name = nameMatch[1].trim();
  }
  if (current?.name) profiles.push(current);
  return profiles;
}

function parseSystemImages(output, sdkRoot, fileSystem = fs) {
  const packageIds = new Set(
    String(output).match(/system-images;android-(?:34|35|36(?:\.\d+)?);(?:google_apis|google_apis_playstore);x86_64/g) || [],
  );
  return [...packageIds].map((packageId) => {
    const [, apiVersion, variant] = packageId.match(
      /^system-images;android-(34|35|36(?:\.\d+)?);(google_apis|google_apis_playstore);x86_64$/,
    );
    const apiLevel = Number(apiVersion.split('.')[0]);
    return {
      apiLevel,
      androidVersion: apiLevel === 34 ? 'Android 14' : apiLevel === 35 ? 'Android 15' : 'Android 16',
      variant,
      packageId,
      installed: fileSystem.existsSync(path.join(
        sdkRoot,
        'system-images',
        `android-${apiVersion}`,
        variant,
        'x86_64',
      )),
    };
  }).sort((left, right) => left.apiLevel - right.apiLevel || left.variant.localeCompare(right.variant) ||
    left.packageId.localeCompare(right.packageId));
}

const SYSTEM_IMAGE_VARIANTS = ['google_apis', 'google_apis_playstore'];
const SYSTEM_IMAGE_APIS = [34, 35, 36];

function isSupportedSystemImagePackage(packageId) {
  return typeof packageId === 'string' &&
    /^system-images;android-(?:34|35|36(?:\.1)?);(?:google_apis|google_apis_playstore);x86_64$/.test(packageId);
}

function parseDevices(output) {
  return String(output)
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('List of devices'))
    .flatMap((line) => {
      const match = line.match(/^(\S+)\s+(\S+)(?:\s+(.*))?$/);
      if (!match || !DEVICE_ID_PATTERN.test(match[1])) return [];
      const [, serial, state, details = ''] = match;
      const properties = Object.fromEntries(
        [...details.matchAll(/([A-Za-z0-9_]+):(\S+)/g)].map(([, key, value]) => [
          key,
          key === 'model' ? value.replace(/_/g, ' ') : value,
        ]),
      );
      return [{
        serial,
        state,
        kind: serial.startsWith('emulator-') ? 'emulator' : 'physical',
        model: properties.model || properties.device || serial,
        product: properties.product || null,
        transportId: properties.transport_id || null,
        androidVersion: null,
        apiLevel: null,
        resolution: null,
        bootCompleted: false,
      }];
    });
}

function getDefaultSdkRoots(env = process.env, home = os.homedir(), platform = process.platform) {
  const roots = [
    env.ANDROID_SDK_ROOT,
    env.ANDROID_HOME,
    platform === 'win32' && env.LOCALAPPDATA
      ? path.join(env.LOCALAPPDATA, 'Android', 'Sdk')
      : null,
    platform === 'win32' ? 'C:\\Android\\Sdk' : null,
    path.join(home, 'Android', 'Sdk'),
    '/opt/android-sdk',
    '/usr/lib/android-sdk',
  ];
  return [...new Set(roots.filter(Boolean).map((root) => path.resolve(root)))];
}

class AndroidDevService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.paths = { ...(options.paths || {}) };
    this.env = options.env || process.env;
    this.platform = options.platform || process.platform;
    this.fs = options.fs || fs;
    this.spawn = options.spawn || spawn;
    this.execFile = options.execFile || execFileAsync;
    this.children = new Map();
    this.logcatProcesses = new Map();
    this.logcatStartTokens = new Map();
    this.deviceDetails = new Map();
    this.sdkInstallProcesses = new Map();
    this.avdCache = null;
    this.bootTimeoutMs = options.bootTimeoutMs ?? 180000;
  }

  setPaths(paths) {
    const allowed = ['androidSdkPath', 'adbPath', 'emulatorPath', 'flutterSdkPath', 'javaPath'];
    const next = { ...this.paths };
    for (const key of allowed) {
      const value = paths?.[key];
      if (value !== undefined && value !== null && typeof value !== 'string') {
        throw new TypeError(`${key} must be a path string.`);
      }
      if (value === null || value === '') delete next[key];
      else if (value !== undefined) next[key] = path.resolve(value);
    }
    this.paths = next;
    return this.getSdkInfo();
  }

  _findSdkRoot() {
    const candidates = [
      this.paths.androidSdkPath,
      ...getDefaultSdkRoots(this.env, os.homedir(), this.platform),
    ];
    return candidates.find((candidate) => {
      try {
        return this.fs.statSync(candidate).isDirectory();
      } catch {
        return false;
      }
    }) || null;
  }

  _resolveTool(name) {
    const configured = name === 'adb' ? this.paths.adbPath
      : name === 'emulator' ? this.paths.emulatorPath : null;
    const extension = this.platform === 'win32'
      ? (name === 'sdkmanager' || name === 'avdmanager' ? '.bat' : '.exe')
      : '';
    const binary = `${name}${extension}`;
    if (configured && this.fs.existsSync(configured)) return configured;
    const sdkRoot = this._findSdkRoot();
    const candidates = name === 'adb'
      ? [sdkRoot && path.join(sdkRoot, 'platform-tools', binary)]
      : name === 'emulator'
        ? [sdkRoot && path.join(sdkRoot, 'emulator', binary)]
        : name === 'sdkmanager' || name === 'avdmanager'
          ? [
              sdkRoot && path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin', binary),
              ...(sdkRoot ? this._findCmdlineToolCandidates(sdkRoot, binary) : []),
              sdkRoot && path.join(sdkRoot, 'tools', 'bin', binary),
            ]
          : [];
    const candidate = candidates.find((item) => item && this.fs.existsSync(item));
    if (candidate) return candidate;
    return null;
  }

  _findCmdlineToolCandidates(sdkRoot, binary) {
    try {
      return this.fs.readdirSync(path.join(sdkRoot, 'cmdline-tools'), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name !== 'latest')
        .map((entry) => path.join(sdkRoot, 'cmdline-tools', entry.name, 'bin', binary))
        .reverse();
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  getSdkInfo() {
    const sdkRoot = this._findSdkRoot();
    const adbPath = this._resolveTool('adb');
    const emulatorPath = this._resolveTool('emulator');
    const sdkManagerPath = this._resolveTool('sdkmanager');
    const avdManagerPath = this._resolveTool('avdmanager');
    const javaRoot = this.paths.javaPath || this.env.JAVA_HOME || null;
    const javaExecutable = javaRoot
      ? path.join(javaRoot, 'bin', this.platform === 'win32' ? 'java.exe' : 'java')
      : null;
    const javaPath = javaExecutable && this.fs.existsSync(javaExecutable) ? javaRoot : null;
    return {
      sdkRoot,
      adbPath,
      emulatorPath,
      sdkManagerPath,
      avdManagerPath,
      javaPath,
      adbAvailable: Boolean(adbPath),
      emulatorAvailable: Boolean(emulatorPath),
      sdkManagerAvailable: Boolean(sdkManagerPath),
      avdManagerAvailable: Boolean(avdManagerPath),
      sdkAvailable: Boolean(sdkRoot && adbPath),
      licenseFilesPresent: Boolean(sdkRoot && this.fs.existsSync(path.join(sdkRoot, 'licenses', 'android-sdk-license'))),
    };
  }

  _getSdkEnvironment(base = this.env) {
    const env = { ...base };
    const sdkRoot = this._findSdkRoot();
    if (sdkRoot) {
      for (const key of Object.keys(env)) {
        if (['ANDROID_HOME', 'ANDROID_SDK_ROOT'].includes(key.toUpperCase())) delete env[key];
      }
      env.ANDROID_HOME = sdkRoot;
      env.ANDROID_SDK_ROOT = sdkRoot;
    }
    return env;
  }

  async _run(executable, args, options = {}) {
    try {
      const windowsBatch = this.platform === 'win32' && /\.(bat|cmd)$/i.test(executable);
      const command = windowsBatch ? (this.env.ComSpec || path.win32.join(this.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe')) : executable;
      const commandArgs = windowsBatch ? ['/d', '/c', 'call', executable, ...args] : args;
      const result = await this.execFile(command, commandArgs, {
        timeout: options.timeout ?? 15000,
        maxBuffer: options.maxBuffer ?? 4 * 1024 * 1024,
        windowsHide: true,
        env: this._getSdkEnvironment(options.env || this.env),
      });
      return String(result.stdout || '');
    } catch (error) {
      const output = [error.stderr, error.stdout].filter(Boolean).map(String).join('\n').trim();
      const detail = output || String(error.message || 'Command failed.').trim();
      const timeout = error.code === 'ETIMEDOUT' || error.killed;
      throw new Error(timeout ? `Command timed out: ${detail}` : detail);
    }
  }

  async listAvds(forceRefresh = false) {
    if (!forceRefresh && this.avdCache && Date.now() - this.avdCache.fetchedAt < 30000) {
      return [...this.avdCache.names];
    }
    const emulatorPath = this._resolveTool('emulator');
    if (!emulatorPath) throw new Error('Android Emulator was not found. Configure the Android SDK path.');
    const names = parseAvds(await this._run(emulatorPath, ['-list-avds']));
    this.avdCache = { names, fetchedAt: Date.now() };
    return [...names];
  }

  async listDeviceProfiles() {
    const avdManagerPath = this._resolveTool('avdmanager');
    if (!avdManagerPath) throw new Error('avdmanager was not found. Install Android SDK Command-line Tools in SDK settings.');
    return parseDeviceProfiles(await this._run(avdManagerPath, ['list', 'device'], { timeout: 30000 }));
  }

  async listSystemImages() {
    const sdkRoot = this._findSdkRoot();
    if (!sdkRoot) throw new Error('Android SDK was not found. Configure the SDK path before managing system images.');
    const sdkManagerPath = this._resolveTool('sdkmanager');
    if (!sdkManagerPath) throw new Error(`sdkmanager was not found under the configured Android SDK at "${sdkRoot}". Install Android SDK Command-line Tools and retry.`);
    try {
      const output = await this._run(sdkManagerPath, ['--list'], {
        timeout: 90000,
        maxBuffer: 16 * 1024 * 1024,
      });
      const images = parseSystemImages(output, sdkRoot, this.fs);
      if (!images.length) {
        throw new Error('sdkmanager --list completed, but its output contained no Android 14, 15, or 16 x86_64 Google APIs or Google Play system images.');
      }
      return images;
    } catch (error) {
      throw new Error(`Unable to load Android system images using "${sdkManagerPath}": ${error.message}`);
    }
  }

  installSystemImage(packageId) {
    if (!isSupportedSystemImagePackage(packageId)) {
      return Promise.reject(new TypeError('Select a supported Android 14, 15, or 16 x86_64 system image to install.'));
    }
    if (this.sdkInstallProcesses.has(packageId)) {
      return Promise.reject(new Error('This Android system image is already being installed.'));
    }
    const sdkRoot = this._findSdkRoot();
    if (!sdkRoot) return Promise.reject(new Error('Android SDK was not found. Configure the SDK path before installing system images.'));
    const sdkManagerPath = this._resolveTool('sdkmanager');
    if (!sdkManagerPath) {
      return Promise.reject(new Error('sdkmanager was not found. Install Android SDK Command-line Tools in SDK settings.'));
    }
    const windowsBatch = this.platform === 'win32' && /\.(bat|cmd)$/i.test(sdkManagerPath);
    const command = windowsBatch
      ? (this.env.ComSpec || path.win32.join(this.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe'))
      : sdkManagerPath;
    const args = windowsBatch
      ? ['/d', '/c', 'call', sdkManagerPath, `--sdk_root=${sdkRoot}`, '--install', packageId]
      : [`--sdk_root=${sdkRoot}`, '--install', packageId];
    let child;
    try {
      child = this.spawn(command, args, {
        cwd: path.dirname(sdkManagerPath),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: this._getSdkEnvironment(),
      });
    } catch (error) {
      return Promise.reject(new Error(`Unable to start Android SDK system image installation: ${error.message}`));
    }
    this.sdkInstallProcesses.set(packageId, child);
    this.emit('sdkInstall', { packageId, type: 'status', status: 'running' });
    return new Promise((resolve, reject) => {
      const onOutput = (stream) => (data) => {
        const chunk = data.toString();
        this.emit('sdkInstall', { packageId, type: 'output', stream, chunk });
        if (/accept.{0,50}(license|terms)|license.{0,50}\(y\/n\)|\(y\/n\).{0,50}license/i.test(chunk)) {
          this.emit('sdkInstall', { packageId, type: 'license-required' });
        }
      };
      child.stdout.on('data', onOutput('stdout'));
      child.stderr.on('data', onOutput('stderr'));
      child.once('error', (error) => {
        if (this.sdkInstallProcesses.get(packageId) === child) this.sdkInstallProcesses.delete(packageId);
        const message = `Android SDK system image installation failed to start: ${error.message}`;
        this.emit('sdkInstall', { packageId, type: 'status', status: 'failed', error: message });
        reject(new Error(message));
      });
      child.once('exit', (code) => {
        if (this.sdkInstallProcesses.get(packageId) === child) this.sdkInstallProcesses.delete(packageId);
        if (code === 0) {
          const apiVersion = packageId.match(/android-(\d+(?:\.\d+)?)/)?.[1];
          const variant = packageId.split(';')[2];
          const installedPath = path.join(sdkRoot, 'system-images', `android-${apiVersion}`, variant, 'x86_64');
          if (!this.fs.existsSync(installedPath)) {
            const message = `sdkmanager exited successfully, but the expected system image directory was not found: "${installedPath}".`;
            this.emit('sdkInstall', { packageId, type: 'status', status: 'failed', error: message });
            reject(new Error(message));
            return;
          }
          this.emit('sdkInstall', { packageId, type: 'status', status: 'complete' });
          resolve({ packageId, installed: true });
        } else {
          const message = `sdkmanager exited with code ${code}. Check the SDK installation output and accepted Android SDK licenses.`;
          this.emit('sdkInstall', { packageId, type: 'status', status: 'failed', error: message });
          reject(new Error(message));
        }
      });
    });
  }

  respondToSdkInstall(packageId, accepted) {
    if (typeof accepted !== 'boolean') throw new TypeError('Choose whether to accept the Android SDK license prompt.');
    const child = this.sdkInstallProcesses.get(packageId);
    if (!child || !child.stdin?.writable) throw new Error('There is no active SDK installation waiting for input.');
    child.stdin.write(accepted ? 'y\n' : 'n\n');
    return true;
  }

  async createAvd({ name, profileId, packageId, customResolution, customDensity } = {}) {
    if (typeof name !== 'string' || !AVD_NAME_PATTERN.test(name) || name.length > 40) {
      throw new TypeError('Enter an AVD name using only letters, numbers, dots, underscores, or hyphens (up to 40 characters).');
    }
    if (!isSupportedSystemImagePackage(packageId)) {
      throw new TypeError('Select a supported Android 14, 15, or 16 x86_64 system image.');
    }
    if (profileId !== null && profileId !== undefined && !/^[A-Za-z0-9._-]+$/.test(profileId)) {
      throw new TypeError('Select a valid Android hardware profile.');
    }
    if (profileId) {
      const profiles = await this.listDeviceProfiles();
      if (!profiles.some((profile) => profile.id === profileId)) {
        throw new Error(`Android device profile "${profileId}" was not found in the SDK.`);
      }
    }
    const images = await this.listSystemImages();
    const imageVersion = packageId.match(/android-(\d+(?:\.\d+)?)/)?.[1];
    const imageVariant = packageId.split(';')[2];
    if (!images.some((image) => image.packageId === packageId && image.installed) &&
      !this.fs.existsSync(path.join(this._findSdkRoot(), 'system-images', `android-${imageVersion}`, imageVariant, 'x86_64'))) {
      throw new Error(`The system image "${packageId}" is not installed. Download and install it from the creation wizard first.`);
    }
    if (customResolution || customDensity) {
      const resolutionMatch = (customResolution || '').match(/^(\d{3,5})x(\d{3,5})$/);
      const densityValue = Number(customDensity);
      if (!resolutionMatch ||
        resolutionMatch.slice(1).some((dimension) => Number(dimension) < 320 || Number(dimension) > 10000) ||
        !/^\d{2,4}$/.test(String(customDensity || '')) || densityValue < 80 || densityValue > 1000) {
        throw new TypeError('Enter a custom resolution between 320 and 10000 pixels per side, and a density between 80 and 1000 dpi.');
      }
    }
    const existing = await this.listAvds(true);
    if (existing.includes(name)) throw new Error(`An Android Virtual Device named "${name}" already exists.`);
    const avdManagerPath = this._resolveTool('avdmanager');
    if (!avdManagerPath) throw new Error('avdmanager was not found. Install Android SDK Command-line Tools in SDK settings.');
    const args = ['create', 'avd', '--name', name, '--package', packageId];
    if (profileId) args.push('--device', profileId);
    await this._run(avdManagerPath, args, { timeout: 60000 });
    if (customResolution) await this._setCustomAvdResolution(name, customResolution, String(customDensity));
    this.avdCache = null;
    return { name, packageId, profileId: profileId || null };
  }

  _getAvdDirectory(name) {
    const androidUserHome = this.env.ANDROID_USER_HOME || path.join(os.homedir(), '.android');
    const avdRoot = this.env.ANDROID_AVD_HOME || path.join(androidUserHome, 'avd');
    return path.join(avdRoot, `${name}.avd`);
  }

  async _setCustomAvdResolution(name, resolution, density) {
    const configPath = path.join(this._getAvdDirectory(name), 'config.ini');
    const [width, height] = resolution.split('x');
    let contents;
    try {
      contents = await this.fs.promises.readFile(configPath, 'utf8');
    } catch (error) {
      throw new Error(`AVD was created, but its custom screen settings could not be applied: ${error.message}`);
    }
    const settings = new Map([
      ['hw.lcd.width', width],
      ['hw.lcd.height', height],
      ['hw.lcd.density', density],
    ]);
    const lines = contents.split(/\r?\n/).filter((line) => {
      const key = line.split('=')[0]?.trim();
      return !settings.has(key);
    });
    lines.push(...[...settings].map(([key, value]) => `${key}=${value}`));
    await this.fs.promises.writeFile(configPath, `${lines.join('\n').replace(/\n+$/, '')}\n`, 'utf8');
  }

  async deleteAvd(name) {
    if (typeof name !== 'string' || !AVD_NAME_PATTERN.test(name)) throw new TypeError('Select a valid Android Virtual Device to delete.');
    const devices = await this.listDevices();
    if (devices.some((device) => device.kind === 'emulator' && device.emulatorName === name)) {
      throw new Error(`Stop "${name}" before deleting it.`);
    }
    if (!(await this.listAvds(true)).includes(name)) throw new Error(`Android Virtual Device "${name}" was not found.`);
    const avdManagerPath = this._resolveTool('avdmanager');
    if (!avdManagerPath) throw new Error('avdmanager was not found. Install Android SDK Command-line Tools in SDK settings.');
    await this._run(avdManagerPath, ['delete', 'avd', '--name', name], { timeout: 60000 });
    this.avdCache = null;
    return true;
  }

  async renameAvd(name, newName) {
    if (typeof name !== 'string' || !AVD_NAME_PATTERN.test(name) ||
      typeof newName !== 'string' || !AVD_NAME_PATTERN.test(newName) || newName.length > 40) {
      throw new TypeError('Enter a valid new AVD name.');
    }
    if (name === newName) return { name: newName };
    const devices = await this.listDevices();
    if (devices.some((device) => device.kind === 'emulator' && device.emulatorName === name)) {
      throw new Error(`Stop "${name}" before renaming it.`);
    }
    const avds = await this.listAvds(true);
    if (!avds.includes(name)) throw new Error(`Android Virtual Device "${name}" was not found.`);
    if (avds.includes(newName)) throw new Error(`An Android Virtual Device named "${newName}" already exists.`);
    const avdManagerPath = this._resolveTool('avdmanager');
    if (!avdManagerPath) throw new Error('avdmanager was not found. Install Android SDK Command-line Tools in SDK settings.');
    await this._run(avdManagerPath, ['move', 'avd', '--name', name, '--rename', newName], { timeout: 60000 });
    this.avdCache = null;
    return { name: newName };
  }

  async listDevices() {
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    const devices = parseDevices(await this._run(adbPath, ['devices', '-l']));
    const connectedSerials = new Set(devices.filter((device) => device.state === 'device').map((device) => device.serial));
    for (const serial of this.deviceDetails.keys()) {
      if (!connectedSerials.has(serial)) this.deviceDetails.delete(serial);
    }
    return Promise.all(devices.map(async (device) => {
      if (device.state !== 'device') return device;
      const cached = this.deviceDetails.get(device.serial);
      if (cached && Date.now() - cached.fetchedAt < 30000 && cached.bootCompleted) {
        const { fetchedAt, ...details } = cached;
        return { ...device, ...details };
      }
      try {
        const [output, display] = await Promise.all([
          this._run(adbPath, ['-s', device.serial, 'shell', 'getprop'], { timeout: 5000 }),
          this._run(adbPath, ['-s', device.serial, 'shell', 'wm', 'size'], { timeout: 5000 }),
        ]);
        const properties = Object.fromEntries(
          [...output.matchAll(/^\[([^\]]+)\]: \[([^\]]*)\]$/gm)].map(([, key, value]) => [key, value]),
        );
        const resolutions = [...display.matchAll(/(?:Physical|Override) size:\s*(\d+x\d+)/g)].map(([, size]) => size);
        const details = {
          ...device,
          emulatorName: device.kind === 'emulator'
            ? (await this._run(adbPath, ['-s', device.serial, 'emu', 'avd', 'name'], { timeout: 5000 }))
              .split(/\r?\n/).map((line) => line.trim())
              .find((line) => line && line !== 'OK') || null
            : null,
          model: properties['ro.product.model'] || device.model,
          androidVersion: properties['ro.build.version.release'] || null,
          apiLevel: properties['ro.build.version.sdk'] || null,
          resolution: resolutions.at(-1) || null,
          bootCompleted: properties['sys.boot_completed'] === '1',
        };
        this.deviceDetails.set(device.serial, { ...details, fetchedAt: Date.now() });
        return details;
      } catch {
        return device;
      }
    }));
  }

  async startEmulator(avdName) {
    if (typeof avdName !== 'string' || !AVD_NAME_PATTERN.test(avdName)) {
      throw new TypeError('Choose a valid Android Virtual Device.');
    }
    const knownAvds = await this.listAvds();
    if (!knownAvds.includes(avdName)) throw new Error(`Android Virtual Device "${avdName}" was not found.`);
    const emulatorPath = this._resolveTool('emulator');
    if (!emulatorPath) throw new Error('Android Emulator was not found. Configure the Android SDK path.');
    const existing = this.children.get(avdName);
    if (existing && existing.exitCode === null) {
      await this._waitForEmulatorBoot(avdName);
      return { avdName, pid: existing.pid };
    }
    const connected = await this._findRunningAvd(avdName);
    if (connected?.bootCompleted) return { avdName, pid: null, serial: connected.serial };
    const emulatorArgs = ['-avd', avdName];
    if (this.platform === 'win32') emulatorArgs.push('-no-snapshot-load');
    const child = this.spawn(emulatorPath, emulatorArgs, {
      detached: this.platform !== 'win32',
      stdio: 'ignore',
      windowsHide: false,
      env: this._getSdkEnvironment(),
    });
    child.once('error', (error) => {
      child.startupError = error;
      this.emit('processError', { avdName, error: error.message });
    });
    child.once('exit', (code) => {
      if (this.children.get(avdName) === child) this.children.delete(avdName);
      this.emit('emulatorExit', { avdName, code });
    });
    child.unref();
    this.children.set(avdName, child);
    this.emit('emulatorStarted', { avdName, pid: child.pid });
    try {
      const serial = await this._waitForEmulatorBoot(avdName, child);
      return { avdName, pid: child.pid, serial };
    } catch (error) {
      if (this.children.get(avdName) === child && child.exitCode !== null) this.children.delete(avdName);
      throw error;
    }
  }

  async _findRunningAvd(avdName) {
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    const devices = parseDevices(await this._run(adbPath, ['devices', '-l']));
    for (const device of devices) {
      if (device.kind !== 'emulator' || device.state !== 'device') continue;
      try {
        const name = (await this._run(adbPath, ['-s', device.serial, 'emu', 'avd', 'name'], { timeout: 5000 }))
          .split(/\r?\n/).map((line) => line.trim()).find((line) => line && line !== 'OK');
        if (name !== avdName) continue;
        const bootCompleted = (await this._run(adbPath, ['-s', device.serial, 'shell', 'getprop', 'sys.boot_completed'], { timeout: 5000 })).trim() === '1';
        return { serial: device.serial, bootCompleted };
      } catch {
        continue;
      }
    }
    return null;
  }

  async _waitForEmulatorBoot(avdName, child) {
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    const deadline = Date.now() + this.bootTimeoutMs;
    let lastError = null;
    while (Date.now() < deadline) {
      if (child?.startupError) {
        throw new Error(`Unable to launch the Android Emulator for "${avdName}": ${child.startupError.message}`);
      }
      if (child && child.exitCode !== null) {
        throw new Error(`The Android Emulator process exited with code ${child.exitCode} before "${avdName}" finished booting.`);
      }
      try {
        const emulator = await this._findRunningAvd(avdName);
        if (emulator?.bootCompleted) {
          this.deviceDetails.delete(emulator.serial);
          return emulator.serial;
        }
      } catch (error) {
        lastError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    const suffix = lastError ? ` Last ADB error: ${lastError.message}` : '';
    throw new Error(`Timed out waiting for "${avdName}" to connect to ADB and finish booting.${suffix}`);
  }

  async stopEmulator(serial) {
    if (typeof serial !== 'string' || !/^emulator-\d+$/.test(serial)) {
      throw new TypeError('Select a running Android emulator to stop.');
    }
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    await this._run(adbPath, ['-s', serial, 'emu', 'kill']);
    return true;
  }

  async restartEmulator(serial, avdName) {
    await this.stopEmulator(serial);
    const adbPath = this._resolveTool('adb');
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      const devices = parseDevices(await this._run(adbPath, ['devices', '-l']));
      if (!devices.some((device) => device.serial === serial)) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    const stillRunning = parseDevices(await this._run(adbPath, ['devices', '-l']))
      .some((device) => device.serial === serial);
    if (stillRunning) throw new Error('The emulator did not stop in time. Stop it manually before restarting.');
    return this.startEmulator(avdName);
  }

  async startLogcat(serial, packageName = '') {
    if (typeof serial !== 'string' || !DEVICE_ID_PATTERN.test(serial)) {
      throw new TypeError('Select a connected Android device to view Logcat.');
    }
    const startToken = (this.logcatStartTokens.get(serial) || 0) + 1;
    this.logcatStartTokens.set(serial, startToken);
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    let args = ['-s', serial, 'logcat', '-v', 'time'];
    const packageFilter = String(packageName || '').trim();
    if (packageFilter) {
      if (!/^[A-Za-z0-9._]+$/.test(packageFilter)) throw new TypeError('Enter a valid Android package name.');
      const pidOutput = await this._run(adbPath, ['-s', serial, 'shell', 'pidof', packageFilter], { timeout: 5000 });
      if (this.logcatStartTokens.get(serial) !== startToken) return { serial, started: false };
      const pids = pidOutput.trim().split(/\s+/).filter((pid) => /^\d+$/.test(pid));
      if (!pids.length) throw new Error(`Package "${packageFilter}" is not running on this Android device.`);
      args = ['-s', serial, 'logcat', `--pid=${pids.join(',')}`, '-v', 'time'];
    }
    if (this.logcatStartTokens.get(serial) !== startToken) return { serial, started: false };
    const previous = this.logcatProcesses.get(serial);
    if (previous) {
      previous.kill();
      this.logcatProcesses.delete(serial);
    }
    const child = this.spawn(adbPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: this.env,
    });
    child.stdout.on('data', (data) => this.emit('logcatData', { serial, data: data.toString() }));
    child.stderr.on('data', (data) => this.emit('logcatError', { serial, error: data.toString().trim() }));
    child.once('error', (error) => {
      if (this.logcatProcesses.get(serial) === child) this.logcatProcesses.delete(serial);
      this.emit('logcatError', { serial, error: error.message });
    });
    child.once('exit', (code) => {
      if (this.logcatProcesses.get(serial) === child) this.logcatProcesses.delete(serial);
      if (code && code !== 0) this.emit('logcatError', { serial, error: `ADB Logcat exited with code ${code}.` });
    });
    this.logcatProcesses.set(serial, child);
    return { serial, started: true };
  }

  async sendKeyEvent(serial, key) {
    if (typeof serial !== 'string' || !DEVICE_ID_PATTERN.test(serial)) {
      throw new TypeError('Select a connected Android device before sending a phone control.');
    }
    const keyCodes = { back: '4', home: '3', recent: '187' };
    if (!Object.hasOwn(keyCodes, key)) throw new TypeError('Unsupported Android navigation control.');
    const devices = await this.listDevices();
    const device = devices.find((candidate) => candidate.serial === serial);
    if (!device) throw new Error('The Android device disconnected. Reconnect it and refresh the device list.');
    if (device.state === 'unauthorized') throw new Error('USB debugging is unauthorized. Accept the authorization prompt on your phone.');
    if (device.state !== 'device') throw new Error(`The Android device is not ready (ADB state: ${device.state}).`);
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    await this._run(adbPath, ['-s', serial, 'shell', 'input', 'keyevent', keyCodes[key]]);
    return true;
  }

  async rotateDevice(serial) {
    if (typeof serial !== 'string' || !DEVICE_ID_PATTERN.test(serial)) {
      throw new TypeError('Select a connected Android device before rotating its screen.');
    }
    const devices = await this.listDevices();
    const device = devices.find((candidate) => candidate.serial === serial);
    if (!device) throw new Error('The Android device disconnected. Reconnect it and refresh the device list.');
    if (device.state === 'unauthorized') throw new Error('USB debugging is unauthorized. Accept the authorization prompt on your phone.');
    if (device.state !== 'device') throw new Error(`The Android device is not ready (ADB state: ${device.state}).`);
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    const currentRotation = Number.parseInt(
      await this._run(adbPath, ['-s', serial, 'shell', 'settings', 'get', 'system', 'user_rotation']),
      10,
    );
    const nextRotation = Number.isInteger(currentRotation) && currentRotation >= 0 && currentRotation <= 3
      ? (currentRotation + 1) % 4
      : 1;
    try {
      await this._run(adbPath, ['-s', serial, 'shell', 'cmd', 'window', 'user-rotation', 'lock', String(nextRotation)]);
    } catch (error) {
      throw new Error(`This Android device does not support remote screen rotation: ${error.message}`);
    }
    return nextRotation;
  }

  async captureScreenshot(serial) {
    if (typeof serial !== 'string' || !DEVICE_ID_PATTERN.test(serial)) {
      throw new TypeError('Select a connected Android device before taking a screenshot.');
    }
    const devices = await this.listDevices();
    const device = devices.find((candidate) => candidate.serial === serial);
    if (!device) throw new Error('The Android device disconnected. Reconnect it and refresh the device list.');
    if (device.state === 'unauthorized') throw new Error('USB debugging is unauthorized. Accept the authorization prompt on your phone.');
    if (device.state !== 'device') throw new Error(`The Android device is not ready (ADB state: ${device.state}).`);
    const adbPath = this._resolveTool('adb');
    if (!adbPath) throw new Error('ADB was not found. Configure the Android SDK path.');
    try {
      const { stdout } = await this.execFile(adbPath, ['-s', serial, 'exec-out', 'screencap', '-p'], {
        timeout: 10000,
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true,
        env: this.env,
        encoding: 'buffer',
      });
      const image = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
      if (image.length < 8 || image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
        throw new Error('ADB returned an invalid PNG image.');
      }
      return image;
    } catch (error) {
      throw new Error(`Unable to capture an Android screenshot: ${String(error.stderr || error.message || error).trim()}`);
    }
  }

  stopLogcat(serial) {
    this.logcatStartTokens.set(serial, (this.logcatStartTokens.get(serial) || 0) + 1);
    const child = this.logcatProcesses.get(serial);
    if (!child) return false;
    child.kill();
    this.logcatProcesses.delete(serial);
    return true;
  }

  getEmulatorPid(avdName) {
    const child = this.children.get(avdName);
    return child && child.exitCode === null ? child.pid : null;
  }

  async close() {
    for (const serial of this.logcatProcesses.keys()) this.stopLogcat(serial);
    await Promise.all([...this.children.entries()].map(async ([avdName, child]) => {
      if (child.exitCode !== null || !child.pid) return;
      if (this.platform === 'win32') {
        let gracefulStopError = null;
        try {
          const running = await this._findRunningAvd(avdName);
          if (running) {
            const adbPath = this._resolveTool('adb');
            await this._run(adbPath, ['-s', running.serial, 'emu', 'kill'], { timeout: 5000 });
            const deadline = Date.now() + 10000;
            while (child.exitCode === null && Date.now() < deadline) {
              await new Promise((resolve) => setTimeout(resolve, 200));
            }
            if (child.exitCode !== null) return;
          }
        } catch (error) {
          gracefulStopError = error;
        }
        await this.execFile('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
          windowsHide: true,
          timeout: 10000,
        }).catch((error) => {
          if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error;
        });
        if (gracefulStopError) {
          console.warn(`[Android Emulator] Graceful shutdown failed for "${avdName}"; the emulator process tree was stopped: ${gracefulStopError.message}`);
        }
      } else {
        try {
          process.kill(-child.pid, 'SIGTERM');
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      }
    }));
    this.children.clear();
  }
}

module.exports = {
  AndroidDevService,
  AVD_NAME_PATTERN,
  DEVICE_ID_PATTERN,
  getDefaultSdkRoots,
  parseAvds,
  parseDeviceProfiles,
  parseDevices,
  parseSystemImages,
};
