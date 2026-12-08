const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const path = require('path');

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 10 * 1024 * 1024;

const sanitizeRemoteUrl = (value) => value.replace(/(https?:\/\/)[^/@\s]+(?::[^/@\s]*)?@/gi, '$1***@');

const parseStatus = (output) => {
  const records = output.split('\0').filter(Boolean);
  const files = [];

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const stagedStatus = record[0] || ' ';
    const unstagedStatus = record[1] || ' ';
    let filePath = record.slice(3);
    if (filePath.endsWith('/') || filePath.endsWith('\\')) {
      filePath = filePath.slice(0, -1);
    }
    let originalPath;

    if (stagedStatus === 'R' || stagedStatus === 'C' || unstagedStatus === 'R' || unstagedStatus === 'C') {
      originalPath = records[index + 1];
      if (originalPath && (originalPath.endsWith('/') || originalPath.endsWith('\\'))) {
        originalPath = originalPath.slice(0, -1);
      }
      index += 1;
    }

    files.push({
      path: filePath,
      originalPath,
      stagedStatus,
      unstagedStatus,
      status: `${stagedStatus}${unstagedStatus}`,
      untracked: (stagedStatus === '?' && unstagedStatus === '?') || stagedStatus === '?',
      staged: stagedStatus !== ' ' && stagedStatus !== '?',
      changed: unstagedStatus !== ' ' || stagedStatus === '?',
    });
  }

  return files;
};

const isConflict = (file) => /U/.test(file.status) || file.status === 'AA' || file.status === 'DD';

const resolveConflictMarkers = (content, choice) => {
  const lines = content.split(/\r?\n/);
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const trailingNewline = /(?:\r?\n)$/.test(content);
  const resolved = [];
  let foundConflict = false;
  let active = false;
  let section = '';
  let current = [];
  let incoming = [];

  for (const line of lines) {
    if (!active && line.startsWith('<<<<<<< ')) {
      active = true;
      foundConflict = true;
      section = 'current';
      current = [];
      incoming = [];
      continue;
    }
    if (active && line === '=======') {
      section = 'incoming';
      continue;
    }
    if (active && line.startsWith('>>>>>>> ')) {
      if (section !== 'incoming') throw new Error('Malformed merge conflict markers.');
      if (choice === 'current') resolved.push(...current);
      if (choice === 'incoming') resolved.push(...incoming);
      if (choice === 'both') resolved.push(...current, ...incoming);
      active = false;
      section = '';
      continue;
    }
    if (active) (section === 'current' ? current : incoming).push(line);
    else resolved.push(line);
  }

  if (active) throw new Error('The merge conflict is not fully marked.');
  if (!foundConflict) throw new Error('No merge conflict markers were found in this file.');
  return resolved.join(newline) + (trailingNewline ? newline : '');
};

class GitService {
  async run(cwd, args, options = {}) {
    try {
      const gitArgs = ['-c', 'core.longpaths=true', ...args];
      const result = await execFileAsync('git', gitArgs, {
        cwd,
        windowsHide: true,
        encoding: 'utf8',
        maxBuffer: MAX_BUFFER,
        timeout: options.timeout || 120000,
      });
      return {
        stdout: sanitizeRemoteUrl(result.stdout || ''),
        stderr: sanitizeRemoteUrl(result.stderr || ''),
        exitCode: 0,
      };
    } catch (error) {
      if (options.allowDiffExit && error.code === 1) {
        return {
          stdout: sanitizeRemoteUrl(error.stdout || ''),
          stderr: sanitizeRemoteUrl(error.stderr || ''),
          exitCode: 1,
        };
      }
      if (error.code === 'ENOENT') {
        const workingDirectoryExists = await fs.stat(cwd).then((stats) => stats.isDirectory(), () => false);
        if (!workingDirectoryExists) throw new Error('The Git working directory is unavailable.');
        throw new Error('Git was not found on this machine. Install Git and restart C2X.');
      }
      const message = sanitizeRemoteUrl(error.stderr || error.stdout || error.message || 'Git operation failed').trim();
      throw new Error(message);
    }
  }

  async resolveRepository(workspacePath, options = {}) {
    if (typeof workspacePath !== 'string' || !workspacePath.trim()) {
      throw new Error('Open a workspace before using Source Control.');
    }
    const workspace = path.resolve(workspacePath);
    const stats = await fs.stat(workspace).catch(() => null);
    if (!stats?.isDirectory()) throw new Error('The active workspace folder is unavailable.');

    try {
      const result = await this.run(workspace, ['rev-parse', '--show-toplevel'], options);
      return path.resolve(result.stdout.trim());
    } catch (error) {
      if (/not a git repository/i.test(error.message) || /fatal/i.test(error.message)) return null;
      throw error;
    }
  }

