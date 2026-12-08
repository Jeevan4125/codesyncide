import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createProject,
  initializeProject,
  packageProject,
  readManifest,
  validatePackageArchive,
} from '../bin/c2x.js';

test('create and init produce manifests accepted by the canonical C2X SDK validator', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-cli-create-'));
  try {
    const created = await createProject('hello-tools', path.join(directory, 'created'), 'acme');
    const manifest = await readManifest(path.join(created.projectDirectory, 'extension'));
    assert.equal(manifest.id, 'acme.hello-tools');
    const initialized = await initializeProject(path.join(directory, 'initialized'), {
      name: 'workspace-tools',
      publisher: 'contoso',
    });
    assert.equal(initialized.extensionId, 'contoso.workspace-tools');
    await assert.rejects(initializeProject(initialized.projectDirectory), /already exists/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('package creates a real C2X archive with a validated manifest and entry point', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-cli-package-'));
  try {
    const project = await createProject('package-test', path.join(directory, 'project'), 'acme');
    const result = await packageProject(project.projectDirectory);
    assert.equal(result.manifest.id, 'acme.package-test');
    assert.equal(path.extname(result.packagePath), '.c2x');
    await validatePackageArchive(result.packagePath, result.manifest.id, result.manifest.version);
    assert.ok(result.packageSize > 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('CLI tests execute the generated extension against the C2X API contract', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-cli-test-'));
  try {
    const project = await createProject('test-runner', path.join(directory, 'project'), 'acme');
    const { runCli } = await import('../bin/c2x.js');
    await runCli(['test', project.projectDirectory]);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
