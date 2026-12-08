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

export interface GitStatusFile {
  path: string;
  originalPath?: string;
  stagedStatus: string;
  unstagedStatus: string;
  status: string;
  untracked: boolean;
  staged: boolean;
  changed: boolean;
}

export interface GitRemote {
  name: string;
  fetchUrl: string;
  pushUrl: string;
}

export interface GitStatusResult {
  success: boolean;
  error?: string;
  gitInstalled?: boolean;
  isRepository?: boolean;
  repositoryRoot?: string;
  workspacePath?: string;
  branch?: string;
  upstream?: string | null;
  incoming?: number;
  outgoing?: number;
  changesCount?: number;
  porcelain?: string;
  files?: GitStatusFile[];
  conflicts?: string[];
  remotes?: GitRemote[];
  lastChecked?: number;
}

export interface GitOperationResult {
  success: boolean;
  error?: string;
  output?: string;
  confirmationRequired?: boolean;
  untracked?: boolean;
}

export interface GitApi {
  status: (workspacePath: string) => Promise<GitStatusResult>;
  initialize: (workspacePath: string) => Promise<GitStatusResult>;
  stage: (workspacePath: string, files: string[]) => Promise<GitOperationResult>;
  stageAll: (workspacePath: string) => Promise<GitOperationResult>;
  unstage: (workspacePath: string, file: string) => Promise<GitOperationResult>;
  unstageAll: (workspacePath: string) => Promise<GitOperationResult>;
  discard: (workspacePath: string, file: string, confirmed?: boolean) => Promise<GitOperationResult>;
  resolveConflict: (workspacePath: string, file: string, choice: "current" | "incoming" | "both") => Promise<GitOperationResult>;
  diff: (workspacePath: string, file: string, staged?: boolean) => Promise<GitOperationResult & { path?: string; diff?: string; oldContent?: string; newContent?: string; staged?: boolean }>;
  commit: (workspacePath: string, message: string) => Promise<GitOperationResult>;
  commitAll: (workspacePath: string, message: string) => Promise<GitOperationResult>;
  branches: (workspacePath: string) => Promise<GitOperationResult & { branches?: Array<{ name: string; current: boolean; upstream: string | null; hash: string }> }>;
  createBranch: (workspacePath: string, name: string) => Promise<GitOperationResult>;
  renameBranch: (workspacePath: string, oldName: string, newName: string) => Promise<GitOperationResult>;
  switchBranch: (workspacePath: string, name: string, confirmed?: boolean) => Promise<GitOperationResult>;
  deleteBranch: (workspacePath: string, name: string, force?: boolean) => Promise<GitOperationResult>;
  remotes: (workspacePath: string) => Promise<GitOperationResult & { remotes?: GitRemote[] }>;
  addRemote: (workspacePath: string, name: string, url: string) => Promise<GitOperationResult>;
  removeRemote: (workspacePath: string, name: string) => Promise<GitOperationResult>;
  renameRemote: (workspacePath: string, oldName: string, newName: string) => Promise<GitOperationResult>;
  setRemoteUrl: (workspacePath: string, name: string, url: string) => Promise<GitOperationResult>;
  fetch: (workspacePath: string, remote?: string) => Promise<GitOperationResult>;
  pull: (workspacePath: string, options?: { remote?: string; branch?: string; confirmDirty?: boolean }) => Promise<GitOperationResult>;
  push: (workspacePath: string, remote?: string) => Promise<GitOperationResult>;
  sync: (workspacePath: string, options?: { remote?: string; confirmDirty?: boolean }) => Promise<GitOperationResult>;
  history: (workspacePath: string, limit?: number) => Promise<GitOperationResult & { commits?: Array<{ hash: string; shortHash: string; author: string; date: string; message: string }> }>;
  commitDetails: (workspacePath: string, hash: string) => Promise<GitOperationResult & { commit?: { hash: string; shortHash: string; author: string; date: string; message: string }; files?: Array<{ status: string; path: string; originalPath?: string }> }>;
  fileHistory: (workspacePath: string, file: string, limit?: number) => Promise<GitOperationResult & { path?: string; commits?: Array<{ hash: string; shortHash: string; author: string; date: string; message: string }> }>;
  commitFileDiff: (workspacePath: string, hash: string, file: string) => Promise<GitOperationResult & { path?: string; diff?: string; oldContent?: string; newContent?: string }>;
  graph: (workspacePath: string, limit?: number) => Promise<GitOperationResult>;
  blame: (workspacePath: string, file: string) => Promise<GitOperationResult>;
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

export interface AndroidSdkInfo {
  sdkRoot: string | null;
  adbPath: string | null;
  emulatorPath: string | null;
  sdkManagerPath: string | null;
  avdManagerPath: string | null;
  javaPath: string | null;
  adbAvailable: boolean;
  emulatorAvailable: boolean;
  sdkManagerAvailable: boolean;
  avdManagerAvailable: boolean;
  sdkAvailable: boolean;
  licenseFilesPresent: boolean;
  windowEmbeddingAvailable?: boolean;
}

export interface AndroidDeviceProfile {
  id: string;
  name: string;
}

export interface AndroidSystemImage {
  apiLevel: number;
  androidVersion: string;
  variant: 'google_apis' | 'google_apis_playstore';
  packageId: string;
  installed: boolean;
}

export interface AndroidSdkInstallEvent {
  packageId: string;
  type: 'output' | 'status' | 'license-required';
  stream?: 'stdout' | 'stderr';
  chunk?: string;
  status?: 'running' | 'complete' | 'failed';
  error?: string;
}

export interface AndroidDeviceInfo {
  serial: string;
  state: string;
  kind: 'emulator' | 'physical';
  model: string;
  product: string | null;
  transportId: string | null;
  androidVersion: string | null;
  apiLevel: string | null;
  resolution: string | null;
  emulatorName?: string | null;
  bootCompleted: boolean;
}

export interface AndroidApi {
  getSdkInfo: () => Promise<AndroidSdkInfo>;
  setPaths: (paths: Partial<Record<'androidSdkPath' | 'adbPath' | 'emulatorPath' | 'flutterSdkPath' | 'javaPath', string | null>>) => Promise<AndroidSdkInfo>;
  pickSdkRoot: () => Promise<AndroidSdkInfo | null>;
  listAvds: (forceRefresh?: boolean) => Promise<string[]>;
  listDeviceProfiles: () => Promise<AndroidDeviceProfile[]>;
  listSystemImages: () => Promise<AndroidSystemImage[]>;
  installSystemImage: (packageId: string) => Promise<{ packageId: string; installed: boolean }>;
  respondToSdkInstall: (packageId: string, accepted: boolean) => Promise<boolean>;
  createAvd: (options: {
    name: string;
    profileId: string | null;
    packageId: string;
    customResolution?: string;
    customDensity?: string;
  }) => Promise<{ name: string; packageId: string; profileId: string | null }>;
  deleteAvd: (name: string) => Promise<boolean>;
  renameAvd: (name: string, newName: string) => Promise<{ name: string }>;
  listDevices: () => Promise<AndroidDeviceInfo[]>;
  startEmulator: (avdName: string) => Promise<{ avdName: string; pid?: number | null; serial?: string }>;
  stopEmulator: (serial: string) => Promise<boolean>;
  restartEmulator: (serial: string, avdName: string) => Promise<{ avdName: string; pid?: number | null; serial?: string }>;
  attachEmulator: (options: {
    avdName: string;
    bounds: { x: number; y: number; width: number; height: number };
    visible?: boolean;
  }) => Promise<{ success: boolean }>;
  startLogcat: (serial: string, packageName?: string) => Promise<{ serial: string; started: boolean }>;
  stopLogcat: (serial: string) => Promise<boolean>;
  navigateDevice: (serial: string, action: 'back' | 'home' | 'recent') => Promise<boolean>;
  rotateDevice: (serial: string) => Promise<number>;
  saveScreenshot: (serial: string, model: string) => Promise<{ saved: boolean; path: string | null }>;
  onLogcatData: (callback: (data: { serial: string; data: string }) => void) => () => void;
  onLogcatError: (callback: (data: { serial: string; error: string }) => void) => () => void;
  onProcessError: (callback: (data: { avdName: string; error: string }) => void) => () => void;
  onSdkInstallEvent: (callback: (event: AndroidSdkInstallEvent) => void) => () => void;
}

export interface ScrcpyInfo {
  available: boolean;
  executable: string | null;
  windowEmbeddingAvailable: boolean;
}

export interface ScrcpySession {
  serial: string;
  pid?: number;
  windowTitle: string;
  status: 'starting' | 'running';
}

export interface ScrcpyEvent {
  type: 'output' | 'status' | 'error';
  serial: string;
  stream?: 'stdout' | 'stderr';
  chunk?: string;
  status?: 'starting' | 'running' | 'stopped' | 'failed';
  pid?: number;
  error?: string;
}

export interface ScrcpyApi {
  getInfo: () => Promise<ScrcpyInfo>;
  setPath: (scrcpyPath: string | null) => Promise<ScrcpyInfo>;
  pickPath: () => Promise<ScrcpyInfo | null>;
  start: (serial: string) => Promise<ScrcpySession>;
  stop: (serial: string) => Promise<boolean>;
  restart: (serial: string) => Promise<ScrcpySession>;
  attachWindow: (options: {
    serial: string;
    bounds: { x: number; y: number; width: number; height: number };
    visible?: boolean;
  }) => Promise<{ success: boolean }>;
  onEvent: (callback: (event: ScrcpyEvent) => void) => () => void;
}

export interface FlutterProjectInfo {
  root: string;
  mainPath: string;
  hasAndroid: boolean;
  hasLockfile: boolean;
}

export interface FlutterSdkInfo {
  available: boolean;
  flutterRoot: string | null;
  flutterPath: string | null;
}

export interface FlutterEvent {
  type: 'output' | 'status' | 'error';
  id: string;
  command: string;
  stream?: 'stdout' | 'stderr';
  chunk?: string;
  status?: string;
  appId?: string;
  deviceId?: string;
  error?: string;
}

export interface FlutterApi {
  getSdkInfo: () => Promise<FlutterSdkInfo>;
  doctor: (workspacePath: string | null) => Promise<{ id: string }>;
  setSdkPath: (flutterPath: string | null) => Promise<FlutterSdkInfo>;
  pickSdkRoot: () => Promise<FlutterSdkInfo | null>;
  detectProject: (workspacePath: string | null, activeFilePath: string | null) => Promise<FlutterProjectInfo | null>;
  run: (options: {
    workspacePath: string | null;
    activeFilePath: string | null;
    deviceId: string;
    debug?: boolean;
  }) => Promise<{ id: string; projectRoot: string }>;
  getRunStatus: () => Promise<{ id: string; status: string; deviceId: string; projectRoot: string } | null>;
  rebuild: (options: {
    workspacePath: string | null;
    activeFilePath: string | null;
    deviceId: string;
  }) => Promise<{ id: string; projectRoot: string }>;
  hotReload: (id: string) => Promise<boolean>;
  hotRestart: (id: string) => Promise<boolean>;
  stop: (id: string) => Promise<boolean>;
  onEvent: (callback: (event: FlutterEvent) => void) => () => void;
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

export interface ApiTrafficEntry {
  id: string;
  method: string;
  url: string;
  kind: string;
  evidence: string;
  filePath: string;
  line: number;
  column: number;
  source: 'static' | 'runtime';
  fallback: boolean;
}

export interface ApiTrafficScan {
  projectRoot: string;
  projectName: string;
  scannedFiles: number;
  scannedAt: string;
  apis: ApiTrafficEntry[];
}

export interface ApiTrafficApi {
  scanProject: (workspacePath: string) => Promise<{ success: boolean; result?: ApiTrafficScan; error?: string }>;
  loadScan: (workspacePath: string) => Promise<{ success: boolean; result?: ApiTrafficScan | null; error?: string }>;
  replay: (workspacePath: string, request: { method: string; url: string; headers?: Record<string, string>; body?: string }) => Promise<{ success: boolean; result?: { status: number; statusText: string; headers: Record<string, string | string[]>; body: string; duration: number }; error?: string }>;
  history: (workspacePath: string) => Promise<{ success: boolean; result?: unknown[]; error?: string }>;
}

export interface ExtensionListing {
  id: string;
  namespace: string;
  name: string;
  displayName: string;
  publisher: string;
  description: string;
  version: string;
  iconUrl: string | null;
  downloadCount: number | null;
  rating: number | null;
  ratingCount?: number | null;
  categories: string[];
  tags: string[];
  updatedAt?: string | null;
  verifiedPublisher?: boolean | null;
  approvalStatus?: "pending" | "approved" | "rejected" | null;
  featured?: boolean;
  packageSizeBytes?: number | null;
  c2xApiVersion?: string | null;
  classification: "native-c2x" | "vscode-only" | "standalone-tool" | "unsupported";
  packageSourceAvailable?: boolean;
  downloadAvailable?: boolean;
  screenshots?: string[];
  engines: Record<string, string>;
  dependencies: string[];
  homepage: string | null;
  repository?: string | null;
  documentation?: string | null;
  support?: string | null;
  registry: string;
}

export interface InstalledExtension extends ExtensionListing {
  installedAt: string;
  enabled: boolean;
  integrity: string;
  installationPath: string;
  execution: "unavailable" | string;
  native?: boolean;
  development?: boolean;
  grantedPermissions?: string[];
  dependencyStatus?: Array<{
    id: string;
    installed: boolean;
    enabled: boolean;
    active: boolean;
  }>;
  runtimeStatus?: ExtensionRuntimeStatus;
  signatureVerification?: {
    status: "verified";
    signatureFormat: string;
    keyId: string;
    keyFingerprint: string;
    verification: "registry-signature";
  };
}

export interface ExtensionRuntimeStatus {
  state: "inactive" | "resolving" | "loading" | "activating" | "running" | "deactivating" | "unloading" | "active" | "disabled" | "development-only" | "permission-required" | "failed" | "crashed";
  error?: string;
  missingPermissions?: string[];
  version?: string;
  dependencies?: string[];
}

export interface ExtensionRuntimeCommand {
  id: string;
  title: string;
  extensionId: string;
}

export interface ExtensionLogEntry {
  id: string;
  level: "info" | "warn" | "error";
  message: string;
  timestamp: string;
  stack?: string;
}

export interface ExtensionStorageInfo {
  id: string;
  installedDirectory: string;
  storageDirectory: string;
  storageBytes: number;
  installedBytes: number;
  files: Array<{ name: string; sizeBytes: number }>;
  settings: Array<{ id: string; type: string; configured: boolean }>;
}

export interface ExtensionConfigurationSetting {
  id: string;
  label: string;
  description?: string;
  type: "boolean" | "string" | "number";
  default: string | number | boolean;
  value: string | number | boolean;
  configured: boolean;
  minimum?: number;
  maximum?: number;
  options?: string[];
}

export interface ExtensionProgress {
  id: string;
  phase: string;
  percent?: number;
  bytesDownloaded?: number;
  totalBytes?: number;
  bytesPerSecond?: number;
  error?: string;
}

export interface ExtensionSignatureInfo {
  status: "unsigned" | "unsupported" | "unavailable" | "untrusted" | "expired" | "revoked" | "trusted";
  format?: string;
  keyId?: string;
  fingerprint?: string;
  registry?: string;
  expiresAt?: string | null;
  knownKeys?: Array<{
    keyId: string;
    fingerprint: string;
    status: "trusted" | "expired" | "revoked";
    expiresAt: string | null;
  }>;
  message: string;
}

export interface ExtensionsApi {
  search: (options: {
    query: string;
    offset?: number;
    size?: number;
    sortBy?: "relevance" | "downloadCount" | "timestamp" | "averageRating";
    category?: string;
  }) => Promise<{
    success: boolean;
    extensions?: ExtensionListing[];
    totalSize?: number;
    error?: string;
  }>;
  details: (id: string) => Promise<{
    success: boolean;
    extension?: ExtensionListing & {
      readme: string;
      changelog: string;
      changelogUrl: string | null;
      licenseUrl: string | null;
      sha256Available: boolean;
      downloadAvailable: boolean;
      downloadEligibility: {
        allowed: boolean;
        reason: string | null;
        sourceAvailable: boolean;
        checksumAvailable: boolean;
      };
      downloadedVersion: string | null;
      signature: ExtensionSignatureInfo;
      compatibility: {
        classification: "native-c2x" | "vscode-only" | "standalone-tool" | "unsupported";
        status: "Fully Compatible" | "Partially Compatible" | "Incompatible" | "Unsupported" | "Missing Dependency" | "Requires Permission" | "Not Installable";
        c2x: string;
        vscode: string | null;
        reasons: string[];
      };
    };
    error?: string;
  }>;
  installed: () => Promise<{ success: boolean; extensions?: InstalledExtension[]; error?: string }>;
  logs: (id?: string) => Promise<{ success: boolean; logs?: ExtensionLogEntry[]; error?: string }>;
  openFolder: (id: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  copyId: (id: string) => Promise<{ success: boolean; id?: string; error?: string }>;
  issueReport: (id: string) => Promise<{ success: boolean; report?: string; supportURL?: string | null; error?: string }>;
  submitIssueReport: (id: string, report: string) => Promise<{ success: boolean; copied?: boolean; openedSupport?: boolean; error?: string }>;
  storageInfo: (id: string) => Promise<{ success: boolean; storage?: ExtensionStorageInfo; error?: string }>;
  clearData: (id: string) => Promise<{ success: boolean; result?: { id: string; cleared: boolean }; error?: string }>;
  configuration: (id: string) => Promise<{
    success: boolean;
    configuration?: { id: string; settings: ExtensionConfigurationSetting[] };
    error?: string;
  }>;
  setConfiguration: (id: string, settingId: string, value: string | number | boolean) => Promise<{
    success: boolean;
    result?: { id: string; settingId: string; value: string | number | boolean };
    error?: string;
  }>;
  resetConfiguration: (id: string, settingId: string) => Promise<{
    success: boolean;
    result?: { id: string; settingId: string; value: string | number | boolean };
    error?: string;
  }>;
  installedDetails: (id: string) => Promise<{
    success: boolean;
    extension?: InstalledExtension & { manifest: Record<string, unknown>; readme: string };
    error?: string;
  }>;
  updates: () => Promise<{
    success: boolean;
    updates?: Array<{ id: string; currentVersion: string; availableVersion: string; releaseNotesUrl: string | null }>;
    error?: string;
  }>;
  recommendations: (workspacePath: string | null) => Promise<{
    success: boolean;
    extensions?: ExtensionListing[];
    error?: string;
  }>;
  downloadVsix: (id: string, options?: { maximumPackageSizeMB?: number }) => Promise<{
    success: boolean;
    downloadedPackage?: {
      id: string;
      version: string;
      integrity: string;
      downloadedAt: string;
      path: string;
      displayName: string;
      signatureVerification: {
        status: "verified";
        signatureFormat: string;
        keyId: string;
        keyFingerprint: string;
        verification: "registry-signature";
      };
    };
    errorCode?: string;
    signingKey?: {
      registry: string;
      keyId: string;
      fingerprint: string;
      status: string;
      expiresAt: string | null;
    };
    error?: string;
  }>;
  install: (id: string, options?: { maximumPackageSizeMB?: number }) => Promise<{
    success: boolean;
    extension?: InstalledExtension;
    errorCode?: string;
    signingKey?: {
      registry: string;
      keyId: string;
      fingerprint: string;
      status: string;
      expiresAt: string | null;
    };
    error?: string;
  }>;
  trustSigningKey: (id: string, fingerprint: string) => Promise<{
    success: boolean;
    trust?: { status: string; keyId: string; fingerprint: string; expiresAt: string; trustDurationDays: number };
    error?: string;
  }>;
  revokeSigningKey: (id: string, fingerprint: string) => Promise<{
    success: boolean;
    revocation?: { status: string; keyId: string; fingerprint: string };
    error?: string;
  }>;
  cancelInstall: (id: string) => Promise<{ success: boolean; cancelled?: boolean; error?: string }>;
  uninstall: (id: string) => Promise<{ success: boolean; error?: string; warning?: string }>;
  setEnabled: (id: string, enabled: boolean) => Promise<{
    success: boolean;
    extension?: InstalledExtension;
    error?: string;
  }>;
  reload: (id: string) => Promise<{
    success: boolean;
    runtime?: { state: string };
    error?: string;
  }>;
  loadDevelopment: () => Promise<{
    success: boolean;
    canceled?: boolean;
    extension?: InstalledExtension;
    error?: string;
  }>;
  grantPermissions: (id: string, permissions: string[]) => Promise<{
    success: boolean;
    grant?: { id: string; grantedPermissions: string[] };
    error?: string;
  }>;
  commands: () => Promise<ExtensionRuntimeCommand[]>;
  executeCommand: (commandId: string) => Promise<{ result?: unknown }>;
  respondRendererRequest: (requestId: string, result: { success: boolean; value?: unknown; error?: string }) => Promise<boolean>;
  emitEvent: (name: "workspace.changed" | "editor.changed" | "file.opened" | "view.opened", payload: unknown) => Promise<boolean>;
  setRegistry: (registryUrl: string) => Promise<{ success: boolean; error?: string }>;
  onProgress: (callback: (progress: ExtensionProgress) => void) => () => void;
  onCommandChange: (callback: (commands: ExtensionRuntimeCommand[]) => void) => () => void;
  onRuntimeStatus: (callback: (event: { id: string; status: ExtensionRuntimeStatus }) => void) => () => void;
  onRendererRequest: (callback: (request: { requestId: string; method: string; args: unknown[] }) => void) => () => void;
  onLanguageConfiguration: (callback: (configuration: { extensionId: string; action: "register" | "unregister"; language: string; configuration?: Record<string, unknown> }) => void) => () => void;
  onDiagnostics: (callback: (diagnostics: { extensionId: string; uri: string; diagnostics: Array<Record<string, unknown>> }) => void) => () => void;
  onDebugOutput: (callback: (output: { extensionId: string; message: string }) => void) => () => void;
  onLog: (callback: (entry: ExtensionLogEntry) => void) => () => void;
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
  broadcastSettings: (settings: Record<string, boolean | string | number>) => void;
  onSettingsSync: (
    callback: (settings: Record<string, boolean | string | number>) => void,
  ) => () => void;

  onEmailVerified: (callback: () => void) => () => void;
  onGitHubOAuthResult: (callback: (result: { status: string | null; reason: string | null }) => void) => () => void;

  // Shortcut methods
  onShortcut: (callback: (action: string) => void) => () => void;
  removeShortcutListener: () => void;

  // Clone progress
  onCloneProgress: (callback: (data: string) => void) => () => void;

  // Filesystem methods
  openFolderDialog: () => Promise<string | null>;
  saveFileDialog: (defaultName?: string) => Promise<string | null>;
  readTree: (folderPath: string) => Promise<FSResult & { tree?: FileTreeNode }>;
  validatePath: (folderPath: string) => Promise<{ success: boolean }>;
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
  git: GitApi;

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

  // ===== Android development API =====
  android: AndroidApi;
  scrcpy: ScrcpyApi;
  flutter: FlutterApi;

  // ===== SNAPSHOT API =====
  snapshot: SnapshotApi;
  apiTraffic: ApiTrafficApi;
  extensions: ExtensionsApi;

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