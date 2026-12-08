#!/usr/bin/env node
import archiver from 'archiver';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import yauzl from 'yauzl';

const require = createRequire(import.meta.url);
const { validateNativeExtensionManifest, MANIFEST_FILE } = require('@c2x/sdk');
const MAX_PUBLISH_PACKAGE_BYTES = 100 * 1024 * 1024;
const MAX_PACKAGE_ENTRIES = 10000;
const PACKAGE_EXCLUDES = new Set([
  '.git',
  '.c2x',
  'dist',
  'node_modules',
  'test',
  'tests',
  '.env',
  '.env.local',
  '.env.production',
  '.npmrc',
  'id_rsa',
  'id_ed25519',
]);

function parseOptions(args) {
  const positional = [];
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const item = args[index];
    if (!item.startsWith('--')) {
      positional.push(item);
      continue;
    }
    const [name, inlineValue] = item.slice(2).split('=', 2);
    if (inlineValue !== undefined) options[name] = inlineValue;
    else if (args[index + 1] && !args[index + 1].startsWith('--')) options[name] = args[++index];
    else options[name] = true;
  }
  return { positional, options };
}

function slug(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(normalized)) {
    throw new TypeError('Extension name must contain 1-64 lowercase letters, digits, underscores, or hyphens.');
  }
  return normalized;
}

