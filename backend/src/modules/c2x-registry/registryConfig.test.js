import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createC2xRegistrySecrets,
  validateC2xRegistryConfig,
} from './registryConfig.js';

const validConfig = () => ({
  NODE_ENV: 'production',
  C2X_REGISTRY_ENABLED: 'true',
  C2X_REGISTRY_PUBLIC_ORIGIN: 'https://extensions.example.org',
  C2X_REGISTRY_ADMIN_USER_IDS: '1,2',
  C2X_REGISTRY_STORAGE_DIR: 'registry-packages',
  C2X_REGISTRY_KEY_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  C2X_REGISTRY_ADMIN_TOKEN: Buffer.alloc(48, 2).toString('base64'),
});

test('registry deployment requires HTTPS origin and strong cryptographic secrets', () => {
  assert.throws(() => validateC2xRegistryConfig({ NODE_ENV: 'production' }), /C2X_REGISTRY_ENABLED/);
  assert.throws(() => validateC2xRegistryConfig({
    ...validConfig(),
    C2X_REGISTRY_PUBLIC_ORIGIN: 'http://extensions.example.org',
  }), /HTTPS origin/);
  assert.throws(() => validateC2xRegistryConfig({
    ...validConfig(),
    C2X_REGISTRY_KEY_ENCRYPTION_KEY: 'too-short',
  }), /32 random bytes/);
  assert.throws(() => validateC2xRegistryConfig({
    ...validConfig(),
    C2X_REGISTRY_ADMIN_TOKEN: 'short',
  }), /at least 32 random bytes/);
  assert.throws(() => validateC2xRegistryConfig({
    ...validConfig(),
    C2X_REGISTRY_ADMIN_USER_IDS: '1,not-a-user',
  }), /comma-separated list/);
  assert.throws(() => validateC2xRegistryConfig({
    ...validConfig(),
    C2X_REGISTRY_PUBLIC_ORIGIN: 'https://user:pass@extensions.example.org/path',
  }), /without credentials, path/);
});

test('registry bootstrap generates independent cryptographically strong secrets', () => {
  const first = createC2xRegistrySecrets();
  const second = createC2xRegistrySecrets();
  assert.equal(Buffer.from(first.C2X_REGISTRY_KEY_ENCRYPTION_KEY, 'base64').length, 32);
  assert.equal(Buffer.from(first.C2X_REGISTRY_ADMIN_TOKEN, 'base64').length, 48);
  assert.notEqual(first.C2X_REGISTRY_KEY_ENCRYPTION_KEY, second.C2X_REGISTRY_KEY_ENCRYPTION_KEY);
  assert.notEqual(first.C2X_REGISTRY_ADMIN_TOKEN, second.C2X_REGISTRY_ADMIN_TOKEN);
});
