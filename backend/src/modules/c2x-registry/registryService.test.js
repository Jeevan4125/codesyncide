import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import yauzl from 'yauzl';
import { createRegistryRouter } from './registryRoutes.js';
import {
  C2XRegistryService,
  createSignatureZip,
  decryptPrivateKey,
  encryptPrivateKey,
  readArchiveManifest,
} from './registryService.js';

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const localRecords = [];
  const centralRecords = [];
  let offset = 0;
  for (const [filename, value] of entries) {
    const name = Buffer.from(filename);
    const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
    const crc = crc32(data);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    localRecords.push(local, data);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    centralRecords.push(central);
    offset += local.length + data.length;
  }
  const centralDirectory = Buffer.concat(centralRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localRecords, centralDirectory, end]);
}

function manifest(overrides = {}) {
  return {
    id: 'sample.hello',
    name: 'Hello',
    publisher: 'sample',
    version: '1.0.0',
    description: 'Registry test extension',
    main: 'main.mjs',
    c2xApiVersion: '^1.0.0',
    activationEvents: ['onStartup'],
    dependencies: [],
    permissions: ['commands'],
    contributes: { commands: [{ command: 'sample.hello.run', title: 'Run Hello' }] },
    ...overrides,
  };
}

async function withArchive(entries, callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-registry-test-'));
  const archivePath = path.join(directory, 'extension.zip');
  try {
    await fs.writeFile(archivePath, makeZip(entries));
    await callback(archivePath);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test('registry accepts a validated native manifest whose entry point exists', async () => {
  await withArchive([
    ['extension/c2x-extension.json', JSON.stringify(manifest())],
    ['extension/main.mjs', 'export function activate() {}'],
  ], async (archivePath) => {
    const result = await readArchiveManifest(archivePath);
    assert.equal(result.id, 'sample.hello');
    assert.equal(result.main, 'main.mjs');
  });
});

test('registry rejects packages with a missing entry point or unsafe archive paths', async () => {
  await withArchive([
    ['extension/c2x-extension.json', JSON.stringify(manifest())],
    ['extension/other.mjs', 'export {};'],
  ], async (archivePath) => {
    await assert.rejects(readArchiveManifest(archivePath), /entry point.*missing/);
  });
  await withArchive([
    ['../escape.txt', 'no'],
    ['extension/c2x-extension.json', JSON.stringify(manifest())],
    ['extension/main.mjs', 'export {};'],
  ], async (archivePath) => {
    await assert.rejects(readArchiveManifest(archivePath), /relative path|unsafe archive path/);
  });
});

test('publisher private keys are authenticated-encrypted and corrupted ciphertext is rejected', () => {
  const key = crypto.randomBytes(32);
  const pair = crypto.generateKeyPairSync('ed25519');
  const privateKeyPem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const encrypted = encryptPrivateKey(privateKeyPem, key);
  assert.equal(decryptPrivateKey({
    encrypted_private_key: encrypted.encrypted,
    encryption_iv: encrypted.iv,
    encryption_tag: encrypted.tag,
  }, key), privateKeyPem);
  encrypted.encrypted[0] ^= 0xff;
  assert.throws(() => decryptPrivateKey({
    encrypted_private_key: encrypted.encrypted,
    encryption_iv: encrypted.iv,
    encryption_tag: encrypted.tag,
  }, key));
});

test('signature archive contains the exact Ed25519 signature expected by the client', async () => {
  const pair = crypto.generateKeyPairSync('ed25519');
  const packageBytes = Buffer.from('signed extension package');
  const signature = crypto.sign(null, packageBytes, pair.privateKey);
  const archive = createSignatureZip(signature);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-signature-test-'));
  const archivePath = path.join(directory, 'package.sigzip');
  try {
    await fs.writeFile(archivePath, archive);
    const extracted = await new Promise((resolve, reject) => {
      yauzl.open(archivePath, { lazyEntries: true }, (error, zip) => {
        if (error || !zip) return reject(error || new Error('Signature archive did not open.'));
        zip.on('error', reject);
        zip.on('entry', (entry) => {
          if (entry.fileName !== '.signature.sig') return reject(new Error('Unexpected signature entry.'));
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) return reject(streamError || new Error('Signature could not be read.'));
            const chunks = [];
            stream.on('data', (chunk) => chunks.push(chunk));
            stream.on('error', reject);
            stream.on('end', () => resolve(Buffer.concat(chunks)));
          });
        });
        zip.readEntry();
      });
    });
    assert.deepEqual(extracted, signature);
    assert.equal(crypto.verify(null, packageBytes, pair.publicKey, extracted), true);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('publisher-owned signing keys rotate, revoke, and remain publicly verifiable only while trusted', async () => {
  const originalKey = process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY;
  process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  const publisher = {
    namespace: 'sample',
    owner_user_id: 7,
    display_name: 'Sample',
    verified: false,
    verification_status: 'pending',
  };
  const keys = new Map();
  const audits = [];
  const execute = async (text, params = []) => {
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes('SELECT namespace FROM c2x_publishers')) {
      return { rows: publisher.namespace === params[0] && publisher.owner_user_id === params[1] ? [publisher] : [], rowCount: publisher.namespace === params[0] && publisher.owner_user_id === params[1] ? 1 : 0 };
    }
    if (text.includes('SELECT public_key_pem FROM c2x_signing_keys')) {
      const key = keys.get(params[0]);
      return { rows: key && key.status !== 'revoked' ? [{ public_key_pem: key.public_key_pem }] : [], rowCount: key && key.status !== 'revoked' ? 1 : 0 };
    }
    if (text.includes("UPDATE c2x_signing_keys SET status = 'rotated'")) {
      for (const key of keys.values()) if (key.namespace === params[0] && key.status === 'active') key.status = 'rotated';
      return { rows: [], rowCount: 0 };
    }
    if (text.includes('INSERT INTO c2x_signing_keys')) {
      const [keyId, namespace, publicKeyPem, encryptedPrivateKey, encryptionIv, encryptionTag] = params;
      keys.set(keyId, { key_id: keyId, namespace, public_key_pem: publicKeyPem, encrypted_private_key: encryptedPrivateKey, encryption_iv: encryptionIv, encryption_tag: encryptionTag, status: 'active' });
      return { rows: [], rowCount: 1 };
    }
    if (text.includes("UPDATE c2x_signing_keys k SET status = 'revoked'")) {
      const key = keys.get(params[1]);
      if (!key || key.namespace !== params[0] || publisher.owner_user_id !== params[2] || key.status === 'revoked') {
        return { rows: [], rowCount: 0 };
      }
      key.status = 'revoked';
      return { rows: [{ key_id: key.key_id }], rowCount: 1 };
    }
    if (text.includes('UPDATE c2x_publishers')) {
      if (publisher.verification_status !== 'pending') return { rows: [], rowCount: 0 };
      publisher.verified = params[1];
      publisher.verification_status = params[2];
      publisher.reviewed_by = params[3];
      publisher.reviewed_at = new Date();
      publisher.rejection_reason = params[4];
      publisher.verified_at = publisher.verified ? publisher.reviewed_at : null;
      return { rows: [publisher], rowCount: 1 };
    }
    if (text.includes('INSERT INTO c2x_registry_audit')) {
      audits.push(params);
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`Unexpected registry query in unit test: ${text}`);
  };
  const service = new C2XRegistryService({
    queryImpl: execute,
    poolProvider: () => ({
      connect: async () => ({
        query: execute,
        release() {},
      }),
    }),
  });
  try {
    const first = await service.createSigningKey(7, 'sample');
    const second = await service.createSigningKey(7, 'sample');
    assert.equal(keys.get(first.keyId).status, 'rotated');
    assert.equal(keys.get(second.keyId).status, 'active');
    assert.equal(await service.getPublicKey(first.keyId), keys.get(first.keyId).public_key_pem);
    await assert.rejects(service.createSigningKey(8, 'sample'), /not owned/);

    await service.decidePublisher('sample', 9, 'approve');
    assert.equal(publisher.verified, true);
    assert.equal(publisher.reviewed_by, 9);
    await service.revokeSigningKey(7, 'sample', second.keyId);
    assert.equal(await service.getPublicKey(second.keyId), null);
    assert.equal(audits.length, 4);
  } finally {
    if (originalKey === undefined) delete process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY;
    else process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY = originalKey;
  }
});

test('release approval verifies the stored native package before making it downloadable', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-release-approval-'));
  const packageBytes = makeZip([
    ['extension/c2x-extension.json', JSON.stringify(manifest())],
    ['extension/main.mjs', 'export function activate() {}'],
  ]);
  const pair = crypto.generateKeyPairSync('ed25519');
  const release = {
    namespace: 'sample',
    name: 'hello',
    version: '1.0.0',
    approval_status: 'pending',
    verification_status: 'verified',
    key_status: 'active',
    signing_key_id: 'sample-key',
    public_key_pem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
    signature: crypto.sign(null, packageBytes, pair.privateKey),
    sha256: crypto.createHash('sha256').update(packageBytes).digest('hex'),
    package_size: packageBytes.length,
    storage_key: 'sample/hello/1.0.0/package.vsix',
  };
  const packagePath = path.join(directory, release.storage_key);
  await fs.mkdir(path.dirname(packagePath), { recursive: true });
  await fs.writeFile(packagePath, packageBytes);
  const auditEvents = [];
  const query = async (text, params = []) => {
    if (text.startsWith('SELECT v.*, p.verification_status')) return { rows: [{ ...release }], rowCount: 1 };
    if (text.startsWith('SELECT v.*, e.display_name')) {
      assert.match(text, /v\.approval_status = 'approved'/);
      assert.match(text, /p\.verification_status = 'verified'/);
      return { rows: [{ ...release, key_status: release.key_status }], rowCount: 1 };
    }
    if (text.startsWith('SELECT status FROM c2x_signing_keys')) {
      return { rows: [{ status: release.key_status }], rowCount: 1 };
    }
    if (text.startsWith('UPDATE c2x_extension_versions v')) {
      release.approval_status = params[3];
      release.reviewed_by = params[4];
      release.rejection_reason = params[5];
      return { rows: [{ ...release }], rowCount: 1 };
    }
    if (text.startsWith('INSERT INTO c2x_registry_audit')) {
      auditEvents.push(params);
      return { rows: [], rowCount: 1 };
    }
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    throw new Error(`Unexpected release approval query: ${text}`);
  };
  const service = new C2XRegistryService({
    queryImpl: query,
    poolProvider: () => ({ connect: async () => ({ query, release() {} }) }),
    storageDirectory: directory,
  });
  try {
    const approved = await service.decideRelease('sample', 'hello', '1.0.0', 41, 'approve');
    assert.equal(approved.approval_status, 'approved');
    assert.equal(approved.reviewed_by, 41);
    assert.equal(auditEvents[0][2], 'extension.approve');
    const downloadable = await service.packageStream('sample', 'hello', '1.0.0');
    assert.equal(downloadable.target, packagePath);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('release approval rejects tampered packages and requires a reason for rejection', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-release-tamper-'));
  const packageBytes = makeZip([
    ['extension/c2x-extension.json', JSON.stringify(manifest())],
    ['extension/main.mjs', 'export function activate() {}'],
  ]);
  const pair = crypto.generateKeyPairSync('ed25519');
  const release = {
    namespace: 'sample',
    name: 'hello',
    version: '1.0.0',
    approval_status: 'pending',
    verification_status: 'verified',
    key_status: 'active',
    signing_key_id: 'sample-key',
    public_key_pem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
    signature: crypto.sign(null, packageBytes, pair.privateKey),
    sha256: crypto.createHash('sha256').update(packageBytes).digest('hex'),
    package_size: packageBytes.length,
    storage_key: 'sample/hello/1.0.0/package.vsix',
  };
  const packagePath = path.join(directory, release.storage_key);
  await fs.mkdir(path.dirname(packagePath), { recursive: true });
  await fs.writeFile(packagePath, Buffer.concat([packageBytes, Buffer.from('tampered')]));
  const query = async (text) => {
    if (text.startsWith('SELECT v.*, p.verification_status')) return { rows: [{ ...release }], rowCount: 1 };
    throw new Error(`Unexpected release approval query: ${text}`);
  };
  const service = new C2XRegistryService({ queryImpl: query, storageDirectory: directory });
  try {
    await assert.rejects(service.decideRelease('sample', 'hello', '1.0.0', 41, 'approve'), /size does not match/);
    await assert.rejects(
      service.decideRelease('sample', 'hello', '1.0.0', 41, 'reject'),
      /rejection reason is required/,
    );
    assert.equal(release.approval_status, 'pending');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('registry approval routes require an allowlisted verified administrator', async () => {
  const saved = new Map([
    'C2X_REGISTRY_ENABLED',
    'C2X_REGISTRY_PUBLIC_ORIGIN',
    'C2X_REGISTRY_STORAGE_DIR',
    'C2X_REGISTRY_KEY_ENCRYPTION_KEY',
    'C2X_REGISTRY_ADMIN_TOKEN',
    'C2X_REGISTRY_ADMIN_USER_IDS',
  ].map((key) => [key, process.env[key]]));
  process.env.C2X_REGISTRY_ENABLED = 'true';
  process.env.C2X_REGISTRY_PUBLIC_ORIGIN = 'https://registry.example';
  process.env.C2X_REGISTRY_STORAGE_DIR = os.tmpdir();
  process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  const adminToken = crypto.randomBytes(48).toString('base64');
  process.env.C2X_REGISTRY_ADMIN_TOKEN = adminToken;
  process.env.C2X_REGISTRY_ADMIN_USER_IDS = '41';

  const app = express();
  app.use(express.json());
  app.use('/api', createRegistryRouter({
    async listPendingApprovals() {
      return { publishers: [{ namespace: 'sample' }], extensions: [] };
    },
    async decidePublisher(...args) {
      return new C2XRegistryService().decidePublisher(...args);
    },
  }, {
    authMiddleware(req, _res, next) {
      req.user = { id: Number(req.headers['x-test-user-id'] || 41), is_verified: true };
      next();
    },
    requireVerified(_req, _res, next) {
      next();
    },
  }));
  app.use((error, _req, res, _next) => {
    res.status(error.status || 500).json({ message: error.message });
  });
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const missingToken = await fetch(`${baseUrl}/registry/admin/approvals`);
    assert.equal(missingToken.status, 403);
    const invalidToken = await fetch(`${baseUrl}/registry/admin/approvals`, {
      headers: { 'x-c2x-registry-admin-token': 'invalid' },
    });
    assert.equal(invalidToken.status, 403);

    const queue = await fetch(`${baseUrl}/registry/admin/approvals`, {
      headers: { 'x-c2x-registry-admin-token': adminToken },
    });
    const queueBody = await queue.json();
    assert.equal(queue.status, 200, JSON.stringify(queueBody));
    assert.deepEqual(queueBody, { publishers: [{ namespace: 'sample' }], extensions: [] });

    const denied = await fetch(`${baseUrl}/registry/admin/approvals`, {
      headers: {
        'x-test-user-id': '42',
        'x-c2x-registry-admin-token': adminToken,
      },
    });
    assert.equal(denied.status, 403);

    const rejectedWithoutReason = await fetch(`${baseUrl}/registry/admin/publishers/sample/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-c2x-registry-admin-token': adminToken,
      },
      body: JSON.stringify({ decision: 'reject' }),
    });
    assert.equal(rejectedWithoutReason.status, 400);
    assert.match((await rejectedWithoutReason.json()).message, /rejection reason is required/);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('registry HTTP routes return metadata, distinguish missing extensions, and reject wrong methods', async () => {
  const calls = [];
  const app = express();
  app.use('/api', createRegistryRouter({
    async getLatest(namespace, name, version) {
      calls.push({ namespace, name, version });
      if (namespace !== 'publisher' || name !== 'sample') return null;
      return { namespace, name, version: '1.2.3', id: `${namespace}.${name}` };
    },
  }));
  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
  });
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const latest = await fetch(`${baseUrl}/publisher/sample/latest`);
    assert.equal(latest.status, 200);
    assert.deepEqual(await latest.json(), {
      namespace: 'publisher',
      name: 'sample',
      version: '1.2.3',
      id: 'publisher.sample',
    });
    assert.deepEqual(calls[0], { namespace: 'publisher', name: 'sample', version: 'latest' });

    const missing = await fetch(`${baseUrl}/publisher/missing/latest`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { message: 'Extension version not found.' });

    const wrongMethod = await fetch(`${baseUrl}/publisher/sample/latest`, { method: 'POST' });
    assert.equal(wrongMethod.status, 404);
    assert.deepEqual(await wrongMethod.json(), { success: false, message: 'Route not found' });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
