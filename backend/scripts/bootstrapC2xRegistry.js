import { createC2xRegistrySecrets, validateC2xRegistryConfig } from '../src/modules/c2x-registry/registryConfig.js';

if (process.env.C2X_REGISTRY_KEY_ENCRYPTION_KEY || process.env.C2X_REGISTRY_ADMIN_TOKEN) {
  throw new Error('Refusing to overwrite registry secrets already present in the environment.');
}
if (!process.env.C2X_REGISTRY_PUBLIC_ORIGIN) {
  throw new Error('Set C2X_REGISTRY_PUBLIC_ORIGIN to the real HTTPS origin before generating registry secrets.');
}

const secrets = createC2xRegistrySecrets();
const config = validateC2xRegistryConfig({
  ...process.env,
  C2X_REGISTRY_ENABLED: 'true',
  C2X_REGISTRY_KEY_ENCRYPTION_KEY: secrets.C2X_REGISTRY_KEY_ENCRYPTION_KEY,
  C2X_REGISTRY_ADMIN_TOKEN: secrets.C2X_REGISTRY_ADMIN_TOKEN,
});

console.log('# Store both values in your deployment secret manager; do not commit them.');
console.log(`C2X_REGISTRY_KEY_ENCRYPTION_KEY=${secrets.C2X_REGISTRY_KEY_ENCRYPTION_KEY}`);
console.log(`C2X_REGISTRY_ADMIN_TOKEN=${secrets.C2X_REGISTRY_ADMIN_TOKEN}`);
console.log(`C2X_REGISTRY_PUBLIC_ORIGIN=${config.publicOrigin}`);
console.log('Set C2X_REGISTRY_ENABLED=true after installing the secrets and HTTPS origin.');
