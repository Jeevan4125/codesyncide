const fs = require('fs/promises');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { app } = require('electron');

const IGNORED = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.vite']);
const SOURCE_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte']);
const SECRET_KEY = /(authorization|cookie|token|secret|password|api[-_]?key)/i;
const MAX_FILES = 500;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_APIS = 5000;
const MAX_DIRECTORIES = 1000;

const redact = (value) => {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(redact);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key,
    SECRET_KEY.test(key) ? '[REDACTED]' : redact(item),
  ]));
};

const relativeLocation = (root, filePath, content, offset) => {
  const before = content.slice(0, offset);
  const line = before.split(/\r?\n/).length;
  const lastBreak = before.lastIndexOf('\n');
  return { filePath: path.relative(root, filePath), line, column: offset - lastBreak };
};

async function walk(root, current = root, files = [], state = { directories: 0 }) {
  if (files.length >= MAX_FILES) return files;
  if (state.directories >= MAX_DIRECTORIES) return files;
  state.directories += 1;
  const entries = await fs.readdir(current, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED.has(entry.name)) continue;
    const fullPath = path.join(current, entry.name);
    if (entry.isDirectory()) await walk(root, fullPath, files, state);
    else if (files.length < MAX_FILES && SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      try {
        const stats = await fs.stat(fullPath);
        if (stats.size <= MAX_FILE_BYTES) files.push(fullPath);
      } catch {}
    }
    if (files.length >= MAX_FILES) break;
  }
  return files;
}

function discoverInFile(root, filePath, source) {
  const results = [];
  const add = (match, method, url, kind, evidence = match[0]) => {
    const location = relativeLocation(root, filePath, source, match.index);
    results.push({
      id: `${location.filePath}:${location.line}:${location.column}:${method}:${url}`,
      method,
      url,
      kind,
      evidence: evidence.trim().slice(0, 240),
      ...location,
      source: 'static',
      fallback: /catch\s*\(|\.catch\s*\(|onError|retry|fallbackData|errorElement/i.test(source),
    });
  };
  const fetchPattern = /\bfetch\s*\(\s*([^,\n)]+)/g;
  for (const match of source.matchAll(fetchPattern)) add(match, 'GET', match[1].trim().replace(/^['"`]|['"`]$/g, ''), 'fetch');
  const axiosPattern = /\baxios\.(get|post|put|patch|delete|request)\s*\(\s*([^,\n)]+)/gi;
  for (const match of source.matchAll(axiosPattern)) add(match, match[1].toUpperCase(), match[2].trim().replace(/^['"`]|['"`]$/g, ''), 'axios');
  const routePatterns = [
    /\b(?:app|router|server)\.(get|post|put|patch|delete|use)\s*\(\s*['"`]([^'"`]+)['"`]/gi,
    /@(Get|Post|Put|Patch|Delete)\s*\(\s*['"`]?([^'"`)\s]*)/g,
  ];
  for (const pattern of routePatterns) {
    for (const match of source.matchAll(pattern)) add(match, match[1].toUpperCase(), match[2] || '/', 'route');
  }
  const graphql = /\b(?:gql|graphql|useQuery|useMutation)\s*\(\s*['"`]?([^'"`}\n]+)/gi;
  for (const match of source.matchAll(graphql)) add(match, 'GRAPHQL', match[1].trim(), 'graphql');
  return results;
}

function request(options, body) {
  return new Promise((resolve, reject) => {
    const transport = options.protocol === 'https:' ? https : http;
    const started = Date.now();
    const req = transport.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode || 0,
        statusText: res.statusMessage || '',
        headers: redact(res.headers),
        body: Buffer.concat(chunks).toString('utf8').slice(0, 1024 * 1024),
        responseSize: Buffer.concat(chunks).length,
        duration: Date.now() - started,
      }));
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('Request timed out.')));
    if (body) req.write(body);
    req.end();
  });
}

class ApiTrafficService {
  constructor() {
    this.storageRoot = null;
  }

  async initialize() {
    this.storageRoot = path.join(app.getPath('userData'), 'api-traffic');
    await fs.mkdir(this.storageRoot, { recursive: true });
  }

  async scanProject(root) {
    if (typeof root !== 'string' || !root.trim()) throw new TypeError('A project root is required.');
    const projectRoot = path.resolve(root);
    const files = await walk(projectRoot);
    const apis = [];
    for (let index = 0; index < files.length; index += 1) {
      const filePath = files[index];
      const source = await fs.readFile(filePath, 'utf8');
      apis.push(...discoverInFile(projectRoot, filePath, source));
      if (apis.length >= MAX_APIS) {
        apis.length = MAX_APIS;
        break;
      }
      if (index % 20 === 0) await new Promise((resolve) => setImmediate(resolve));
    }
    const packagePath = path.join(projectRoot, 'package.json');
    let packageJson = {};
    try { packageJson = JSON.parse(await fs.readFile(packagePath, 'utf8')); } catch {}
    const result = {
      projectRoot,
      projectName: packageJson.name || path.basename(projectRoot),
      scannedFiles: files.length,
      scannedAt: new Date().toISOString(),
      apis,
    };
    await this.initialize();
    await fs.writeFile(path.join(this.storageRoot, `${encodeURIComponent(projectRoot)}.json`), JSON.stringify(result), 'utf8');
    return result;
  }

  async loadScan(root) {
    await this.initialize();
    try {
      return JSON.parse(await fs.readFile(path.join(this.storageRoot, `${encodeURIComponent(path.resolve(root))}.json`), 'utf8'));
    } catch { return null; }
  }

  async replay(root, payload) {
    if (!payload || typeof payload !== 'object' || typeof payload.url !== 'string') throw new TypeError('A replay URL is required.');
    const target = new URL(payload.url);
    const method = String(payload.method || 'GET').toUpperCase();
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(method)) throw new TypeError('Unsupported HTTP method.');
    const headers = Object.fromEntries(Object.entries(payload.headers || {}).filter(([key]) => !SECRET_KEY.test(key)));
    let body = payload.body ? String(payload.body) : '';
    try { body = JSON.stringify(redact(JSON.parse(body))); } catch {}
    const result = await request({ protocol: target.protocol, hostname: target.hostname, port: target.port || undefined, path: `${target.pathname}${target.search}`, method, headers: { ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) } }, body);
    await this.initialize();
    const historyPath = path.join(this.storageRoot, `${encodeURIComponent(path.resolve(root))}-history.json`);
    let history = [];
    try { history = JSON.parse(await fs.readFile(historyPath, 'utf8')); } catch {}
    history.unshift({ ...payload, headers, body, requestSize: Buffer.byteLength(body), response: result, recordedAt: new Date().toISOString() });
    await fs.writeFile(historyPath, JSON.stringify(history.slice(0, 500)), 'utf8');
    return result;
  }

  async history(root) {
    await this.initialize();
    try { return JSON.parse(await fs.readFile(path.join(this.storageRoot, `${encodeURIComponent(path.resolve(root))}-history.json`), 'utf8')); } catch { return []; }
  }
}

module.exports = { ApiTrafficService, redact };
