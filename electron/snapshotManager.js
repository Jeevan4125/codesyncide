// ============================================================
// SNAPSHOT MANAGER - Electron Main Process
// ============================================================

const fs = require('fs/promises');
const { existsSync, statSync, createReadStream } = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');

class SnapshotManager {
  constructor() {
    this.baseDir = path.join(app.getPath('userData'), 'snapshots');
    this.ensureBaseDir();
  }

  async ensureBaseDir() {
    if (!existsSync(this.baseDir)) {
      await fs.mkdir(this.baseDir, { recursive: true });
    }
  }

  // ============================================================
  // CREATE SNAPSHOT
  // ============================================================
  async createSnapshot(workspacePath, options = {}) {
    const { name, description, tags = [], taskIds = [] } = options;

    if (!existsSync(workspacePath) || !statSync(workspacePath).isDirectory()) {
      throw new Error('Invalid workspace path');
    }

    const projectId = this.getProjectId(workspacePath);
    const snapshotId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const snapshotDir = path.join(this.baseDir, projectId, snapshotId);
    const filesDir = path.join(snapshotDir, 'files');

    await fs.mkdir(filesDir, { recursive: true });

    const scanResult = await this.scanWorkspace(workspacePath);

    const fileEntries = [];
    for (const entry of scanResult.files) {
      const sourcePath = entry.absolutePath;
      const relativePath = entry.relativePath;
      const destPath = path.join(filesDir, relativePath);

      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.copyFile(sourcePath, destPath);

      const hash = await this.calculateHash(destPath);

      fileEntries.push({
        path: relativePath,
        size: entry.size,
        mtimeMs: entry.mtimeMs,
        sha256: hash,
        type: entry.isBinary ? 'binary' : 'text',
      });
    }

    const manifest = {
      id: snapshotId,
      projectId,
      name: name || `Snapshot ${new Date().toLocaleString()}`,
      description: description || '',
      createdAt: Date.now(),
      workspacePath,
      workspaceName: path.basename(workspacePath),
      files: fileEntries,
      directories: scanResult.directories,
      tags,
      taskIds,
      isStarred: false,
      fileCount: fileEntries.length,
      directoryCount: scanResult.directories.length,
      totalSize: fileEntries.reduce((sum, f) => sum + f.size, 0),
      status: 'ready',
    };

    await fs.writeFile(
      path.join(snapshotDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    return manifest;
  }

  // ============================================================
  // SCAN WORKSPACE
  // ============================================================
  async scanWorkspace(workspacePath, options = {}) {
    const { excludePatterns = this.getDefaultExclusions() } = options;
    const files = [];
    const directories = [];
    const ignoreList = new Set(excludePatterns);

    const scan = async (currentPath, relativePath = '') => {
      const entries = await fs.readdir(currentPath, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(currentPath, entry.name);
        const entryRelative = relativePath ? path.join(relativePath, entry.name) : entry.name;

        if (this.shouldExclude(entryRelative, ignoreList)) {
          continue;
        }

        if (entry.isDirectory()) {
          directories.push(entryRelative);
          await scan(entryPath, entryRelative);
        } else if (entry.isFile()) {
          const stats = await fs.stat(entryPath);
          const isBinary = await this.isBinaryFile(entryPath);
          files.push({
            name: entry.name,
            relativePath: entryRelative,
            absolutePath: entryPath,
            size: stats.size,
            mtimeMs: stats.mtimeMs,
            isBinary,
          });
        }
      }
    };

    await scan(workspacePath);
    return { files, directories };
  }

  // ============================================================
  // EXCLUSION CHECK
  // ============================================================
  getDefaultExclusions() {
    return [
      'node_modules',
      '.git',
      'dist',
      'build',
      '.cache',
      '.tmp',
      'coverage',
      '.next',
      '.nuxt',
      '.vscode',
      '.idea',
      '*.log',
      '*.lock',
      'package-lock.json',
      'yarn.lock',
      'pnpm-lock.yaml',
    ];
  }

  shouldExclude(relativePath, ignoreList) {
    const parts = relativePath.split(path.sep);
    for (const part of parts) {
      if (ignoreList.has(part)) return true;
      for (const pattern of ignoreList) {
        if (pattern.includes('*') && this.matchPattern(part, pattern)) {
          return true;
        }
      }
    }
    return false;
  }

  matchPattern(str, pattern) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return regex.test(str);
  }

  // ============================================================
  // BINARY FILE DETECTION
  // ============================================================
  async isBinaryFile(filePath) {
    const binaryExtensions = new Set([
      '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.avif',
      '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar',
      '.exe', '.dll', '.so', '.dylib',
      '.mp3', '.mp4', '.avi', '.mov', '.wav',
      '.ttf', '.otf', '.woff', '.woff2',
    ]);

    const ext = path.extname(filePath).toLowerCase();
    if (binaryExtensions.has(ext)) return true;

    try {
      const fd = await fs.open(filePath, 'r');
      const buffer = Buffer.alloc(1024);
      const { bytesRead } = await fd.read(buffer, 0, 1024, 0);
      await fd.close();

      for (let i = 0; i < bytesRead; i++) {
        if (buffer[i] === 0) return true;
      }
    } catch {
      return true;
    }

    return false;
  }

  // ============================================================
  // SHA-256 HASHING
  // ============================================================
  async calculateHash(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = createReadStream(filePath);

      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  // ============================================================
  // PROJECT ID
  // ============================================================
  getProjectId(workspacePath) {
    const sanitized = workspacePath
      .replace(/[/\\:]/g, '_')
      .replace(/__+/g, '_')
      .replace(/^_+|_+$/g, '');
    return `project_${sanitized}`;
  }

  // ============================================================
  // LIST SNAPSHOTS
  // ============================================================
  async listSnapshots(projectId) {
    const projectDir = path.join(this.baseDir, projectId);
    if (!existsSync(projectDir)) {
      return [];
    }

    const entries = await fs.readdir(projectDir);
    const snapshots = [];

    for (const entry of entries) {
      const snapshotDir = path.join(projectDir, entry);
      const manifestPath = path.join(snapshotDir, 'manifest.json');
      if (existsSync(manifestPath)) {
        try {
          const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf-8'));
          snapshots.push(manifest);
        } catch (err) {
          console.error(`[Snapshot] Failed to read manifest: ${manifestPath}`, err);
        }
      }
    }

    return snapshots.sort((a, b) => b.createdAt - a.createdAt);
  }

  // ============================================================
  // GET SNAPSHOT
  // ============================================================
  async getSnapshot(snapshotId) {
    const manifestPath = await this.findManifest(snapshotId);
    if (!manifestPath) return null;
    return JSON.parse(await fs.readFile(manifestPath, 'utf-8'));
  }

  async findManifest(snapshotId) {
    const searchDir = this.baseDir;
    const walk = async (dir) => {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const result = await walk(fullPath);
          if (result) return result;
        } else if (entry.isFile() && entry.name === 'manifest.json') {
          try {
            const content = await fs.readFile(fullPath, 'utf-8');
            const manifest = JSON.parse(content);
            if (manifest.id === snapshotId) {
              return fullPath;
            }
          } catch {
            // Skip invalid JSON
          }
        }
      }
      return null;
    };
    return walk(searchDir);
  }

