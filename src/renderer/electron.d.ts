// electron.d.ts
// ===========================
// COMPLETE TYPE DEFINITIONS
// ===========================

export interface FSResult {
  success: boolean;
  error?: string;
}

export interface FileTreeNode {
  id: string;
  name: string;
  type: 'file' | 'folder';
  path: string;
  children?: FileTreeNode[];
}

export interface RecentFile {
  id: string;
  name: string;
  path: string;
}

export interface CloneResult {
  success: boolean;
  tree?: FileTreeNode;
  path?: string;
  repoName?: string;
  error?: string;
  output?: string;
}

export interface UpdateResult {
  success: boolean;
  updateAvailable?: boolean;
  version?: string;
  error?: string;
}

// ===== WORKSPACE FILE TYPES =====
export interface WorkspaceFolderRef {
  path: string;
  name?: string;
}

export interface WorkspaceFileData {
  folders: WorkspaceFolderRef[];
  settings?: Record<string, any>;
}

export interface WorkspaceReadResult {
  success: boolean;
  data?: WorkspaceFileData;
  path?: string;
  error?: string;
}

// ===== PREVIEW SERVER TYPES =====
export interface PreviewStatus {
  state: 'starting' | 'running' | 'stopped' | 'error';
  url: string | null;
  port: number | null;
  workspaceRoot: string | null;
  error?: string;
}

export interface PreviewReloadMessage {
  type: 'reload' | 'css-update' | 'full-reload';
  filePath?: string;
  timestamp: number;
}

export interface PreviewApi {
  serveDirectory: (directory: string) => Promise<{ success: boolean; url?: string; error?: string }>;
  start: (workspaceRoot: string, filePath?: string, content?: string) => Promise<PreviewStatus>;
  stop: () => Promise<void>;
  getStatus: () => Promise<PreviewStatus>;
  setFileOverride: (filePath: string, content: string) => Promise<void>;
  clearFileOverride: (filePath: string) => Promise<void>;
  onReload: (callback: (data: PreviewReloadMessage) => void) => () => void;
}

// ===== SNAPSHOT TYPES =====
export interface SnapshotFileEntry {
  path: string;
  size: number;
  mtimeMs: number;
  sha256: string;
  type: 'text' | 'binary';
}

export interface CodeSyncSnapshot {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  createdAt: number;
  fileCount: number;
  changedFileCount: number;
  taskIds?: string[];
  tags?: string[];
  isStarred: boolean;
  status: 'creating' | 'ready' | 'failed' | 'restoring';
  changes: SnapshotFileChange[];
  workspacePath?: string;
  workspaceName?: string;
  directoryCount?: number;
  totalSize?: number;
  files?: SnapshotFileEntry[];
  directories?: string[];
  metadata?: {
    branch?: string;
    commitHash?: string;
  };
}

export interface SnapshotFileChange {
  path: string;
  name: string;
  status: 'added' | 'modified' | 'deleted' | 'unchanged';
  size?: number;
}

export interface SnapshotFileContent {
  path: string;
  content: string;
  size: number;
  sha256: string;
  type: 'text' | 'binary';
  isBinary: boolean;
}

export interface SnapshotCompareResult {
  snapshotA: {
    id: string;
    name: string;
    createdAt: number;
  };
  snapshotB: {
    id: string;
    name: string;
    createdAt: number;
  };
  changedFiles: SnapshotFileChange[];
  addedFiles: SnapshotFileChange[];
  deletedFiles: SnapshotFileChange[];
  modifiedFiles: SnapshotFileChange[];
  fileDiffs: Array<{
    path: string;
    name: string;
    oldContent: string | null;
    newContent: string | null;
    status: 'added' | 'modified' | 'deleted' | 'unchanged';
  }>;
}

export interface SnapshotFilter {
  search?: string;
  starred?: boolean;
  hasTasks?: boolean;
  tag?: string;
  date?: 'today' | 'week' | 'month';
}

export type SnapshotSortField = 'createdAt' | 'name' | 'fileCount' | 'size';
export type SnapshotSortOrder = 'asc' | 'desc';

// ===== SNAPSHOT API =====
export interface SnapshotApi {
  create: (
    workspacePath: string,
    options: {
      name: string;
      description?: string;
      tags?: string[];
      taskIds?: string[];
    }
  ) => Promise<{ success: boolean; snapshot: CodeSyncSnapshot }>;

