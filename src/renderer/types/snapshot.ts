// src/types/snapshot.ts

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
  // Additional fields for real snapshots
  workspacePath?: string;
  workspaceName?: string;
  directoryCount?: number;
  totalSize?: number;  // Add this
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