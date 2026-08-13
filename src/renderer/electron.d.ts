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
  start: (workspaceRoot: string, filePath?: string, content?: string) => Promise<PreviewStatus>;
  stop: () => Promise<void>;
  getStatus: () => Promise<PreviewStatus>;
  setFileOverride: (filePath: string, content: string) => Promise<void>;
  clearFileOverride: (filePath: string) => Promise<void>;
  onReload: (callback: (data: PreviewReloadMessage) => void) => () => void;
}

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
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

// Terminal types
interface TerminalCreateResult {
  success: boolean;
  pid?: number;
  error?: string;
}

interface TerminalDataPayload {
  id: string;
  data: string;
}
interface TerminalExitPayload {
  id: string;
  exitCode: number;
  signal?: number;
}
interface TerminalErrorPayload {
  id: string;
  message: string;
}

interface TerminalAPI {
  create: (
    id: string,
    profile: string,
    cols: number,
    rows: number,
    cwd?: string
  ) => Promise<TerminalCreateResult>;
  write: (id: string, data: string) => void;
  resize: (id: string, cols: number, rows: number) => void;
  kill: (id: string) => void;
  openExternal: (url: string) => void;
  onData: (callback: (payload: TerminalDataPayload) => void) => () => void;
  onExit: (callback: (payload: TerminalExitPayload) => void) => () => void;
  onError: (callback: (payload: TerminalErrorPayload) => void) => () => void;
}

interface Window {
  terminalAPI: TerminalAPI;
}

export {};