  list: (
    projectId: string
  ) => Promise<{ success: boolean; snapshots: CodeSyncSnapshot[] }>;

  get: (
    snapshotId: string
  ) => Promise<{ success: boolean; snapshot: CodeSyncSnapshot }>;

  getFiles: (
    snapshotId: string
  ) => Promise<{ success: boolean; files: SnapshotFileContent[] }>;

  getFile: (
    snapshotId: string,
    filePath: string
  ) => Promise<{ success: boolean; file: SnapshotFileContent }>;

  restore: (
    snapshotId: string,
    workspacePath: string,
    options?: {
      files?: string[];
      createSafetySnapshot?: boolean;
    }
  ) => Promise<{
    success: boolean;
    restoredCount: number;
    restoredFiles: string[];
    totalFiles: number;
    snapshot: CodeSyncSnapshot;
  }>;

  compare: (
    snapshotAId: string,
    snapshotBId: string
  ) => Promise<{
    success: boolean;
    snapshotA: { id: string; name: string; createdAt: number };
    snapshotB: { id: string; name: string; createdAt: number };
    changes: any[];
    addedCount: number;
    deletedCount: number;
    modifiedCount: number;
    unchangedCount: number;
  }>;

  delete: (snapshotId: string) => Promise<{ success: boolean }>;

  rename: (
    snapshotId: string,
    newName: string
  ) => Promise<{ success: boolean; snapshot: CodeSyncSnapshot }>;

  star: (
    snapshotId: string
  ) => Promise<{ success: boolean; snapshot: CodeSyncSnapshot }>;

  unstar: (
    snapshotId: string
  ) => Promise<{ success: boolean; snapshot: CodeSyncSnapshot }>;

  getProjectId: (
    workspacePath: string
  ) => Promise<{ success: boolean; projectId: string | null }>;
}

// ============================================================
// ELECTRON API - COMPLETE
// ============================================================
export interface ElectronAPI {
  // Window control methods
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizeChange: (callback: (isMaximized: boolean) => void) => () => void;

  minimizeWindow: () => void;
  maximizeWindow: () => void;
  closeWindow: () => void;

  // Window background
  setWindowBackgroundColor: (hexColor: string) => Promise<{ success: boolean; error?: string }>;

  // ===== New window / close current window =====
  openNewWindow: (folderPath?: string | null) => void;
  closeCurrentWindow: () => void;
  onOpenFolderPath: (callback: (folderPath: string) => void) => () => void;

  // Store methods for authentication
  getStore: (key: string) => Promise<any>;
  setStore: (key: string, value: any) => Promise<void>;
  deleteStore: (key: string) => Promise<void>;

  onEmailVerified: (callback: () => void) => () => void;

  // Shortcut methods
  onShortcut: (callback: (action: string) => void) => () => void;
  removeShortcutListener: () => void;

  // Clone progress
  onCloneProgress: (callback: (data: string) => void) => () => void;

  // Filesystem methods
  openFolderDialog: () => Promise<string | null>;
  saveFileDialog: (defaultName?: string) => Promise<string | null>;
  readTree: (folderPath: string) => Promise<FSResult & { tree?: FileTreeNode }>;
  readFile: (filePath: string) => Promise<FSResult & { content?: string }>;
  writeFile: (filePath: string, content: string) => Promise<FSResult>;
  createFile: (parentPath: string, name: string) => Promise<FSResult & { path?: string }>;
  createFolder: (parentPath: string, name: string) => Promise<FSResult & { path?: string }>;
  deletePath: (targetPath: string) => Promise<FSResult>;
  renamePath: (targetPath: string, newName: string) => Promise<FSResult & { path?: string }>;
  movePath: (sourcePath: string, destFolderPath: string) => Promise<FSResult & { path?: string }>;
  duplicatePath: (targetPath: string) => Promise<FSResult & { path?: string }>;
  copyPathToClipboard: (targetPath: string) => Promise<FSResult>;
  copyRelativePathToClipboard: (targetPath: string, rootPath?: string) => Promise<FSResult>;
  revealInExplorer: (targetPath: string) => Promise<FSResult>;
  openWithDefaultApp: (targetPath: string) => Promise<FSResult>;
  openInTerminal: (folderPath: string) => Promise<FSResult>;

