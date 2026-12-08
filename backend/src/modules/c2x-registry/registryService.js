import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { getPool, query } from '../../config/database.js';
import { validateC2xRegistryConfig } from './registryConfig.js';

const require = createRequire(import.meta.url);
const yauzl = require('yauzl');
const { validateNativeExtensionManifest } = require('../../../../electron/extensions/nativeExtensionManifest.js');
const MAX_PACKAGE_BYTES = 100 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_UNCOMPRESSED_BYTES = 500 * 1024 * 1024;
const MAX_CONCURRENT_SIGNATURES = 2;
const DEFAULT_STORAGE_DIRECTORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../registry-packages');
const PACKAGE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
let activeSignatureOperations = 0;

function assertEncryptionKey(value = process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY) {
  if (!value) throw new Error('C2X_REGISTRY_KEY_ENCRYPTION_KEY must be configured before publisher signing keys are used.');
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32) throw new Error('C2X_REGISTRY_KEY_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
  return key;
}

function encryptPrivateKey(privateKeyPem, key = assertEncryptionKey()) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(privateKeyPem, 'utf8'), cipher.final()]);
  return { encrypted, iv, tag: cipher.getAuthTag() };
}

function decryptPrivateKey(record, key = assertEncryptionKey()) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, record.encryption_iv);
  decipher.setAuthTag(record.encryption_tag);
  return Buffer.concat([
    decipher.update(record.encrypted_private_key),
    decipher.final(),
  ]).toString('utf8');
}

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

function createSignatureZip(signature) {
  const name = Buffer.from('.signature.sig');
  const crc = crc32(signature);
  const local = Buffer.alloc(30 + name.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(signature.length, 18);
  local.writeUInt32LE(signature.length, 22);
  local.writeUInt16LE(name.length, 26);
  name.copy(local, 30);

  const central = Buffer.alloc(46 + name.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(signature.length, 20);
  central.writeUInt32LE(signature.length, 24);
  central.writeUInt16LE(name.length, 28);
  name.copy(central, 46);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(local.length + signature.length, 16);
  return Buffer.concat([local, signature, central, end]);
}

function validNamespace(value) {
  if (typeof value !== 'string' || !PACKAGE_ID.test(value)) {
    const error = new Error('Publisher and extension identifiers must use lowercase letters, digits, underscores, or hyphens.');
    error.status = 400;
    throw error;
  }
  return value;
}

function validateReviewDecision(decision, reason) {
  if (decision !== 'approve' && decision !== 'reject') {
    const error = new Error('Review decision must be approve or reject.');
    error.status = 400;
    throw error;
  }
  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) {
    const error = new Error('Review reason must be a string of no more than 1000 characters.');
    error.status = 400;
    throw error;
  }
  if (decision === 'reject' && !reason?.trim()) {
    const error = new Error('A rejection reason is required.');
    error.status = 400;
    throw error;
  }
  return reason?.trim() || null;
}

async function readArchiveManifest(packagePath) {
  return new Promise((resolve, reject) => {
    yauzl.open(packagePath, { lazyEntries: true, autoClose: true, decodeStrings: true }, (openError, zip) => {
      if (openError || !zip) return reject(openError || new Error('Could not open extension package.'));
      let manifest = null;
      let settled = false;
      let entryCount = 0;
      let uncompressedBytes = 0;
      const entries = new Set();
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        zip.close();
        if (error) reject(error);
        else resolve(value);
      };
      zip.on('error', (error) => finish(error));
      zip.on('entry', (entry) => {
        entryCount += 1;
        if (entryCount > 10000) return finish(new Error('Extension package contains too many archive entries.'));
        uncompressedBytes += entry.uncompressedSize;
        if (uncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
          return finish(new Error('Extension package expands beyond the 500 MB registry limit.'));
        }
        const normalized = entry.fileName.replace(/\\/g, '/');
        if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) ||
            normalized.split('/').some((part) => part === '..' || part === '.')) {
          return finish(new Error('Extension package contains an unsafe archive path.'));
        }
        const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
        if (mode === 0xa000) return finish(new Error('Extension package cannot contain symbolic links.'));
        if (normalized === 'extension/c2x-extension.json') {
          if (manifest) return finish(new Error('Extension package contains duplicate C2X manifests.'));
          if (entry.uncompressedSize > MAX_MANIFEST_BYTES) {
            return finish(new Error('C2X extension manifest is too large.'));
          }
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) return finish(streamError || new Error('Could not read C2X manifest.'));
            const chunks = [];
            let size = 0;
            stream.on('data', (chunk) => {
              size += chunk.length;
              if (size > MAX_MANIFEST_BYTES) {
                stream.destroy(new Error('C2X extension manifest is too large.'));
                return;
              }
              chunks.push(chunk);
            });
            stream.on('error', (error) => finish(error));
            stream.on('end', () => {
              try {
                manifest = validateNativeExtensionManifest(JSON.parse(Buffer.concat(chunks).toString('utf8')));
                zip.readEntry();
              } catch (error) {
                finish(error);
              }
            });
          });
          return;
        }
        entries.add(normalized);
        zip.readEntry();
      });
      zip.on('end', () => {
        if (!manifest) {
          finish(new Error('Package must contain extension/c2x-extension.json.'));
          return;
        }
        if (!entries.has(`extension/${manifest.main}`)) {
          finish(new Error(`Extension entry point extension/${manifest.main} is missing from the package.`));
          return;
        }
        finish(null, manifest);
      });
      zip.readEntry();
    });
  });
}

