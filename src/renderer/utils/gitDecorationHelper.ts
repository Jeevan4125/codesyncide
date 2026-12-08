// src/renderer/utils/gitDecorationHelper.ts

import type { GitStatusResult, GitStatusFile } from '../electron.d';
import type { FileItem } from '../components/ide/FileExplorer';

export interface GitDecoration {
  code: 'M' | 'A' | 'D' | 'R' | 'U' | 'C' | 'I';
  color: string;
  label: string;
  priority: number;
  isFolder?: boolean;
  stagedStatus?: string;
  unstagedStatus?: string;
  gitFile?: GitStatusFile;
}

export const normalizePath = (p: string): string => {
  if (!p) return '';
  const clean = p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean;
};

const getPriority = (code: string) => {
  switch (code) {
    case 'C': return 7;
    case 'M': return 6;
    case 'R': return 5;
    case 'A': return 4;
    case 'D': return 3;
    case 'U': return 2;
    case 'I': return 1;
    default: return 0;
  }
};

const getColor = (code: string) => {
  switch (code) {
    case 'C': return '#f14c4c'; // Conflict Red
    case 'M': return '#e2c08d'; // Modified Yellow/Amber
    case 'R': return '#4ec9b0'; // Renamed Teal
    case 'A': return '#73c991'; // Added Green
    case 'D': return '#f14c4c'; // Deleted Red
    case 'U': return '#73c991'; // Untracked Green
    case 'I': return '#8c8c8c'; // Ignored Grey
    default: return '#cccccc';
  }
};

const getFileLabel = (code: string) => {
  switch (code) {
    case 'C': return 'C — Merge Conflict';
    case 'M': return 'M — Modified';
    case 'R': return 'R — Renamed';
    case 'A': return 'A — Added';
    case 'D': return 'D — Deleted';
    case 'U': return 'U — Untracked';
    case 'I': return 'I — Ignored';
    default: return '';
  }
};

const getFolderLabel = (code: string) => {
  switch (code) {
    case 'C': return 'Contains conflicted files';
    case 'M': return 'Contains modified files';
    case 'R': return 'Contains renamed files';
    case 'A': return 'Contains added files';
    case 'D': return 'Contains deleted files';
    case 'U': return 'Contains untracked files';
    case 'I': return 'Contains ignored files';
    default: return 'Contains Git changes';
  }
};

export function buildGitDecorationMap(
  gitStatus: GitStatusResult | null,
  workspacePath: string | null
): Map<string, GitDecoration> {
  const map = new Map<string, GitDecoration>();
  if (!gitStatus || !gitStatus.isRepository || !gitStatus.files || !gitStatus.files.length) {
    return map;
  }

  const repoRoot = normalizePath(gitStatus.repositoryRoot || workspacePath || '');

  const conflictsSet = new Set(
    (gitStatus.conflicts || []).map((c) => normalizePath(c))
  );

  for (let index = 0; index < gitStatus.files.length; index += 1) {
    const f = gitStatus.files[index];
    const relPath = normalizePath(f.path);
    if (!relPath) continue;

    let code: 'C' | 'M' | 'R' | 'A' | 'D' | 'U' | 'I' = 'M';

    if (conflictsSet.has(relPath) || /U/.test(f.status) || f.status === 'AA' || f.status === 'DD') {
      code = 'C';
    } else if (f.untracked || f.status === '??' || f.status?.startsWith('?')) {
      code = 'U';
    } else if (f.status === '!!') {
      code = 'I';
    } else if (f.stagedStatus === 'R' || f.unstagedStatus === 'R') {
      code = 'R';
    } else if (f.stagedStatus === 'A' || f.unstagedStatus === 'A') {
      code = 'A';
    } else if (f.stagedStatus === 'D' || f.unstagedStatus === 'D') {
      code = 'D';
    } else if (f.stagedStatus === 'M' || f.unstagedStatus === 'M' || f.stagedStatus === 'T' || f.unstagedStatus === 'T') {
      code = 'M';
    }

    const priority = getPriority(code);
    const color = getColor(code);
    const fileDecoration: GitDecoration = {
      code,
      color,
      label: getFileLabel(code),
      priority,
      isFolder: false,
      stagedStatus: f.stagedStatus,
      unstagedStatus: f.unstagedStatus,
      gitFile: f,
    };

    map.set(relPath, fileDecoration);
    if (repoRoot) {
      const absPath = normalizePath(`${repoRoot}/${f.path}`);
      map.set(absPath, fileDecoration);
    }

    // Propagate folder decorations up parent directories
    const segments = relPath.split('/').filter(Boolean);
    let currentRel = '';
    for (let i = 0; i < segments.length - 1; i += 1) {
      currentRel = currentRel ? `${currentRel}/${segments[i]}` : segments[i];
      const folderAbsPath = repoRoot ? normalizePath(`${repoRoot}/${currentRel}`) : null;

      const existingRel = map.get(currentRel);
      if (!existingRel || priority > existingRel.priority) {
        const folderDecoration: GitDecoration = {
          code,
          color,
          label: getFolderLabel(code),
          priority,
          isFolder: true,
        };
        map.set(currentRel, folderDecoration);
        if (folderAbsPath) {
          map.set(folderAbsPath, folderDecoration);
        }
      }
    }
  }

  return map;
}