  async requireRepository(workspacePath) {
    const root = await this.resolveRepository(workspacePath);
    if (!root) throw new Error("This folder isn't a Git repository. Initialize a repository to use Source Control.");
    return root;
  }

  resolveFilePath(repositoryRoot, filePath) {
    if (typeof filePath !== 'string' || !filePath.trim() || path.isAbsolute(filePath)) {
      throw new Error('A repository-relative file path is required.');
    }
    const absolutePath = path.resolve(repositoryRoot, filePath);
    const relativePath = path.relative(repositoryRoot, absolutePath);
    if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
      throw new Error('The requested path is outside the repository.');
    }
    return { absolutePath, relativePath };
  }

  async getRemotes(repositoryRoot, options = {}) {
    const { stdout } = await this.run(repositoryRoot, ['remote', '-v'], options);
    const remotes = new Map();
    for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
      const match = line.match(/^(.+?)\s+(\S+)\s+\((fetch|push)\)$/);
      if (!match) continue;
      const [, name, url, direction] = match;
      if (!remotes.has(name)) remotes.set(name, { name, fetchUrl: '', pushUrl: '' });
      remotes.get(name)[direction === 'fetch' ? 'fetchUrl' : 'pushUrl'] = sanitizeRemoteUrl(url);
    }
    return [...remotes.values()];
  }

  async requireRemote(repositoryRoot, remote) {
    if (typeof remote !== 'string') {
      throw new Error('Select a valid Git remote.');
    }
    const normalizedRemote = remote.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(normalizedRemote)) {
      throw new Error('Select a valid Git remote.');
    }
    const remotes = await this.getRemotes(repositoryRoot);
    if (!remotes.some((item) => item.name.trim() === normalizedRemote)) {
      throw new Error(`Git remote "${normalizedRemote}" does not exist.`);
    }
    return normalizedRemote;
  }

  async status(workspacePath) {
    const statusOptions = { timeout: 30000 };
    const repositoryRoot = await this.resolveRepository(workspacePath, statusOptions);
    if (!repositoryRoot) {
      return { success: true, gitInstalled: true, isRepository: false, workspacePath: path.resolve(workspacePath), porcelain: '', files: [], remotes: [] };
    }

    const [statusResult, branchResult, remoteResult, upstreamResult] = await Promise.all([
      this.run(repositoryRoot, ['status', '--porcelain=v1', '-z', '-u'], statusOptions).catch((err) => {
        console.warn('[GitService] git status failed:', err.message);
        return { stdout: '' };
      }),
      this.run(repositoryRoot, ['branch', '--show-current'], statusOptions).catch(() => ({ stdout: '' })),
      this.getRemotes(repositoryRoot, statusOptions).catch(() => []),
      this.run(repositoryRoot, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], statusOptions).catch(() => ({ stdout: '' })),
    ]);

    let incoming = 0;
    let outgoing = 0;
    if (upstreamResult.stdout.trim()) {
      const counts = await this.run(repositoryRoot, ['rev-list', '--left-right', '--count', `${upstreamResult.stdout.trim()}...HEAD`], statusOptions).catch(() => ({ stdout: '' }));
      const [behind, ahead] = counts.stdout.trim().split(/\s+/).map((value) => Number(value) || 0);
      incoming = behind || 0;
      outgoing = ahead || 0;
    }

    const files = parseStatus(statusResult.stdout);
    const conflicts = files.filter(isConflict).map((file) => file.path);
    return {
      success: true,
      gitInstalled: true,
      isRepository: true,
      repositoryRoot,
      branch: (branchResult.stdout || '').trim() || '(no branch)',
      upstream: (upstreamResult.stdout || '').trim() || null,
      incoming,
      outgoing,
      changesCount: files.filter((file) => file.changed || file.staged).length,
      porcelain: statusResult.stdout,
      files,
      conflicts,
      remotes: remoteResult || [],
      lastChecked: Date.now(),
    };
  }

  async initialize(workspacePath) {
    const workspace = path.resolve(workspacePath);
    await this.run(workspace, ['init']);
    return this.status(workspace);
  }

  async stage(workspacePath, files) {
    const root = await this.requireRepository(workspacePath);
    if (!Array.isArray(files) || !files.length) throw new Error('Select at least one file to stage.');
    const safePaths = files.map((file) => this.resolveFilePath(root, file).relativePath);
    const result = await this.run(root, ['add', '--', ...safePaths]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async stageAll(workspacePath) {
    const root = await this.requireRepository(workspacePath);
    const result = await this.run(root, ['add', '-A']);
    return { success: true, output: result.stdout || result.stderr };
  }

  async unstage(workspacePath, file) {
    const root = await this.requireRepository(workspacePath);
    const safePath = this.resolveFilePath(root, file).relativePath;
    const result = await this.run(root, ['restore', '--staged', '--', safePath]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async unstageAll(workspacePath) {
    const root = await this.requireRepository(workspacePath);
    const result = await this.run(root, ['restore', '--staged', '.']);
    return { success: true, output: result.stdout || result.stderr };
  }

  async discard(workspacePath, file, confirmUntracked = false) {
    const root = await this.requireRepository(workspacePath);
    const { absolutePath, relativePath } = this.resolveFilePath(root, file);
    const current = await this.status(root);
    const entry = current.files.find((item) => item.path === relativePath);
    if (!entry) return { success: true, output: 'File has no changes.' };
    if (entry.untracked) {
      if (!confirmUntracked) return { success: false, confirmationRequired: true, untracked: true };
      const result = await this.run(root, ['clean', '-f', '-d', '--', relativePath]);
      return { success: true, output: result.stdout || result.stderr || `Removed untracked path ${relativePath}` };
    }
    const result = await this.run(root, ['restore', '--worktree', '--', relativePath]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async resolveConflict(workspacePath, file, choice) {
    const root = await this.requireRepository(workspacePath);
    if (!['current', 'incoming', 'both'].includes(choice)) throw new Error('Choose current, incoming, or both conflict changes.');
    const { absolutePath, relativePath } = this.resolveFilePath(root, file);
    const status = await this.status(root);
    if (!status.conflicts.includes(relativePath)) throw new Error('This file does not have an active Git conflict.');
    const content = await fs.readFile(absolutePath, 'utf8');
    const resolved = resolveConflictMarkers(content, choice);
    await fs.writeFile(absolutePath, resolved, 'utf8');
    const result = await this.run(root, ['add', '--', relativePath]);
    return { success: true, output: `${result.stdout || result.stderr || ''}Resolved and staged ${relativePath} (${choice}).`.trim() };
  }

  async diff(workspacePath, file, staged = false) {
    const root = await this.requireRepository(workspacePath);
    const { absolutePath, relativePath } = this.resolveFilePath(root, file);
    const status = await this.status(root);
    const entry = status.files.find((item) => item.path === relativePath);
    let result;
    if (entry?.untracked && !staged) {
      result = await this.run(root, ['diff', '--no-index', '--no-ext-diff', '--no-color', '--', process.platform === 'win32' ? 'NUL' : '/dev/null', relativePath], { allowDiffExit: true });
    } else {
      const args = ['diff', '--no-ext-diff', '--no-color'];
      if (staged) args.push('--cached');
      args.push('--', relativePath);
      result = await this.run(root, args);
    }

    const normalizedPath = relativePath.replace(/\\/g, '/');
    const oldRef = !staged && entry?.staged ? `:${normalizedPath}` : `HEAD:${normalizedPath}`;
    const oldContent = await this.run(root, ['show', oldRef]).then((blob) => blob.stdout).catch(() => '');
    const newContent = staged
      ? await this.run(root, ['show', `:${normalizedPath}`]).then((blob) => blob.stdout).catch(() => '')
      : await fs.readFile(absolutePath, 'utf8').catch(() => '');
    return { success: true, path: relativePath, staged, diff: result.stdout, oldContent, newContent };
  }

  async commit(workspacePath, message) {
    const root = await this.requireRepository(workspacePath);
    if (typeof message !== 'string' || !message.trim()) throw new Error('Enter a commit message.');
    const status = await this.status(root);
    if (!status.files.some((file) => file.staged)) throw new Error('Stage at least one change before committing.');
    const result = await this.run(root, ['commit', '-m', message.trim()]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async commitAll(workspacePath, message) {
    await this.stageAll(workspacePath);
    return this.commit(workspacePath, message);
  }

  async branches(workspacePath) {
    const root = await this.requireRepository(workspacePath);
    const result = await this.run(root, ['for-each-ref', '--format=%(refname:short)%09%(HEAD)%09%(upstream:short)%09%(objectname:short)', 'refs/heads']);
    return {
      success: true,
      branches: result.stdout.split(/\r?\n/).filter(Boolean).map((line) => {
        const [name, current, upstream, hash] = line.split('\t');
        return { name, current: current === '*', upstream: upstream || null, hash };
      }),
    };
  }

  async createBranch(workspacePath, name) {
    const root = await this.requireRepository(workspacePath);
    if (typeof name !== 'string' || !name.trim() || name.trim().startsWith('-')) throw new Error('Enter a valid branch name.');
    await this.run(root, ['check-ref-format', '--branch', name.trim()]);
    const result = await this.run(root, ['switch', '-c', name.trim()]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async renameBranch(workspacePath, oldName, newName) {
    const root = await this.requireRepository(workspacePath);
    if (!oldName || oldName.startsWith('-') || !newName?.trim() || newName.trim().startsWith('-')) throw new Error('Enter a valid branch name.');
    await this.run(root, ['check-ref-format', '--branch', oldName]);
    await this.run(root, ['check-ref-format', '--branch', newName.trim()]);
    const result = await this.run(root, ['branch', '-m', oldName, newName.trim()]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async switchBranch(workspacePath, name, confirmDirty = false) {
    const root = await this.requireRepository(workspacePath);
    if (typeof name !== 'string' || !name.trim() || name.trim().startsWith('-')) throw new Error('Select a valid branch.');
    await this.run(root, ['check-ref-format', '--branch', name.trim()]);
    const status = await this.status(root);
    if (status.changesCount && !confirmDirty) return { success: false, confirmationRequired: true };
    const result = await this.run(root, ['switch', '--', name.trim()]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async deleteBranch(workspacePath, name, force = false) {
    const root = await this.requireRepository(workspacePath);
    if (typeof name !== 'string' || !name.trim() || name.trim().startsWith('-')) throw new Error('Select a valid branch.');
    await this.run(root, ['check-ref-format', '--branch', name.trim()]);
    const current = (await this.run(root, ['branch', '--show-current'])).stdout.trim();
    if (name === current) throw new Error('Cannot delete the currently checked out branch.');
    const result = await this.run(root, ['branch', force ? '-D' : '-d', '--', name.trim()]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async fetch(workspacePath, remote) {
    const root = await this.requireRepository(workspacePath);
    const normalizedRemote = remote ? await this.requireRemote(root, remote) : null;
    const result = await this.run(root, ['fetch', ...(normalizedRemote ? [normalizedRemote] : [])]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async pull(workspacePath, options = {}) {
    const root = await this.requireRepository(workspacePath);
    const remote = options.remote ? await this.requireRemote(root, options.remote) : null;
    const branch = typeof options.branch === 'string' ? options.branch.trim() : '';
    const status = await this.status(root);
    if (status.changesCount && !options.confirmDirty) return { success: false, confirmationRequired: true };
    const result = await this.run(root, ['pull', ...(remote ? [remote] : []), ...(branch ? [branch] : [])]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async push(workspacePath, remote = 'origin') {
    const root = await this.requireRepository(workspacePath);
    const remotes = await this.getRemotes(root);
    if (!remotes.length) throw new Error('No Git remotes configured. Add a remote before pushing.');
    const targetRemote = remotes.some((r) => r.name === remote) ? remote : remotes[0].name;
    const branch = (await this.run(root, ['branch', '--show-current'])).stdout.trim();
    if (!branch) throw new Error('Checkout a branch before pushing.');
    const upstream = await this.run(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']).catch(() => ({ stdout: '' }));
    const args = upstream.stdout.trim() ? ['push', targetRemote] : ['push', '--set-upstream', targetRemote, branch];
    const result = await this.run(root, args);
    return { success: true, output: result.stdout || result.stderr || 'Push completed successfully.' };
  }

  async sync(workspacePath, options = {}) {
    const root = await this.requireRepository(workspacePath);
    const status = await this.status(root);
    if (status.changesCount && !options.confirmDirty) return { success: false, confirmationRequired: true };
    const branch = status.branch;
    if (branch === '(no branch)') throw new Error('Checkout a branch before syncing.');
    const remote = await this.requireRemote(root, options.remote || 'origin');
    const fetchResult = await this.run(root, ['fetch', remote]);
    const pullResult = await this.run(root, ['pull', remote, branch]);
    const pushResult = await this.push(root, remote);
    return { success: true, output: [fetchResult.stdout, pullResult.stdout, pushResult.output].filter(Boolean).join('\n') };
  }

  async addRemote(workspacePath, name, url) {
    const root = await this.requireRepository(workspacePath);
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(normalizedName) || !url?.trim() || url.trim().startsWith('-')) throw new Error('Enter a valid remote name and repository URL.');
    const result = await this.run(root, ['remote', 'add', normalizedName, url.trim()]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async removeRemote(workspacePath, name) {
    const root = await this.requireRepository(workspacePath);
    const normalizedName = await this.requireRemote(root, name);
    const result = await this.run(root, ['remote', 'remove', normalizedName]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async renameRemote(workspacePath, oldName, newName) {
    const root = await this.requireRepository(workspacePath);
    const normalizedOldName = await this.requireRemote(root, oldName);
    const normalizedNewName = typeof newName === 'string' ? newName.trim() : '';
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(normalizedNewName)) throw new Error('Enter a valid remote name.');
    const result = await this.run(root, ['remote', 'rename', normalizedOldName, normalizedNewName]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async setRemoteUrl(workspacePath, name, url) {
    const root = await this.requireRepository(workspacePath);
    const normalizedName = await this.requireRemote(root, name);
    const normalizedUrl = typeof url === 'string' ? url.trim() : '';
    if (!normalizedUrl || normalizedUrl.startsWith('-')) {
      throw new Error('Enter a valid repository URL.');
    }
    const result = await this.run(root, ['remote', 'set-url', normalizedName, normalizedUrl]);
    return { success: true, output: result.stdout || result.stderr };
  }

  async history(workspacePath, limit = 50) {
    const root = await this.requireRepository(workspacePath);
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const result = await this.run(root, ['log', `-${safeLimit}`, '--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s']);
    const commits = [];
    for (const line of result.stdout.split(/\r?\n/).filter(Boolean)) {
      const [hash, shortHash, author, date, message] = line.split('\x1f');
      commits.push({ hash, shortHash, author, date, message });
    }
    return { success: true, commits };
  }

  async commitDetails(workspacePath, hash) {
    const root = await this.requireRepository(workspacePath);
    if (typeof hash !== 'string' || !/^[0-9a-f]{7,40}$/i.test(hash)) throw new Error('Invalid commit hash.');
    const [metadata, changed] = await Promise.all([
      this.run(root, ['show', '-s', '--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s', hash]),
      this.run(root, ['diff-tree', '--root', '--no-commit-id', '--name-status', '-r', '-M', hash]),
    ]);
    const [fullHash, shortHash, author, date, message] = metadata.stdout.trim().split('\x1f');
    const files = changed.stdout.split(/\r?\n/).filter(Boolean).map((line) => {
      const [status, firstPath, secondPath] = line.split('\t');
      return status?.startsWith('R') || status?.startsWith('C')
        ? { status, originalPath: firstPath, path: secondPath }
        : { status, path: firstPath };
    });
    return { success: true, commit: { hash: fullHash, shortHash, author, date, message }, files };
  }

  async fileHistory(workspacePath, file, limit = 50) {
    const root = await this.requireRepository(workspacePath);
    const { relativePath } = this.resolveFilePath(root, file);
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const result = await this.run(root, ['log', '--follow', `-${safeLimit}`, '--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s', '--', relativePath]);
    const commits = result.stdout.split(/\r?\n/).filter(Boolean).map((line) => {
      const [hash, shortHash, author, date, message] = line.split('\x1f');
      return { hash, shortHash, author, date, message };
    });
    return { success: true, path: relativePath, commits };
  }

  async commitFileDiff(workspacePath, hash, file) {
    const root = await this.requireRepository(workspacePath);
    if (typeof hash !== 'string' || !/^[0-9a-f]{7,40}$/i.test(hash)) throw new Error('Invalid commit hash.');
    const { relativePath } = this.resolveFilePath(root, file);
    const normalizedPath = relativePath.replace(/\\/g, '/');
    const result = await this.run(root, ['show', '--format=', '--no-ext-diff', '--no-color', hash, '--', relativePath]);
    const oldContent = await this.run(root, ['show', `${hash}^:${normalizedPath}`]).then((blob) => blob.stdout).catch(() => '');
    const newContent = await this.run(root, ['show', `${hash}:${normalizedPath}`]).then((blob) => blob.stdout).catch(() => '');
    return { success: true, path: relativePath, diff: result.stdout, oldContent, newContent };
  }

  async graph(workspacePath, limit = 100) {
    const root = await this.requireRepository(workspacePath);
    const safeLimit = Math.max(1, Math.min(300, Number(limit) || 100));
    const result = await this.run(root, ['log', '--all', '--graph', '--decorate', '--oneline', `-${safeLimit}`]);
    return { success: true, output: result.stdout };
  }

  async blame(workspacePath, file) {
    const root = await this.requireRepository(workspacePath);
    const { relativePath } = this.resolveFilePath(root, file);
    const result = await this.run(root, ['blame', '--', relativePath]);
    return { success: true, output: result.stdout };
  }
}

module.exports = { GitService };