export class C2XRegistryService {
  constructor({
    queryImpl = query,
    poolProvider = getPool,
    storageDirectory = process.env.C2X_REGISTRY_STORAGE_DIR || DEFAULT_STORAGE_DIRECTORY,
    registryOrigin = process.env.C2X_REGISTRY_PUBLIC_ORIGIN,
  } = {}) {
    this.query = queryImpl;
    this.poolProvider = poolProvider;
    this.storageDirectory = path.resolve(storageDirectory);
    this.registryOrigin = registryOrigin?.replace(/\/+$/, '') || null;
  }

  publicOrigin(request) {
    const config = validateC2xRegistryConfig();
    if (config.enabled) return config.publicOrigin;
    if (this.registryOrigin) return this.registryOrigin;
    return `${request.protocol}://${request.get('host')}`;
  }

  async audit(actorUserId, namespace, action, target, details = {}, queryImpl = this.query) {
    await queryImpl(
      `INSERT INTO c2x_registry_audit (actor_user_id, namespace, action, target, details)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [actorUserId || null, namespace || null, action, target || null, JSON.stringify(details)],
    );
  }

  async transaction(operation) {
    const client = await this.poolProvider().connect();
    try {
      await client.query('BEGIN');
      const result = await operation((text, params) => client.query(text, params));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async registerPublisher(userId, { namespace, displayName }) {
    namespace = validNamespace(namespace);
    if (typeof displayName !== 'string' || !displayName.trim() || displayName.length > 120) {
      const error = new Error('Publisher displayName must be 1-120 characters.');
      error.status = 400;
      throw error;
    }
    const result = await this.transaction(async (run) => {
      const publisher = await run(
        `INSERT INTO c2x_publishers (namespace, owner_user_id, display_name)
         VALUES ($1, $2, $3)
         RETURNING namespace, display_name, verification_status, created_at`,
        [namespace, userId, displayName.trim()],
      );
      await this.audit(userId, namespace, 'publisher.register', namespace, {}, run);
      return publisher;
    });
    return result.rows[0];
  }

  async getPublisher(userId, namespace) {
    const result = await this.query(
      `SELECT namespace, display_name, verification_status, created_at, verified_at,
              reviewed_by, reviewed_at, rejection_reason
       FROM c2x_publishers WHERE namespace = $1 AND owner_user_id = $2`,
      [validNamespace(namespace), userId],
    );
    if (!result.rowCount) {
      const error = new Error('Publisher was not found or is not owned by this account.');
      error.status = 404;
      throw error;
    }
    return result.rows[0];
  }

  async listSigningKeys(userId, namespace) {
    namespace = validNamespace(namespace);
    await this.getPublisher(userId, namespace);
    const result = await this.query(
      `SELECT key_id, public_key_pem, status, created_at, revoked_at
       FROM c2x_signing_keys WHERE namespace = $1 ORDER BY created_at DESC`,
      [namespace],
    );
    return result.rows;
  }

  async getPublisherRelease(userId, namespace, name, version) {
    namespace = validNamespace(namespace);
    name = validNamespace(name);
    const result = await this.query(
      `SELECT v.namespace, v.name, v.version, v.sha256, v.package_size,
              v.approval_status, v.reviewed_by, v.reviewed_at, v.rejection_reason,
              v.created_at, p.verification_status, k.status AS signing_key_status
       FROM c2x_extension_versions v
       JOIN c2x_publishers p USING (namespace)
       JOIN c2x_signing_keys k ON k.key_id = v.signing_key_id
       WHERE v.namespace = $1 AND v.name = $2 AND v.version = $3
         AND p.owner_user_id = $4`,
      [namespace, name, version, userId],
    );
    if (!result.rowCount) {
      const error = new Error('Extension release was not found or is not owned by this account.');
      error.status = 404;
      throw error;
    }
    return result.rows[0];
  }

  async listPendingApprovals() {
    const [publishers, extensions] = await Promise.all([
      this.query(
        `SELECT p.namespace, p.display_name, p.created_at, u.id AS owner_user_id,
                u.email AS owner_email
         FROM c2x_publishers p JOIN users u ON u.id = p.owner_user_id
         WHERE p.verification_status = 'pending'
         ORDER BY p.created_at ASC LIMIT 500`,
      ),
      this.query(
        `SELECT v.namespace, v.name, v.version, v.description, v.c2x_api_version,
                v.dependencies, v.permissions, v.sha256, v.package_size, v.created_at,
                p.verification_status, k.status AS signing_key_status,
                u.id AS publisher_user_id, u.email AS publisher_email
         FROM c2x_extension_versions v
         JOIN c2x_publishers p USING (namespace)
         JOIN c2x_signing_keys k ON k.key_id = v.signing_key_id
         JOIN users u ON u.id = v.published_by
         WHERE v.approval_status = 'pending'
         ORDER BY v.created_at ASC LIMIT 500`,
      ),
    ]);
    return { publishers: publishers.rows, extensions: extensions.rows };
  }

  async createSigningKey(userId, namespace) {
    namespace = validNamespace(namespace);
    const owner = await this.query(
      'SELECT namespace FROM c2x_publishers WHERE namespace = $1 AND owner_user_id = $2',
      [namespace, userId],
    );
    if (!owner.rowCount) {
      const error = new Error('Publisher was not found or is not owned by this account.');
      error.status = 404;
      throw error;
    }
    const pair = crypto.generateKeyPairSync('ed25519');
    const publicKeyPem = pair.publicKey.export({ type: 'spki', format: 'pem' });
    const privateKeyPem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
    const encrypted = encryptPrivateKey(privateKeyPem);
    const keyId = crypto.randomUUID();
    await this.transaction(async (run) => {
      await run(
        `UPDATE c2x_signing_keys SET status = 'rotated'
         WHERE namespace = $1 AND status = 'active'`,
        [namespace],
      );
      await run(
        `INSERT INTO c2x_signing_keys
         (key_id, namespace, public_key_pem, encrypted_private_key, encryption_iv, encryption_tag)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [keyId, namespace, publicKeyPem, encrypted.encrypted, encrypted.iv, encrypted.tag],
      );
      await this.audit(userId, namespace, 'signing-key.rotate', keyId, {}, run);
    });
    return { keyId, publicKeyPem, status: 'active' };
  }

  async revokeSigningKey(userId, namespace, keyId) {
    namespace = validNamespace(namespace);
    const result = await this.transaction(async (run) => {
      const revoked = await run(
        `UPDATE c2x_signing_keys k SET status = 'revoked', revoked_at = CURRENT_TIMESTAMP
         FROM c2x_publishers p
         WHERE k.namespace = $1 AND k.key_id = $2 AND p.namespace = k.namespace
           AND p.owner_user_id = $3 AND k.status != 'revoked'
         RETURNING k.key_id`,
        [namespace, keyId, userId],
      );
      if (revoked.rowCount) await this.audit(userId, namespace, 'signing-key.revoke', keyId, {}, run);
      return revoked;
    });
    if (!result.rowCount) {
      const error = new Error('Active publisher signing key was not found.');
      error.status = 404;
      throw error;
    }
    return { keyId, status: 'revoked' };
  }

  async decidePublisher(namespace, actorUserId, decision, reason) {
    namespace = validNamespace(namespace);
    reason = validateReviewDecision(decision, reason);
    const approval = decision === 'approve';
    const result = await this.transaction(async (run) => {
      const reviewed = await run(
        `UPDATE c2x_publishers
         SET verified = $2, verification_status = $3,
             verified_at = CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE NULL END,
             reviewed_by = $4, reviewed_at = CURRENT_TIMESTAMP, rejection_reason = $5
         WHERE namespace = $1 AND verification_status = 'pending'
         RETURNING namespace, display_name, verified, verification_status,
                   verified_at, reviewed_by, reviewed_at, rejection_reason`,
        [namespace, approval, approval ? 'verified' : 'rejected', actorUserId, approval ? null : reason],
      );
      if (reviewed.rowCount) {
        await this.audit(actorUserId, namespace, `publisher.${decision}`, namespace, { reason }, run);
      }
      return reviewed;
    });
    if (!result.rowCount) {
      const error = new Error('Publisher was not found or is no longer pending review.');
      error.status = 409;
      throw error;
    }
    return result.rows[0];
  }

  async verifyReleaseSignature(release) {
    const target = path.resolve(this.storageDirectory, release.storage_key);
    if (!target.startsWith(`${this.storageDirectory}${path.sep}`)) {
      throw new Error('Stored registry package path is invalid.');
    }
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size !== Number(release.package_size)) {
      throw new Error('Stored package is missing or its size does not match the published release.');
    }
    const packageBytes = await fs.readFile(target);
    const actualHash = createHash('sha256').update(packageBytes).digest('hex');
    if (actualHash !== release.sha256) {
      throw new Error('Stored package checksum does not match the published release.');
    }
    const manifest = await readArchiveManifest(target);
    if (manifest.id !== `${release.namespace}.${release.name}` || manifest.version !== release.version) {
      throw new Error('Stored package manifest does not match its registry release identity.');
    }
    if (!crypto.verify(
      null,
      packageBytes,
      crypto.createPublicKey(release.public_key_pem),
      release.signature,
    )) {
      throw new Error('Stored package signature is invalid; the release cannot be approved.');
    }
  }

  async decideRelease(namespace, name, version, actorUserId, decision, reason) {
    namespace = validNamespace(namespace);
    name = validNamespace(name);
    if (!VERSION.test(version)) {
      const error = new Error('Extension version must be semantic versioning.');
      error.status = 400;
      throw error;
    }
    reason = validateReviewDecision(decision, reason);
    const releaseResult = await this.query(
      `SELECT v.*, p.verification_status, k.status AS key_status,
              k.public_key_pem
       FROM c2x_extension_versions v
       JOIN c2x_publishers p USING (namespace)
       JOIN c2x_signing_keys k ON k.key_id = v.signing_key_id
       WHERE v.namespace = $1 AND v.name = $2 AND v.version = $3`,
      [namespace, name, version],
    );
    const release = releaseResult.rows[0];
    if (!release || release.approval_status !== 'pending') {
      const error = new Error('Extension release was not found or is no longer pending review.');
      error.status = 409;
      throw error;
    }
    if (decision === 'approve') {
      if (release.verification_status !== 'verified') {
        const error = new Error('The publisher must be approved before its releases can be approved.');
        error.status = 409;
        throw error;
      }
      if (release.key_status === 'revoked') {
        const error = new Error('The release was signed with a revoked publisher key.');
        error.status = 409;
        throw error;
      }
      await this.verifyReleaseSignature(release);
    }
    const approval = decision === 'approve';
    const result = await this.transaction(async (run) => {
      const key = await run(
        `SELECT status FROM c2x_signing_keys
         WHERE key_id = $1 AND namespace = $2 FOR UPDATE`,
        [release.signing_key_id, namespace],
      );
      if (!key.rowCount || (approval && key.rows[0].status === 'revoked')) {
        const error = new Error('The release signing key was revoked during review.');
        error.status = 409;
        throw error;
      }
      const reviewed = await run(
        `UPDATE c2x_extension_versions v
         SET approval_status = $4, reviewed_by = $5, reviewed_at = CURRENT_TIMESTAMP,
             rejection_reason = $6
         FROM c2x_publishers p
         WHERE v.namespace = $1 AND v.name = $2 AND v.version = $3
           AND v.approval_status = 'pending' AND p.namespace = v.namespace
           AND p.verification_status = 'verified'
         RETURNING v.namespace, v.name, v.version, v.sha256, v.package_size,
                   v.approval_status, v.reviewed_by, v.reviewed_at, v.rejection_reason`,
        [namespace, name, version, approval ? 'approved' : 'rejected', actorUserId, approval ? null : reason],
      );
      if (reviewed.rowCount) {
        await this.audit(
          actorUserId,
          namespace,
          `extension.${decision}`,
          `${name}@${version}`,
          { reason, sha256: release.sha256 },
          run,
        );
      }
      return reviewed;
    });
    if (!result.rowCount) {
      const error = new Error('Extension release was not found or is no longer eligible for review.');
      error.status = 409;
      throw error;
    }
    return result.rows[0];
  }

  async getActiveKey(namespace) {
    const result = await this.query(
      `SELECT key_id, public_key_pem, encrypted_private_key, encryption_iv, encryption_tag
       FROM c2x_signing_keys WHERE namespace = $1 AND status = 'active'`,
      [namespace],
    );
    if (!result.rowCount) {
      const error = new Error('Publisher has no active signing key.');
      error.status = 409;
      throw error;
    }
    return result.rows[0];
  }

  async publishVersion(userId, namespace, name, version, request) {
    namespace = validNamespace(namespace);
    name = validNamespace(name);
    if (!VERSION.test(version)) {
      const error = new Error('Extension version must be semantic versioning.');
      error.status = 400;
      throw error;
    }
    const publisher = await this.query(
      `SELECT namespace FROM c2x_publishers
       WHERE namespace = $1 AND owner_user_id = $2 AND verification_status = 'verified'`,
      [namespace, userId],
    );
    if (!publisher.rowCount) {
      const error = new Error('A verified publisher account is required to publish packages.');
      error.status = 403;
      throw error;
    }
    const key = await this.getActiveKey(namespace);
    const directory = path.join(this.storageDirectory, namespace, name, version);
    await fs.mkdir(directory, { recursive: true, mode: 0o750 });
    const packagePath = path.join(directory, `${crypto.randomUUID()}.vsix`);
    const tempPath = path.join(directory, `.upload-${crypto.randomUUID()}`);
    const hash = createHash('sha256');
    let bytes = 0;
    let published = false;
    const meter = new Transform({
      transform(chunk, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > MAX_PACKAGE_BYTES) {
          callback(Object.assign(new Error('Extension package exceeds the 500 MB registry limit.'), { status: 413 }));
          return;
        }
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    try {
      await pipeline(request, meter, createWriteStream(tempPath, { flags: 'wx', mode: 0o640 }));
      if (!bytes) {
        const error = new Error('Uploaded extension package is empty.');
        error.status = 400;
        throw error;
      }
      const manifest = await readArchiveManifest(tempPath);
      if (manifest.id !== `${namespace}.${name}` || manifest.version !== version) {
        const error = new Error('Package manifest publisher, extension id, or version does not match the publish endpoint.');
        error.status = 400;
        throw error;
      }
      const checksum = hash.digest('hex');
      const privateKey = crypto.createPrivateKey(decryptPrivateKey(key));
      if (activeSignatureOperations >= MAX_CONCURRENT_SIGNATURES) {
        const error = new Error('Registry signing capacity is temporarily full. Retry the publish request.');
        error.status = 503;
        throw error;
      }
      let signature;
      activeSignatureOperations += 1;
      try {
        signature = crypto.sign(null, await fs.readFile(tempPath), privateKey);
      } finally {
        activeSignatureOperations -= 1;
      }
      await fs.rename(tempPath, packagePath);
      const storageKey = path.relative(this.storageDirectory, packagePath).split(path.sep).join('/');
      await this.transaction(async (run) => {
        const activeKey = await run(
          `SELECT key_id FROM c2x_signing_keys
           WHERE key_id = $1 AND namespace = $2 AND status = 'active' FOR UPDATE`,
          [key.key_id, namespace],
        );
        if (!activeKey.rowCount) {
          const error = new Error('Signing key was rotated or revoked during publishing. Retry with the active key.');
          error.status = 409;
          throw error;
        }
        await run(
          `INSERT INTO c2x_extensions (namespace, name, display_name, description)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (namespace, name) DO UPDATE SET
           display_name = EXCLUDED.display_name, description = EXCLUDED.description,
           updated_at = CURRENT_TIMESTAMP`,
          [namespace, name, manifest.name, manifest.description || ''],
        );
        await run(
          `INSERT INTO c2x_extension_versions
           (namespace, name, version, description, c2x_api_version, dependencies, permissions,
            sha256, package_size, storage_key, signing_key_id, signature, published_by, approval_status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'pending')`,
          [namespace, name, version, manifest.description || '', manifest.c2xApiVersion,
            manifest.dependencies, manifest.permissions, checksum, bytes, storageKey, key.key_id,
            signature, userId],
        );
        await this.audit(
          userId,
          namespace,
          'extension.submit-for-approval',
          `${name}@${version}`,
          { sha256: checksum, signingKeyId: key.key_id },
          run,
        );
      });
      published = true;
      return {
        id: `${namespace}.${name}`,
        version,
        sha256: checksum,
        packageSize: bytes,
        approvalStatus: 'pending',
      };
    } finally {
      await fs.rm(tempPath, { force: true });
      if (!published) await fs.rm(packagePath, { force: true });
    }
  }

  async getPublicKey(keyId) {
    const result = await this.query(
      `SELECT public_key_pem FROM c2x_signing_keys WHERE key_id = $1 AND status != 'revoked'`,
      [keyId],
    );
    return result.rows[0]?.public_key_pem || null;
  }

  async health() {
    const config = validateC2xRegistryConfig();
    if (!config.enabled) return { status: 'disabled', registry: 'c2x-native' };
    await this.query(
      `SELECT p.reviewed_by, p.reviewed_at, p.rejection_reason,
              v.approval_status, v.reviewed_by, v.reviewed_at, v.rejection_reason
       FROM c2x_publishers p CROSS JOIN c2x_extension_versions v
       LIMIT 0`,
    );
    await fs.mkdir(config.storageDirectory, { recursive: true });
    await fs.access(config.storageDirectory);
    return { status: 'ok', registry: 'c2x-native', configured: true };
  }

  async recordDownload(namespace, name, version) {
    await this.query(
      `UPDATE c2x_extension_versions SET download_count = download_count + 1
       WHERE namespace = $1 AND name = $2 AND version = $3`,
      [namespace, name, version],
    );
  }

  async getVersion(namespace, name, version) {
    const params = [validNamespace(namespace), validNamespace(name)];
    let versionClause = '';
    if (version && version !== 'latest') {
      params.push(version);
      versionClause = ' AND v.version = $3';
    } else {
      versionClause = ` AND v.version = (
        SELECT v2.version FROM c2x_extension_versions v2
        JOIN c2x_signing_keys k2 ON k2.key_id = v2.signing_key_id
        WHERE v2.namespace = v.namespace AND v2.name = v.name
          AND v2.approval_status = 'approved' AND k2.status != 'revoked'
        ORDER BY v2.created_at DESC LIMIT 1
      )`;
    }
    const result = await this.query(
      `SELECT v.*, e.display_name, e.categories, e.tags, e.repository_url,
              e.documentation_url, e.support_url, p.verified, k.public_key_pem,
              k.status AS key_status
       FROM c2x_extension_versions v
       JOIN c2x_extensions e USING (namespace, name)
       JOIN c2x_publishers p USING (namespace)
       JOIN c2x_signing_keys k ON k.key_id = v.signing_key_id
       WHERE v.namespace = $1 AND v.name = $2
         AND p.verification_status = 'verified'
         AND v.approval_status = 'approved' AND k.status != 'revoked'
         ${versionClause}`,
      params,
    );
    return result.rows[0] || null;
  }

  publicMetadata(version, request) {
    const origin = this.publicOrigin(request);
    const base = `${origin}/api`;
    const packageUrl = `${base}/registry/packages/${version.namespace}/${version.name}/${version.version}`;
    const extensionId = `${version.namespace}.${version.name}`;
    return {
      namespace: version.namespace,
      name: version.name,
      publisher: { name: version.namespace, verified: version.verified },
      displayName: version.display_name,
      description: version.description,
      version: version.version,
      c2xApiVersion: version.c2x_api_version,
      engines: version.engines,
      extensionDependencies: version.dependencies,
      permissions: version.permissions,
      categories: version.categories,
      tags: version.tags,
      verifiedPublisher: version.verified,
      approvalStatus: version.approval_status,
      downloadCount: Number(version.download_count),
      averageRating: null,
      ratingCount: null,
      timestamp: version.created_at,
      files: {
        download: packageUrl,
        sha256: version.sha256,
        signature: `${packageUrl}.sigzip`,
        publicKey: `${base}/-/public-key/${version.signing_key_id}`,
        size: Number(version.package_size),
        repository: version.repository_url,
        documentation: version.documentation_url,
        support: version.support_url,
      },
      id: extensionId,
    };
  }

  async search({ query: searchText = '', offset = 0, size = 30, sortBy = 'relevance', category = '' }, request) {
    if (!['relevance', 'downloadCount', 'timestamp', 'averageRating'].includes(sortBy)) {
      const error = new Error('Unsupported registry sort order.');
      error.status = 400;
      throw error;
    }
    const safeOffset = Math.max(0, Math.min(Number(offset) || 0, 100000));
    const safeSize = Math.max(1, Math.min(Number(size) || 30, 50));
    const search = `%${String(searchText).slice(0, 200).replace(/[\\%_]/g, '\\$&')}%`;
    const filters = [`(e.name ILIKE $1 OR e.display_name ILIKE $1 OR e.description ILIKE $1 OR e.namespace ILIKE $1)`];
    const params = [search];
    if (category) {
      params.push(String(category).slice(0, 100));
      filters.push(`$${params.length} = ANY(e.categories)`);
    }
    const where = filters.join(' AND ');
    const count = await this.query(
      `SELECT COUNT(*)::int AS total FROM c2x_extensions e
       JOIN c2x_publishers p USING (namespace)
       WHERE p.verification_status = 'verified' AND ${where}
         AND EXISTS (
           SELECT 1 FROM c2x_extension_versions v
           JOIN c2x_signing_keys k ON k.key_id = v.signing_key_id
           WHERE v.namespace = e.namespace AND v.name = e.name
             AND v.approval_status = 'approved' AND k.status != 'revoked'
         )`,
      params,
    );
    const order = sortBy === 'downloadCount'
      ? 'v.download_count DESC'
      : sortBy === 'timestamp'
        ? 'v.created_at DESC'
        : 'e.display_name ASC';
    const result = await this.query(
      `SELECT v.*, e.display_name, e.categories, e.tags, e.repository_url,
              e.documentation_url, e.support_url, p.verified, k.public_key_pem
       FROM c2x_extensions e
       JOIN c2x_publishers p USING (namespace)
       JOIN LATERAL (
         SELECT v.* FROM c2x_extension_versions v
         JOIN c2x_signing_keys release_key ON release_key.key_id = v.signing_key_id
         WHERE v.namespace = e.namespace AND v.name = e.name
           AND v.approval_status = 'approved' AND release_key.status != 'revoked'
         ORDER BY v.created_at DESC LIMIT 1
       ) v ON TRUE
       JOIN c2x_signing_keys k ON k.key_id = v.signing_key_id
       WHERE p.verification_status = 'verified' AND ${where}
       ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, safeSize, safeOffset],
    );
    return {
      totalSize: count.rows[0]?.total || 0,
      extensions: result.rows.map((row) => this.publicMetadata(row, request)),
    };
  }

  async getLatest(namespace, name, version, request) {
    const row = await this.getVersion(namespace, name, version);
    if (!row) return null;
    return this.publicMetadata(row, request);
  }

  async packageStream(namespace, name, version) {
    const row = await this.getVersion(namespace, name, version);
    if (!row || row.approval_status !== 'approved' || row.key_status === 'revoked') return null;
    const target = path.resolve(this.storageDirectory, row.storage_key);
    if (!target.startsWith(`${this.storageDirectory}${path.sep}`)) {
      throw new Error('Stored registry package path is invalid.');
    }
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size !== Number(row.package_size)) {
      throw new Error('Stored registry package is missing or has an invalid size.');
    }
    return { row, target };
  }

  async signatureArchive(row) {
    return createSignatureZip(row.signature);
  }
}

export {
  MAX_PACKAGE_BYTES,
  assertEncryptionKey,
  createSignatureZip,
  decryptPrivateKey,
  encryptPrivateKey,
  readArchiveManifest,
};