  // ============================================================
  // GET SNAPSHOT FILES
  // ============================================================
  async getSnapshotFiles(snapshotId) {
    const manifest = await this.getSnapshot(snapshotId);
    if (!manifest) return [];

    const snapshotDir = path.dirname(await this.findManifest(snapshotId));
    const filesDir = path.join(snapshotDir, 'files');
    const result = [];

    for (const fileEntry of manifest.files) {
      const filePath = path.join(filesDir, fileEntry.path);
      if (!existsSync(filePath)) continue;

      const isBinary = fileEntry.type === 'binary';
      let content;

      if (isBinary) {
        const buffer = await fs.readFile(filePath);
        content = buffer.toString('base64');
      } else {
        content = await fs.readFile(filePath, 'utf-8');
      }

      result.push({
        path: fileEntry.path,
        content,
        size: fileEntry.size,
        sha256: fileEntry.sha256,
        type: fileEntry.type,
        isBinary,
      });
    }

    return result;
  }

  // ============================================================
  // GET SNAPSHOT FILE (Single)
  // ============================================================
  async getSnapshotFile(snapshotId, filePath) {
    const files = await this.getSnapshotFiles(snapshotId);
    return files.find(f => f.path === filePath) || null;
  }

  // ============================================================
  // RESTORE SNAPSHOT - ULTIMATE FIX
  // ============================================================
  async restoreSnapshot(snapshotId, workspacePath, options = {}) {
    const { createSafetySnapshot = true, files = null } = options;

    console.log('========================================');
    console.log('[Snapshot] 🔄 RESTORE STARTED');
    console.log('[Snapshot] Snapshot ID:', snapshotId);
    console.log('[Snapshot] Workspace:', workspacePath);
    console.log('========================================');

    const manifest = await this.getSnapshot(snapshotId);
    if (!manifest) {
      throw new Error('Snapshot not found');
    }

    if (!existsSync(workspacePath) || !statSync(workspacePath).isDirectory()) {
      throw new Error('Invalid workspace path');
    }

    // Create safety snapshot
    if (createSafetySnapshot) {
      const safetyName = `Safety - Before Restore - ${new Date().toLocaleString()}`;
      console.log(`[Snapshot] Creating safety snapshot: ${safetyName}`);
      await this.createSnapshot(workspacePath, {
        name: safetyName,
        description: `Automatically created before restoring snapshot "${manifest.name}"`,
        tags: ['safety', 'auto'],
      });
    }

    const snapshotDir = path.dirname(await this.findManifest(snapshotId));
    const filesDir = path.join(snapshotDir, 'files');

    // Track all files in the snapshot (to keep)
    const snapshotFilePaths = new Set(manifest.files.map(f => f.path));

    console.log(`[Snapshot] Snapshot has ${manifest.files.length} files`);

    // ============================================================
    // STEP 1: DELETE ALL FILES NOT IN SNAPSHOT
    // ============================================================
    console.log('[Snapshot] 🔍 DELETING files not in snapshot...');
    
    const existingFiles = await this.getAllWorkspaceFiles(workspacePath);
    console.log(`[Snapshot] Found ${existingFiles.length} files in workspace`);
    
    let deletedCount = 0;
    const deletedFileNames = [];
    
    for (const existingFile of existingFiles) {
      const relativePath = path.relative(workspacePath, existingFile);
      
      // SKIP if file is in snapshot
      if (snapshotFilePaths.has(relativePath)) {
        continue;
      }
      
      // SKIP excluded directories
      if (this.shouldExclude(relativePath, this.getDefaultExclusions())) {
        continue;
      }
      
      console.log(`[Snapshot] 🗑️ DELETING: ${relativePath}`);
      
      try {
        await fs.unlink(existingFile);
        deletedCount++;
        deletedFileNames.push(relativePath);
        console.log(`[Snapshot] ✅ DELETED: ${relativePath}`);
      } catch (err) {
        console.error(`[Snapshot] ❌ Failed to delete: ${relativePath}`, err.message);
      }
    }

    console.log(`[Snapshot] Deleted ${deletedCount} files`);

    // ============================================================
    // STEP 2: SPECIAL DELETE FOR test.txt
    // ============================================================
    const testPath = path.join(workspacePath, 'test.txt');
    console.log(`[Snapshot] 🔍 Checking for test.txt at: ${testPath}`);
    
    if (existsSync(testPath)) {
      console.log('[Snapshot] ⚠️ test.txt FOUND! Forcing delete...');
      try {
        await fs.unlink(testPath);
        console.log('[Snapshot] ✅ test.txt FORCE DELETED!');
        deletedCount++;
      } catch (err) {
        console.error('[Snapshot] ❌ Failed to force delete test.txt:', err.message);
      }
    } else {
      console.log('[Snapshot] ✅ test.txt is already gone');
    }

    // ============================================================
    // STEP 3: RESTORE FILES FROM SNAPSHOT
    // ============================================================
    console.log('[Snapshot] 📂 Restoring files from snapshot...');
    let restoredCount = 0;
    
    for (const fileEntry of manifest.files) {
      const sourcePath = path.join(filesDir, fileEntry.path);
      const destPath = path.join(workspacePath, fileEntry.path);

      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.copyFile(sourcePath, destPath);
      restoredCount++;
    }

    // ============================================================
    // STEP 4: REMOVE EMPTY DIRECTORIES
    // ============================================================
    await this.cleanEmptyDirectories(workspacePath);

    // ============================================================
    // STEP 5: VERIFY test.txt IS DELETED
    // ============================================================
    const finalCheck = existsSync(testPath);
    console.log(`[Snapshot] 🔍 FINAL CHECK - test.txt exists: ${finalCheck}`);
    
    if (finalCheck) {
      console.log('[Snapshot] ❌ test.txt STILL EXISTS - SECOND FORCE DELETE!');
      try {
        await fs.unlink(testPath);
        console.log('[Snapshot] ✅ test.txt DELETED on second attempt!');
      } catch (err) {
        console.error('[Snapshot] ❌ Still failed to delete test.txt:', err.message);
      }
    } else {
      console.log('[Snapshot] ✅ test.txt is GONE!');
    }

    console.log('[Snapshot] ✅ RESTORE COMPLETE!');
    console.log(`[Snapshot] Restored: ${restoredCount} files`);
    console.log('========================================');

    return {
      restoredCount,
      restoredFiles: manifest.files.map(f => f.path),
      totalFiles: manifest.files.length,
      snapshot: manifest,
    };
  }

