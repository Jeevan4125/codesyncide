const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const MAX_REQUEST_BYTES = 64 * 1024;
const BRIDGE_FILE = 'c2x-extension-cli.json';

function safeEqual(left, right) {
  const leftBytes = Buffer.from(left || '');
  const rightBytes = Buffer.from(right || '');
  return leftBytes.length === rightBytes.length && crypto.timingSafeEqual(leftBytes, rightBytes);
}

class ExtensionCliBridge {
  constructor({ app, extensionService, extensionHost, setRegistry }) {
    this.app = app;
    this.extensionService = extensionService;
    this.extensionHost = extensionHost;
    this.setRegistry = setRegistry;
    this.server = null;
    this.bridgeFile = path.join(app.getPath('userData'), BRIDGE_FILE);
    this.token = null;
  }

  async start() {
    if (this.server) return;
    this.token = crypto.randomBytes(32).toString('base64url');
    this.server = http.createServer((request, response) => {
      void this.handleRequest(request, response);
    });
    const server = this.server;
    server.on('error', (error) => console.error('[Extensions] Local CLI bridge error:', error));
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
    } catch (error) {
      this.server = null;
      this.token = null;
      throw error;
    }
    const address = server.address();
    if (!address || typeof address === 'string') {
      await this.stop();
      throw new Error('Could not determine the local extension CLI bridge address.');
    }
    try {
      await fs.rm(this.bridgeFile, { force: true });
      await fs.writeFile(
        this.bridgeFile,
        JSON.stringify({ port: address.port, token: this.token }),
        { mode: 0o600, flag: 'wx' },
      );
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  async stop() {
    if (this.server) {
      const server = this.server;
      this.server = null;
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    this.token = null;
    await fs.rm(this.bridgeFile, { force: true });
  }

  async handleRequest(request, response) {
    const remoteAddress = request.socket.remoteAddress;
    if (remoteAddress !== '127.0.0.1' && remoteAddress !== '::ffff:127.0.0.1') {
      response.writeHead(403).end();
      return;
    }
    if (request.method !== 'POST' || request.url !== '/v1/command' ||
        request.headers.origin ||
        !request.headers.authorization?.startsWith('Bearer ') ||
        !safeEqual(request.headers.authorization.slice(7), this.token)) {
      response.writeHead(403, { 'Content-Type': 'application/json' }).end('{"error":"Forbidden"}');
      return;
    }
    try {
      const body = await this.readBody(request);
      const result = await this.execute(body);
      const serialized = JSON.stringify({ success: true, result });
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(serialized);
    } catch (error) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
        ? error.status
        : 400;
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify({ success: false, error: error.message }));
    }
  }

  async readBody(request) {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > MAX_REQUEST_BYTES) {
        const error = new Error('Extension CLI request exceeds the 64 KB limit.');
        error.status = 413;
        throw error;
      }
      chunks.push(chunk);
    }
    let value;
    try {
      value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new TypeError('Extension CLI request must be valid JSON.');
    }
    if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.command !== 'string') {
      throw new TypeError('Extension CLI command is invalid.');
    }
    return value;
  }

  async execute({ command, id, path: extensionPath, registry }) {
    switch (command) {
      case 'list':
        return this.extensionHost.listInstalled();
      case 'logs':
        return this.extensionHost.getRuntimeLogs(id);
      case 'enable':
        return this.extensionHost.setEnabled(id, true);
      case 'disable':
        return this.extensionHost.setEnabled(id, false);
      case 'reload':
        return this.extensionHost.reloadExtension(id);
      case 'uninstall':
        return this.extensionHost.uninstall(id);
      case 'execute':
        return this.extensionHost.executeCommand(id);
      case 'set-registry':
        return this.setRegistry(registry);
      case 'install': {
        const extension = await this.extensionService.install(id);
        await this.extensionHost.refreshDeclaredCommands(extension.id);
        if (extension.enabled) {
          try {
            await this.extensionHost.activateWhenReady(extension.id);
          } catch (error) {
            this.extensionHost.logForId(extension.id, `Installed but not activated: ${error.message}`, 'error', error.stack);
          }
        }
        return {
          extension,
          runtimeStatus: this.extensionHost.listInstalled().find((item) => item.id === extension.id)?.runtimeStatus,
        };
      }
      case 'dev':
        if (!this.extensionHost.isDevelopmentMode()) {
          throw new Error('c2x dev requires an unpackaged development build of C2X.');
        }
        return this.extensionHost.loadDevelopmentExtension(extensionPath);
      default:
        throw new TypeError(`Unsupported extension CLI command: ${command}`);
    }
  }
}

module.exports = { ExtensionCliBridge };