  // Recent Files
  getRecentFiles: () => Promise<RecentFile[]>;
  clearRecentFiles: () => Promise<boolean>;

  // GitHub Clone
  cloneRepository: (repoUrl: string, targetPath: string) => Promise<CloneResult>;

  // Filesystem methods (image)
  readImage: (filePath: string) => Promise<{
    success: boolean;
    data?: string;
    mimeType?: string;
    size?: number;
    fileName?: string;
    error?: string;
  }>;

  // ===== Workspace files =====
  openWorkspaceFileDialog: () => Promise<string | null>;
  readWorkspaceFile: (filePath: string) => Promise<WorkspaceReadResult>;
  saveWorkspaceFileDialog: (defaultName?: string) => Promise<string | null>;
  writeWorkspaceFile: (filePath: string, data: WorkspaceFileData) => Promise<FSResult>;

  // Prettier config discovery (read-only)
  prettierFileExists: (targetPath: string) => Promise<boolean>;
  prettierReadFileSafe: (
    targetPath: string
  ) => Promise<{ success: boolean; content?: string; error?: string }>;
  prettierParentDir: (targetPath: string) => Promise<string | null>;

  // ===== Developer Tools =====
  openDevTools: () => void;
  toggleDevTools: () => void;

  checkForUpdates: () => Promise<UpdateResult>;

  // Exit app
  exitApp: () => void;

  // ===== PREVIEW API =====
  preview: PreviewApi;

  // ===== SNAPSHOT API =====
  snapshot: SnapshotApi;

  // ===== SESSION API =====
  sessionSave: (sessionData: any) => Promise<{ success: boolean; error?: string }>;
  sessionLoad: () => Promise<any>;
  sessionClear: () => Promise<{ success: boolean; error?: string }>;

  // ===== WORKSPACE API =====
  workspace: {
    set: (path: string) => Promise<{ success: boolean; error?: string }>;
    get: () => Promise<{ success: boolean; path: string | null }>;
    clear: () => Promise<{ success: boolean; error?: string }>;
  };

  // ===== TERMINAL API =====
  terminal: {
    listPorts: () => Promise<{
      success: boolean;
      ports: Array<{
        address: string;
        port: number;
        pid: number;
        process: string;
        url: string;
      }>;
      error?: string;
    }>;
    killPortProcess: (pid: number) => Promise<{ success: boolean; error?: string }>;
    create: (
      terminalId: string,
      options?: {
        profile?: string;
        cwd?: string;
        cols?: number;
        rows?: number;
      }
    ) => Promise<{ success: boolean; pid?: number; cwd?: string; error?: string }>;
    write: (terminalId: string, data: string) => Promise<{ success: boolean; error?: string }>;
    output: (terminalId: string, data: string) => Promise<{ success: boolean; error?: string }>;
    resize: (
      terminalId: string,
      cols: number,
      rows: number
    ) => Promise<{ success: boolean; error?: string }>;
    kill: (terminalId: string) => Promise<{ success: boolean; error?: string }>;
    clear: (terminalId: string) => Promise<{ success: boolean; error?: string }>;
    restart: (
      terminalId: string
    ) => Promise<{ success: boolean; pid?: number; cwd?: string; error?: string }>;
    getStatus: (
      terminalId: string
    ) => Promise<{
      exists: boolean;
      pid?: number;
      cwd?: string;
      profile?: string;
      status?: string;
      exitCode?: number;
    }>;
    getCwd: (terminalId: string) => Promise<{ success: boolean; cwd?: string; error?: string }>;
    onData: (callback: (terminalId: string, data: string) => void) => () => void;
    onOutput: (callback: (terminalId: string, data: string) => void) => () => void;
    onExit: (callback: (terminalId: string, code: number) => void) => () => void;
    onError: (callback: (terminalId: string, error: string) => void) => () => void;
  };

  // ===== OPEN EXTERNAL =====
  openExternal: (url: string) => Promise<{ success: boolean; error?: string }>;

  // ===== FILE HISTORY =====
  getFileHistory: (
    filePath: string
  ) => Promise<{
    success: boolean;
    entries?: Array<{
      hash: string;
      shortHash: string;
      author: string;
      date: string;
      message: string;
    }>;
    error?: string;
  }>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};