async function findExtensionRoot(directory) {
  const absolute = path.resolve(directory);
  for (const candidate of [path.join(absolute, 'extension'), absolute]) {
    try {
      const stat = await fs.stat(path.join(candidate, MANIFEST_FILE));
      if (stat.isFile()) return { projectDirectory: absolute, extensionDirectory: candidate };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  throw new Error(`Could not find ${MANIFEST_FILE} in ${absolute} or its extension subdirectory.`);
}

async function readManifest(extensionDirectory) {
  const manifestPath = path.join(extensionDirectory, MANIFEST_FILE);
  let value;
  try {
    value = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error(`${MANIFEST_FILE} is not valid JSON: ${error.message}`);
    throw error;
  }
  const manifest = validateNativeExtensionManifest(value);
  const entryPoint = path.resolve(extensionDirectory, manifest.main);
  const relative = path.relative(extensionDirectory, entryPoint);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Manifest entry point escapes the extension directory.');
  }
  const entryStat = await fs.stat(entryPoint);
  if (!entryStat.isFile()) throw new Error(`Extension entry point is not a file: ${manifest.main}`);
  return manifest;
}

function makeProjectFiles(extensionId, displayName, publisher) {
  const commandId = `${extensionId}.hello`;
  const manifest = {
    id: extensionId,
    name: displayName,
    publisher,
    version: '0.1.0',
    description: `A native C2X extension named ${displayName}.`,
    main: 'main.mjs',
    c2xApiVersion: '^1.0.0',
    activationEvents: ['onStartupFinished', `onCommand:${commandId}`],
    dependencies: [],
    permissions: ['commands', 'window.message'],
    contributes: {
      commands: [{ command: commandId, title: `${displayName}: Say Hello` }],
    },
  };
  const mainSource = `let command;\n\nexport async function activate(c2x) {\n  command = await c2x.commands.registerCommand(${JSON.stringify(commandId)}, async () => {\n    await c2x.window.showInformationMessage(${JSON.stringify(`Hello from ${displayName}!`)});\n  });\n}\n\nexport async function deactivate() {\n  command?.dispose();\n  command = undefined;\n}\n`;
  const testSource = `import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { activate, deactivate } from '../extension/main.mjs';\n\ntest('generated extension registers and disposes its command', async () => {\n  let registered;\n  let disposed = false;\n  await activate({\n    commands: {\n      async registerCommand(id, handler) {\n        registered = { id, handler };\n        return { dispose() { disposed = true; } };\n      },\n    },\n    window: { async showInformationMessage() { return true; } },\n  });\n  assert.equal(registered.id, ${JSON.stringify(commandId)});\n  await registered.handler();\n  await deactivate();\n  assert.equal(disposed, true);\n});\n`;
  return [
    [path.join('extension', MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`],
    [path.join('extension', 'main.mjs'), mainSource],
    [path.join('test', 'main.test.mjs'), testSource],
    ['.gitignore', 'dist/\nnode_modules/\n'],
  ];
}

async function createProject(name, targetDirectory = process.cwd(), publisher = 'sample') {
  const extensionName = slug(name);
  const publisherId = slug(publisher);
  const extensionId = `${publisherId}.${extensionName}`;
  const projectDirectory = path.resolve(targetDirectory);
  await fs.mkdir(path.dirname(projectDirectory), { recursive: true });
  await fs.mkdir(projectDirectory, { recursive: false });
  for (const [relative, contents] of makeProjectFiles(extensionId, name, publisherId)) {
    const filePath = path.join(projectDirectory, relative);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, contents, { flag: 'wx' });
  }
  return { projectDirectory, extensionId };
}

async function initializeProject(directory, { name, publisher = 'sample' } = {}) {
  const projectDirectory = path.resolve(directory);
  const extensionName = slug(name || path.basename(projectDirectory));
  const publisherId = slug(publisher);
  const extensionId = `${publisherId}.${extensionName}`;
  await fs.mkdir(projectDirectory, { recursive: true });
  const projectFiles = makeProjectFiles(extensionId, name || extensionName, publisherId);
  for (const [relative] of projectFiles) {
    const filePath = path.join(projectDirectory, relative);
    try {
      await fs.access(filePath);
      if (relative === '.gitignore') continue;
      throw new Error(`Refusing to overwrite existing project file: ${filePath}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  for (const [relative, contents] of projectFiles) {
    const filePath = path.join(projectDirectory, relative);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    if (relative === '.gitignore') {
      try {
        await fs.access(filePath);
        continue;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    await fs.writeFile(filePath, contents, { flag: 'wx' });
  }
  return { projectDirectory, extensionId };
}

async function collectPackageFiles(directory) {
  const files = [];
  const walk = async (currentDirectory, relative = '') => {
    for (const entry of await fs.readdir(currentDirectory, { withFileTypes: true })) {
      const nextRelative = path.join(relative, entry.name);
      if (PACKAGE_EXCLUDES.has(entry.name) || /^\.(?:env|npmrc)(?:\.|$)/i.test(entry.name) ||
          /\.(?:pem|key|p12|pfx|crt|cer)$/i.test(entry.name)) continue;
      const absolute = path.join(currentDirectory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Package input cannot contain symbolic links: ${nextRelative}`);
      if (entry.isDirectory()) await walk(absolute, nextRelative);
      else if (entry.isFile()) {
        files.push({ absolute, relative: nextRelative.split(path.sep).join('/') });
        if (files.length > MAX_PACKAGE_ENTRIES) throw new Error('Extension project contains too many package files.');
      }
    }
  };
  await walk(directory);
  return files;
}

async function packageProject(directory, outputFile) {
  const { projectDirectory, extensionDirectory } = await findExtensionRoot(directory);
  const manifest = await readManifest(extensionDirectory);
  const files = await collectPackageFiles(extensionDirectory);
  const includedMain = files.some((file) => file.relative === manifest.main);
  if (!includedMain) throw new Error(`Entry point ${manifest.main} is not included in the package.`);
  const resolvedOutput = path.resolve(outputFile || path.join(projectDirectory, 'dist', `${manifest.id}-${manifest.version}.c2x`));
  if (files.some((file) => path.resolve(file.absolute) === resolvedOutput)) {
    throw new Error('Package output path cannot overwrite an extension source file.');
  }
  await fs.mkdir(path.dirname(resolvedOutput), { recursive: true });
  const tempFile = path.join(path.dirname(resolvedOutput), `.${path.basename(resolvedOutput)}-${crypto.randomUUID()}.tmp`);
  const output = createWriteStream(tempFile, { flags: 'wx', mode: 0o600 });
  const archive = archiver('zip', { zlib: { level: 9 } });
  try {
    const closed = new Promise((resolve, reject) => {
      output.once('close', resolve);
      output.once('error', reject);
      archive.once('error', reject);
    });
    archive.pipe(output);
    for (const file of files) archive.file(file.absolute, { name: path.posix.join('extension', file.relative) });
    await archive.finalize();
    await closed;
    await validatePackageArchive(tempFile, manifest.id, manifest.version);
    if ((await fs.stat(tempFile)).size > MAX_PUBLISH_PACKAGE_BYTES) {
      throw new Error('Generated extension package exceeds the registry 100 MB size limit.');
    }
    await fs.rename(tempFile, resolvedOutput);
    return { manifest, packagePath: resolvedOutput, packageSize: (await fs.stat(resolvedOutput)).size };
  } catch (error) {
    archive.destroy();
    await fs.rm(tempFile, { force: true });
    throw error;
  }
}

async function validatePackageArchive(packagePath, expectedId, expectedVersion) {
  const entries = new Set();
  let manifestBytes = null;
  await new Promise((resolve, reject) => {
    yauzl.open(packagePath, { lazyEntries: true, autoClose: true }, (openError, zip) => {
      if (openError || !zip) return reject(openError || new Error('Could not open generated extension package.'));
      let failed = false;
      const fail = (error) => {
        if (failed) return;
        failed = true;
        zip.close();
        reject(error);
      };
      zip.on('error', fail);
      zip.on('entry', (entry) => {
        const normalized = entry.fileName.replace(/\\/g, '/');
        if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) ||
            normalized.split('/').some((part) => part === '..' || part === '.') ||
            ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000) {
          fail(new Error(`Generated package contains an unsafe archive path: ${entry.fileName}`));
          return;
        }
        entries.add(normalized);
        if (normalized === `extension/${MANIFEST_FILE}`) {
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) return fail(streamError || new Error('Could not read packaged manifest.'));
            const chunks = [];
            let size = 0;
            stream.on('data', (chunk) => {
              size += chunk.length;
              if (size > 64 * 1024) stream.destroy(new Error('Packaged manifest exceeds the 64 KB limit.'));
              else chunks.push(chunk);
            });
            stream.once('error', fail);
            stream.once('end', () => {
              try {
                manifestBytes = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                zip.readEntry();
              } catch (error) {
                fail(error);
              }
            });
          });
          return;
        }
        zip.readEntry();
      });
      zip.once('end', resolve);
      zip.readEntry();
    });
  });
  const manifest = validateNativeExtensionManifest(manifestBytes);
  if (manifest.id !== expectedId || manifest.version !== expectedVersion) {
    throw new Error('Generated package manifest identity or version changed during packaging.');
  }
  if (!entries.has(`extension/${manifest.main}`)) {
    throw new Error(`Generated package is missing entry point extension/${manifest.main}.`);
  }
}

function runNode(args, cwd) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit', windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(signal ? `Node test process terminated by ${signal}.` : `Node test process exited with code ${code}.`));
    });
  });
}

function registryApiBase(value = process.env.C2X_REGISTRY_URL || 'https://open-vsx.org/api') {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError('Registry URL must be an absolute HTTPS URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new TypeError('Registry URL must use HTTPS and cannot include credentials, query, or fragment.');
  }
  return url.toString().replace(/\/+$/, '');
}

function requireC2xRegistry(value) {
  if (!value) {
    throw new Error('Configure C2X_REGISTRY_URL or pass --registry <https-url> for a C2X Registry.');
  }
  return registryApiBase(String(value));
}

async function registryRequest(url, { token, ...options } = {}) {
  const response = await fetch(url, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.text();
  let payload = null;
  try {
    payload = body ? JSON.parse(body) : null;
  } catch {
    if (response.ok) throw new Error('Registry returned an invalid response.');
  }
  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || `Registry request failed (${response.status} ${response.statusText}).`);
  }
  return payload;
}

function authFile() {
  return path.join(os.homedir(), '.c2x', 'config.json');
}

async function readAuth() {
  try {
    const config = JSON.parse(await fs.readFile(authFile(), 'utf8'));
    if (typeof config.accessToken !== 'string' || typeof config.registry !== 'string') {
      throw new Error('Stored C2X CLI credentials are malformed.');
    }
    return config;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function saveAuth(config) {
  const file = authFile();
  const directory = path.dirname(file);
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  await fs.rename(temporary, file);
}

async function promptPassword() {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('c2x login requires an interactive terminal so the password is not echoed.');
  }
  stdout.write('Password: ');
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let password = '';
    const finish = (error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
      stdout.write('\n');
      if (error) reject(error);
      else resolve(password);
    };
    const onData = (chunk) => {
      const input = chunk.toString('utf8');
      if (input === '\u0003') return finish(new Error('Login cancelled.'));
      if (input === '\r' || input === '\n') return finish();
      if (input === '\u007f' || input === '\b') password = password.slice(0, -1);
      else if (input >= ' ') password += input;
    };
    stdin.on('data', onData);
  });
}

function appUserDataDirectory() {
  if (process.env.C2X_USER_DATA_DIR) return path.resolve(process.env.C2X_USER_DATA_DIR);
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'C2X');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'C2X');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'C2X');
}

async function hostCommand(command, args = {}) {
  const bridgeFile = path.join(appUserDataDirectory(), 'c2x-extension-cli.json');
  let bridge;
  try {
    bridge = JSON.parse(await fs.readFile(bridgeFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error('C2X desktop is not running or its extension CLI bridge is unavailable. Start C2X and retry.');
    }
    throw new Error(`Could not read C2X CLI bridge configuration: ${error.message}`);
  }
  if (!Number.isInteger(bridge.port) || bridge.port < 1 || bridge.port > 65535 ||
      typeof bridge.token !== 'string' || bridge.token.length < 40) {
    throw new Error('C2X CLI bridge configuration is invalid.');
  }
  const response = await fetch(`http://127.0.0.1:${bridge.port}/v1/command`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
    headers: {
      Authorization: `Bearer ${bridge.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ command, ...args }),
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    throw new Error(payload.error || `C2X host operation failed (${response.status}).`);
  }
  return payload.result;
}

function usage() {
  return `C2X native extension SDK and CLI

Usage:
  c2x create <name> [directory] [--publisher <id>]
  c2x init [directory] [--name <name>] [--publisher <id>]
  c2x dev [directory]
  c2x test [directory]
  c2x validate [directory]
  c2x build [directory] [--out <file>]
  c2x package [directory] [--out <file>]
  c2x install <publisher.extension> [--registry <url>]
  c2x uninstall <publisher.extension>
  c2x list
  c2x logs [publisher.extension]
  c2x doctor [--registry <url>]
  c2x login [--registry <url>]
  c2x publish [directory] [--registry <url>] [--publisher <id>]
`;
}

export async function runCli(args = process.argv.slice(2)) {
  const command = args[0];
  const { positional, options } = parseOptions(args.slice(1));
  const directory = path.resolve(positional.find((item) => !item.includes('@')) || process.cwd());
  switch (command) {
    case 'create': {
      const name = positional[0];
      if (!name) throw new Error('Usage: c2x create <name> [directory] [--publisher <id>]');
      const target = positional[1] ? path.resolve(positional[1]) : path.resolve(process.cwd(), slug(name));
      const result = await createProject(name, target, String(options.publisher || 'sample'));
      console.log(`Created ${result.extensionId} at ${result.projectDirectory}`);
      return result;
    }
    case 'init': {
      const result = await initializeProject(directory, {
        name: options.name,
        publisher: String(options.publisher || 'sample'),
      });
      console.log(`Initialized ${result.extensionId} at ${result.projectDirectory}`);
      return result;
    }
    case 'validate': {
      const { extensionDirectory } = await findExtensionRoot(directory);
      const manifest = await readManifest(extensionDirectory);
      console.log(`Valid C2X extension ${manifest.id}@${manifest.version} (API ${manifest.c2xApiVersion})`);
      return manifest;
    }
    case 'test': {
      await runNode(['--test'], directory);
      return true;
    }
    case 'build':
    case 'package': {
      const result = await packageProject(directory, typeof options.out === 'string' ? options.out : undefined);
      console.log(`Packaged ${result.manifest.id}@${result.manifest.version}: ${result.packagePath} (${result.packageSize} bytes)`);
      return result;
    }
    case 'dev': {
      const { extensionDirectory } = await findExtensionRoot(directory);
      const manifest = await readManifest(extensionDirectory);
      const extension = await hostCommand('dev', { path: extensionDirectory });
      console.log(`Loaded ${manifest.id} into the running C2X host. Source changes are watched by the host.`);
      return extension;
    }
    case 'install': {
      const id = positional[0];
      if (!id) throw new Error('Usage: c2x install <publisher.extension> [--registry <url>]');
      if (options.registry) {
        await hostCommand('set-registry', { registry: registryApiBase(String(options.registry)) });
      }
      const result = await hostCommand('install', { id });
      console.log(`Installed ${id}. Runtime state: ${result?.runtimeStatus?.state || 'inactive'}`);
      return result;
    }
    case 'uninstall': {
      const id = positional[0];
      if (!id) throw new Error('Usage: c2x uninstall <publisher.extension>');
      const result = await hostCommand('uninstall', { id });
      console.log(`Uninstalled ${id}; extension data is preserved.`);
      return result;
    }
    case 'list': {
      const extensions = await hostCommand('list');
      console.log(JSON.stringify(extensions, null, 2));
      return extensions;
    }
    case 'logs': {
      const logs = await hostCommand('logs', { id: positional[0] || null });
      console.log(JSON.stringify(logs, null, 2));
      return logs;
    }
    case 'doctor': {
      const registry = requireC2xRegistry(options.registry || process.env.C2X_REGISTRY_URL);
      const health = await registryRequest(`${registry}/-/health`);
      const extensions = await hostCommand('list');
      console.log(`C2X host: connected (${extensions.length} installed extensions)`);
      console.log(`Registry: ${health.status} (${registry})`);
      return { hostConnected: true, registryHealth: health.status, installedExtensions: extensions.length };
    }
    case 'login': {
      const registry = requireC2xRegistry(options.registry || process.env.C2X_REGISTRY_URL);
      const prompt = readline.createInterface({ input: stdin, output: stdout });
      try {
        const email = String(options.email || await prompt.question('Email: ')).trim();
        prompt.close();
        const password = await promptPassword();
        const payload = await registryRequest(`${registry}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const accessToken = payload?.data?.token;
        if (typeof accessToken !== 'string' || !accessToken) throw new Error('Authentication response did not contain an access token.');
        await saveAuth({ registry, accessToken, user: payload.data.user });
        console.log(`Logged in to ${registry} as ${payload.data.user?.email || email}.`);
        return true;
      } finally {
        prompt.close();
      }
    }
    case 'publish': {
      const projectDirectory = directory;
      const auth = await readAuth();
      if (!auth) throw new Error('Run `c2x login --registry <url>` before publishing.');
      const registry = registryApiBase(String(options.registry || auth.registry));
      if (registry !== auth.registry) {
        throw new Error('Registry credentials are bound to a different registry. Log in to the selected registry before publishing.');
      }
      const { manifest, packagePath } = await packageProject(
        projectDirectory,
        typeof options.out === 'string' ? options.out : undefined,
      );
      const publisherId = String(options.publisher || manifest.publisher);
      if (publisherId !== manifest.publisher) throw new Error('Publish publisher must match the extension manifest publisher.');
      let publisher = await registryRequest(`${registry}/registry/publishers/${encodeURIComponent(publisherId)}`, {
        token: auth.accessToken,
      }).catch((error) => {
        if (/404/.test(error.message)) return null;
        throw error;
      });
      if (!publisher) {
        const registered = await registryRequest(`${registry}/registry/publishers`, {
          method: 'POST',
          token: auth.accessToken,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ namespace: publisherId, displayName: manifest.publisher }),
        });
        publisher = registered.publisher;
      }
      if (publisher?.verification_status !== 'verified') {
        throw new Error(`Publisher ${publisherId} is ${publisher?.verification_status || 'not verified'}. Ask the registry administrator to verify this publisher before publishing.`);
      }
      const keys = await registryRequest(`${registry}/registry/publishers/${encodeURIComponent(publisherId)}/keys`, {
        token: auth.accessToken,
      });
      if (!keys.keys?.some((key) => key.status === 'active')) {
        await registryRequest(`${registry}/registry/publishers/${encodeURIComponent(publisherId)}/keys`, {
          method: 'POST',
          token: auth.accessToken,
        });
      }
      const packageSize = (await fs.stat(packagePath)).size;
      if (packageSize > MAX_PUBLISH_PACKAGE_BYTES) throw new Error('Registry packages cannot exceed 100 MB.');
      const body = (await import('node:fs')).createReadStream(packagePath);
      const published = await registryRequest(
        `${registry}/registry/publishers/${encodeURIComponent(publisherId)}/extensions/${encodeURIComponent(manifest.id.slice(publisherId.length + 1))}/${encodeURIComponent(manifest.version)}`,
        {
          method: 'PUT',
          token: auth.accessToken,
          headers: { 'Content-Type': 'application/vnd.c2x.extension-package' },
          body,
          duplex: 'half',
        },
      );
      console.log(`Published and registry-signed ${published.extension.id}@${published.extension.version}.`);
      return published.extension;
    }
    case '--help':
    case 'help':
      console.log(usage());
      return true;
    case '--version':
    case 'version':
      console.log('1.0.0');
      return '1.0.0';
    default:
      throw new Error(usage());
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli().catch((error) => {
    console.error(`c2x: ${error.message}`);
    process.exitCode = 1;
  });
}

export {
  createProject,
  findExtensionRoot,
  initializeProject,
  packageProject,
  readManifest,
  validatePackageArchive,
};