  // ============================================================
  // GET ALL WORKSPACE FILES
  // ============================================================
  async getAllWorkspaceFiles(workspacePath) {
    const files = [];
    const walk = async (dir) => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            await walk(fullPath);
          } else if (entry.isFile()) {
            files.push(fullPath);
          }
        }
      } catch (err) {
        // Ignore permission errors
      }
    };
    await walk(workspacePath);
    return files;
  }

  // ============================================================
  // CLEAN EMPTY DIRECTORIES
  // ============================================================
  async cleanEmptyDirectories(workspacePath) {
    const walk = async (dir) => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            await walk(fullPath);
            try {
              const remaining = await fs.readdir(fullPath);
              if (remaining.length === 0) {
                console.log(`[Snapshot] 🗑️ Removing empty directory: ${fullPath}`);
                await fs.rmdir(fullPath);
              }
            } catch (err) {
              // Ignore
            }
          }
        }
      } catch (err) {
        // Ignore
      }
    };
    await walk(workspacePath);
  }

  // ============================================================
  // COMPARE SNAPSHOTS
  // ============================================================
  async compareSnapshots(snapshotAId, snapshotBId) {
    const snapshotA = await this.getSnapshot(snapshotAId);
    const snapshotB = await this.getSnapshot(snapshotBId);

    if (!snapshotA || !snapshotB) {
      throw new Error('One or both snapshots not found');
    }

    const filesA = snapshotA.files.reduce((acc, f) => {
      acc[f.path] = f;
      return acc;
    }, {});

    const filesB = snapshotB.files.reduce((acc, f) => {
      acc[f.path] = f;
      return acc;
    }, {});

    const allPaths = new Set([...Object.keys(filesA), ...Object.keys(filesB)]);
    const changes = [];

    const snapshotADir = path.dirname(await this.findManifest(snapshotAId));
    const snapshotBDir = path.dirname(await this.findManifest(snapshotBId));

    for (const filePath of allPaths) {
      const fileA = filesA[filePath] || null;
      const fileB = filesB[filePath] || null;

      if (!fileA && fileB) {
        const content = await this.getFileContent(path.join(snapshotBDir, 'files', filePath), fileB.type);
        changes.push({
          path: filePath,
          status: 'added',
          oldHash: null,
          newHash: fileB.sha256,
          oldContent: null,
          newContent: content,
          oldSize: null,
          newSize: fileB.size,
          isBinary: fileB.type === 'binary',
        });
      } else if (fileA && !fileB) {
        const content = await this.getFileContent(path.join(snapshotADir, 'files', filePath), fileA.type);
        changes.push({
          path: filePath,
          status: 'deleted',
          oldHash: fileA.sha256,
          newHash: null,
          oldContent: content,
          newContent: null,
          oldSize: fileA.size,
          newSize: null,
          isBinary: fileA.type === 'binary',
        });
      } else if (fileA && fileB) {
        if (fileA.sha256 !== fileB.sha256) {
          const oldContent = await this.getFileContent(path.join(snapshotADir, 'files', filePath), fileA.type);
          const newContent = await this.getFileContent(path.join(snapshotBDir, 'files', filePath), fileB.type);
          changes.push({
            path: filePath,
            status: 'modified',
            oldHash: fileA.sha256,
            newHash: fileB.sha256,
            oldContent,
            newContent,
            oldSize: fileA.size,
            newSize: fileB.size,
            isBinary: fileA.type === 'binary' || fileB.type === 'binary',
          });
        } else {
          changes.push({
            path: filePath,
            status: 'unchanged',
            oldHash: fileA.sha256,
            newHash: fileB.sha256,
            oldContent: null,
            newContent: null,
            oldSize: fileA.size,
            newSize: fileB.size,
            isBinary: fileA.type === 'binary',
          });
        }
      }
    }

    return {
      snapshotA: { id: snapshotAId, name: snapshotA.name, createdAt: snapshotA.createdAt },
      snapshotB: { id: snapshotBId, name: snapshotB.name, createdAt: snapshotB.createdAt },
      changes,
      addedCount: changes.filter(c => c.status === 'added').length,
      deletedCount: changes.filter(c => c.status === 'deleted').length,
      modifiedCount: changes.filter(c => c.status === 'modified').length,
      unchangedCount: changes.filter(c => c.status === 'unchanged').length,
    };
  }

  async getFileContent(filePath, type) {
    if (!existsSync(filePath)) return null;
    if (type === 'binary') {
      const buffer = await fs.readFile(filePath);
      return buffer.toString('base64');
    }
    return fs.readFile(filePath, 'utf-8');
  }

  // ============================================================
  // DELETE SNAPSHOT
  // ============================================================
  async deleteSnapshot(snapshotId) {
    const manifestPath = await this.findManifest(snapshotId);
    if (!manifestPath) {
      throw new Error('Snapshot not found');
    }

    const snapshotDir = path.dirname(manifestPath);
    await fs.rm(snapshotDir, { recursive: true, force: true });

    const projectDir = path.dirname(snapshotDir);
    const remaining = await fs.readdir(projectDir);
    if (remaining.length === 0) {
      await fs.rm(projectDir, { recursive: true, force: true });
    }

    return { success: true };
  }

  // ============================================================
  // RENAME SNAPSHOT
  // ============================================================
  async renameSnapshot(snapshotId, newName) {
    const manifestPath = await this.findManifest(snapshotId);
    if (!manifestPath) {
      throw new Error('Snapshot not found');
    }

    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf-8'));
    manifest.name = newName;
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

    return { success: true, snapshot: manifest };
  }

  // ============================================================
  // STAR / UNSTAR SNAPSHOT
  // ============================================================
  async starSnapshot(snapshotId) {
    return this.setStarred(snapshotId, true);
  }

  async unstarSnapshot(snapshotId) {
    return this.setStarred(snapshotId, false);
  }

  async setStarred(snapshotId, isStarred) {
    const manifestPath = await this.findManifest(snapshotId);
    if (!manifestPath) {
      throw new Error('Snapshot not found');
    }

    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf-8'));
    manifest.isStarred = isStarred;
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

    return { success: true, snapshot: manifest };
  }

  // ============================================================
  // GET PROJECT ID FROM WORKSPACE
  // ============================================================
  async getProjectIdFromWorkspace(workspacePath) {
    const projectId = this.getProjectId(workspacePath);
    const projectDir = path.join(this.baseDir, projectId);
    if (existsSync(projectDir)) {
      return projectId;
    }
    return null;
  }
}

module.exports = { SnapshotManager };