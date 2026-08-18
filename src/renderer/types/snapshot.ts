// src/renderer/types/snapshot.ts

export type SnapshotStatus = 'ready' | 'creating' | 'restoring' | 'failed';

export interface SnapshotFileChange {
  path: string;
  name: string;
  status: 'added' | 'modified' | 'deleted';
  size?: number;
}

export interface SnapshotFileContent {
  path: string;
  content: string;
}

export interface CodeSyncSnapshot {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  createdAt: number;
  parentSnapshotId?: string;
  fileCount: number;
  changedFileCount: number;
  taskIds?: string[];
  tags?: string[];
  isStarred?: boolean;
  size?: number;
  status: SnapshotStatus;
  metadata?: {
    branch?: string;
    commitHash?: string;
  };
  changes?: SnapshotFileChange[];
}

export interface SnapshotCompareResult {
  snapshotA: CodeSyncSnapshot;
  snapshotB: CodeSyncSnapshot;
  changedFiles: SnapshotFileChange[];
  addedFiles: SnapshotFileChange[];
  deletedFiles: SnapshotFileChange[];
  modifiedFiles: SnapshotFileChange[];
  fileDiffs: Array<{
    path: string;
    name: string;
    oldContent: string;
    newContent: string;
    status: 'added' | 'modified' | 'deleted';
  }>;
}

export interface SnapshotFilter {
  search?: string;
  starred?: boolean;
  date?: 'today' | 'week' | 'month';
  hasTasks?: boolean;
  tag?: string;
}

export type SnapshotSortField = 'createdAt' | 'name' | 'fileCount' | 'size';
export type SnapshotSortOrder = 'asc' | 'desc';