export function getGitDecorationForItem(
  item: FileItem,
  gitDecorationMap: Map<string, GitDecoration>,
  repoRootPath?: string | null
): GitDecoration | null {
  if (!gitDecorationMap || gitDecorationMap.size === 0) return null;

  const normPath = normalizePath(item.path || '');
  const normId = normalizePath(item.id || '');

  let dec = gitDecorationMap.get(normPath) || gitDecorationMap.get(normId);
  if (dec) return dec;

  let relPath = '';
  if (repoRootPath) {
    const repoRoot = normalizePath(repoRootPath);
    if (normPath.startsWith(repoRoot + '/')) {
      relPath = normPath.slice(repoRoot.length + 1);
      dec = gitDecorationMap.get(relPath);
      if (dec) return dec;
    } else if (normId.startsWith(repoRoot + '/')) {
      relPath = normId.slice(repoRoot.length + 1);
      dec = gitDecorationMap.get(relPath);
      if (dec) return dec;
    }
  }

  // Inherit Untracked ('U') or Ignored ('I') status from parent folders
  const pathToSearch = normPath || (repoRootPath && relPath ? `${normalizePath(repoRootPath)}/${relPath}` : '');
  if (pathToSearch) {
    const segments = pathToSearch.split('/').filter(Boolean);
    let parentPath = '';
    for (let i = 0; i < segments.length - 1; i += 1) {
      parentPath = parentPath ? `${parentPath}/${segments[i]}` : segments[i];
      const parentDec = gitDecorationMap.get(parentPath);
      if (parentDec && (parentDec.code === 'U' || parentDec.code === 'I')) {
        return {
          code: parentDec.code,
          color: parentDec.color,
          label: parentDec.code === 'U' ? (item.type === 'folder' ? 'Contains untracked files' : 'U — Untracked') : (item.type === 'folder' ? 'Contains ignored files' : 'I — Ignored'),
          priority: parentDec.priority,
          isFolder: item.type === 'folder',
        };
      }
    }
  }

  return null;
}

export function injectDeletedGitNodes(
  files: FileItem[],
  gitStatus: GitStatusResult | null,
  workspacePath: string | null
): FileItem[] {
  if (!gitStatus || !gitStatus.isRepository || !gitStatus.files || !gitStatus.files.length) {
    return files;
  }

  const deletedFiles = gitStatus.files.filter(
    (f) => f.stagedStatus === 'D' || f.unstagedStatus === 'D'
  );
  if (!deletedFiles.length) return files;

  const rawRoot = gitStatus.repositoryRoot || workspacePath || '';
  const repoRoot = rawRoot.replace(/\\/g, '/').replace(/\/+$/, '');

  const cloneTree = (items: FileItem[]): FileItem[] =>
    items.map((item) => ({
      ...item,
      children: item.children ? cloneTree(item.children) : undefined,
    }));

  const rootItems = cloneTree(files);

  const existingPaths = new Set<string>();
  const collectPaths = (items: FileItem[]) => {
    for (const item of items) {
      if (item.path) existingPaths.add(normalizePath(item.path));
      if (item.children) collectPaths(item.children);
    }
  };
  collectPaths(rootItems);

  for (const df of deletedFiles) {
    const relPath = df.path.replace(/\\/g, '/');
    const absPath = repoRoot ? `${repoRoot}/${relPath}` : relPath;
    const normAbsPath = normalizePath(absPath);

    if (existingPaths.has(normAbsPath)) continue;

    const parts = relPath.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) continue;

    let currentLevel = rootItems;
    let currentFolderPath = repoRoot;

    for (const folderName of parts) {
      currentFolderPath = `${currentFolderPath}/${folderName}`;
      const normFolder = normalizePath(currentFolderPath);

      let foundFolder = currentLevel.find(
        (n) => n.type === 'folder' && (normalizePath(n.path || '') === normFolder || n.name.toLowerCase() === folderName.toLowerCase())
      );

      if (!foundFolder) {
        foundFolder = {
          id: `git-del-folder-${normFolder}`,
          name: folderName,
          type: 'folder',
          path: currentFolderPath,
          children: [],
        };
        currentLevel.push(foundFolder);
        existingPaths.add(normFolder);
      }

      if (!foundFolder.children) foundFolder.children = [];
      currentLevel = foundFolder.children;
    }

    const deletedNode: FileItem = {
      id: absPath,
      name: fileName,
      type: 'file',
      path: absPath,
    };
    currentLevel.push(deletedNode);
    existingPaths.add(normAbsPath);
  }

  return rootItems;
}
