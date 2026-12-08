import dotenv from 'dotenv';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pkg from 'pg';

dotenv.config();
const { Pool } = pkg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be set before running the C2X Registry migration.');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const filename = fileURLToPath(import.meta.url);
const migrationDirectory = path.resolve(path.dirname(filename), '..', 'migrations');

try {
  for (const migrationName of ['004_c2x_extension_registry.sql', '005_c2x_registry_approvals.sql']) {
    const migrationPath = path.join(migrationDirectory, migrationName);
    await pool.query(await fs.readFile(migrationPath, 'utf8'));
    console.log(`Applied ${migrationName}.`);
  }
} finally {
  await pool.end();
}
