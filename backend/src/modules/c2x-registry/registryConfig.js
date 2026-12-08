import crypto from 'node:crypto';
import path from 'node:path';

const KEY_BYTES = 32;
const MIN_ADMIN_TOKEN_BYTES = 32;

function configurationError(message) {
  const error = new Error(message);
  error.code = 'C2X_REGISTRY_CONFIGURATION_ERROR';
  return error;
}

export function validateC2xRegistryConfig(env = process.env) {
  const enabled = env.C2X_REGISTRY_ENABLED === 'true';
  const production = env.NODE_ENV === 'production';
  const anyRegistrySetting = [
    env.C2X_REGISTRY_KEY_ENCRYPTION_KEY,
    env.C2X_REGISTRY_ADMIN_TOKEN,
    env.C2X_REGISTRY_ADMIN_USER_IDS,
    env.C2X_REGISTRY_PUBLIC_ORIGIN,
  ].some(Boolean);

  if (production && !enabled) {
    throw configurationError('C2X_REGISTRY_ENABLED=true is required in production.');
  }
  if (!enabled && !anyRegistrySetting) {
    return { enabled: false };
  }

  const encodedKey = env.C2X_REGISTRY_KEY_ENCRYPTION_KEY;
  if (!encodedKey) {
    throw configurationError('C2X_REGISTRY_KEY_ENCRYPTION_KEY must be configured.');
  }
  const encryptionKey = Buffer.from(encodedKey, 'base64');
  if (encryptionKey.length !== KEY_BYTES || encryptionKey.toString('base64') !== encodedKey) {
    throw configurationError('C2X_REGISTRY_KEY_ENCRYPTION_KEY must be canonical base64 for exactly 32 random bytes.');
  }

  const adminToken = env.C2X_REGISTRY_ADMIN_TOKEN;
  if (typeof adminToken !== 'string' || Buffer.byteLength(adminToken, 'utf8') < MIN_ADMIN_TOKEN_BYTES) {
    throw configurationError('C2X_REGISTRY_ADMIN_TOKEN must contain at least 32 random bytes.');
  }
  const adminUserIds = String(env.C2X_REGISTRY_ADMIN_USER_IDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => Number(value));
  if (!adminUserIds.length || adminUserIds.some((id) => !Number.isSafeInteger(id) || id < 1) ||
      new Set(adminUserIds).size !== adminUserIds.length) {
    throw configurationError('C2X_REGISTRY_ADMIN_USER_IDS must be a comma-separated list of unique positive user IDs.');
  }

  let publicOrigin;
  try {
    publicOrigin = new URL(env.C2X_REGISTRY_PUBLIC_ORIGIN);
  } catch {
    throw configurationError('C2X_REGISTRY_PUBLIC_ORIGIN must be an absolute HTTPS origin.');
  }
  if (publicOrigin.protocol !== 'https:' || publicOrigin.username || publicOrigin.password ||
      publicOrigin.pathname !== '/' || publicOrigin.search || publicOrigin.hash) {
    throw configurationError('C2X_REGISTRY_PUBLIC_ORIGIN must be an HTTPS origin without credentials, path, query, or fragment.');
  }

  return {
    enabled: true,
    publicOrigin: publicOrigin.origin,
    storageDirectory: path.resolve(env.C2X_REGISTRY_STORAGE_DIR || path.resolve('registry-packages')),
    adminUserIds,
    adminToken,
  };
}

export function createC2xRegistrySecrets() {
  return {
    C2X_REGISTRY_KEY_ENCRYPTION_KEY: cryptoRandomBase64(KEY_BYTES),
    C2X_REGISTRY_ADMIN_TOKEN: cryptoRandomBase64(48),
  };
}

function cryptoRandomBase64(bytes) {
  return crypto.randomBytes(bytes).toString('base64');
}

export const C2X_REGISTRY_MIN_ADMIN_TOKEN_BYTES = MIN_ADMIN_TOKEN_BYTES;
