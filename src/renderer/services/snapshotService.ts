// src/renderer/services/snapshotService.ts

import { useSnapshotStore } from '../store/snapshotStore';
import { CodeSyncSnapshot, SnapshotFileContent, SnapshotCompareResult } from '../types/snapshot';
import { notificationService } from './notificationService';

class SnapshotService {
  private static instance: SnapshotService;
  private creatingSnapshots: Set<string> = new Set();
  private restoringSnapshots: Set<string> = new Set();

  private constructor() {}

  static getInstance(): SnapshotService {
    if (!SnapshotService.instance) {
      SnapshotService.instance = new SnapshotService();
    }
    return SnapshotService.instance;
  }

  // ============================================================
  // GET WORKSPACE PATH
  // ============================================================
  private async getWorkspacePath(): Promise<string | null> {
    try {
      const api = window.electronAPI;
      if (!api) {
        console.warn('[Snapshot] Electron API not available');
        return null;
      }

      const store = useSnapshotStore.getState();
      let workspacePath = store.getProjectId();

      if (!workspacePath && api.workspace) {
        try {
          const result = await api.workspace.get();
          if (result?.success && result.path) {
            workspacePath = result.path;
            store.setProjectId(workspacePath);
          }
        } catch (err) {
          console.warn('[Snapshot] Failed to get workspace via IPC:', err);
        }
      }

      if (!workspacePath) {
        try {
          const stored = localStorage.getItem('workspacePath');
          if (stored) {
            workspacePath = stored;
            store.setProjectId(workspacePath);
          }
        } catch {
          // Ignore
        }
      }

      return workspacePath;
    } catch (error) {
      console.error('[Snapshot] Failed to get workspace path:', error);
      return null;
    }
  }

  // ============================================================
  // CREATE SNAPSHOT
  // ============================================================
  async createSnapshot(
    name: string,
    options?: {
      description?: string;
      tags?: string[];
      taskIds?: string[];
      includeEditorState?: boolean;
    }
  ): Promise<CodeSyncSnapshot> {
    const workspacePath = await this.getWorkspacePath();

    if (!workspacePath) {
      const errorMsg = 'No workspace open. Please open a project first.';
      notificationService.notify(
        '❌ No Workspace Open',
        errorMsg,
        'error',
        'Snapshots'
      );
      throw new Error(errorMsg);
    }

    const api = window.electronAPI;
    if (!api || !api.snapshot) {
      throw new Error('Electron API not available');
    }

    const store = useSnapshotStore.getState();
    const projectId = this.getProjectIdFromPath(workspacePath);
    const snapshotId = `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

    const tempSnapshot: CodeSyncSnapshot = {
      id: snapshotId,
      projectId,
      name,
      description: options?.description,
      createdAt: Date.now(),
      fileCount: 0,
      changedFileCount: 0,
      taskIds: options?.taskIds,
      tags: options?.tags,
      isStarred: false,
      status: 'creating',
      changes: [],
      workspacePath,
    };

    store.addSnapshot(tempSnapshot);

    try {
      this.creatingSnapshots.add(snapshotId);

      const result = await api.snapshot.create(workspacePath, {
        name,
        description: options?.description,
        tags: options?.tags,
        taskIds: options?.taskIds,
      });

      if (!result.success) {
        throw new Error('Failed to create snapshot');
      }

      const snapshot = result.snapshot;

      store.updateSnapshot(snapshotId, {
        fileCount: snapshot.fileCount || 0,
        changedFileCount: 0,
        status: 'ready',
        totalSize: snapshot.totalSize || 0,
        directoryCount: snapshot.directoryCount || 0,
        workspacePath: snapshot.workspacePath,
        workspaceName: snapshot.workspaceName,
        changes: (snapshot.files || []).map((f: any) => ({
          path: f.path,
          name: f.path.split('/').pop() || f.path,
          status: 'unchanged' as const,
          size: f.size,
        })),
      });

      notificationService.notify(
        '📸 Snapshot Created',
        `"${name}" - ${snapshot.fileCount || 0} files, ${snapshot.directoryCount || 0} folders`,
        'success',
        'Snapshots',
        {
          label: 'View Snapshot',
          type: 'NAVIGATE',
          payload: { target: 'snapshots', snapshotId: snapshot.id },
        }
      );

      this.creatingSnapshots.delete(snapshotId);
      return snapshot;

    } catch (error) {
      store.updateSnapshot(snapshotId, { status: 'failed' });
      
      notificationService.notify(
        '❌ Snapshot Creation Failed',
        error instanceof Error ? error.message : 'Unknown error',
        'error',
        'Snapshots'
      );

      this.creatingSnapshots.delete(snapshotId);
      throw error;
    }
  }

  // ============================================================
  // LIST SNAPSHOTS
  // ============================================================
  async listSnapshots(projectId?: string): Promise<CodeSyncSnapshot[]> {
    try {
      const store = useSnapshotStore.getState();
      
      let id = projectId;
      if (!id) {
        const workspacePath = await this.getWorkspacePath();
        if (workspacePath) {
          id = this.getProjectIdFromPath(workspacePath);
        } else {
          id = store.getProjectId() || undefined;
        }
      }

      if (!id) {
        return [];
      }

      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        return store.getSnapshots();
      }

      const result = await api.snapshot.list(id);
      if (result.success && result.snapshots) {
        const snapshots = result.snapshots.map((s: CodeSyncSnapshot) => ({
          ...s,
          totalSize: s.totalSize || 0,
          fileCount: s.fileCount || 0,
        }));
        store.setSnapshots(snapshots);
        return snapshots;
      }

      return store.getSnapshots();
    } catch (error) {
      console.error('Failed to list snapshots:', error);
      return [];
    }
  }

  // ============================================================
  // GET SNAPSHOT
  // ============================================================
  async getSnapshot(id: string): Promise<CodeSyncSnapshot | null> {
    try {
      const store = useSnapshotStore.getState();
      const snapshot = store.getSnapshot(id);
      if (snapshot && snapshot.status === 'ready') {
        return snapshot;
      }

      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        return snapshot || null;
      }

      const result = await api.snapshot.get(id);
      if (result.success && result.snapshot) {
        const s = { 
          ...result.snapshot, 
          totalSize: result.snapshot.totalSize || 0,
          fileCount: result.snapshot.fileCount || 0,
        };
        store.updateSnapshot(id, s);
        return s;
      }

      return null;
    } catch (error) {
      console.error('Failed to get snapshot:', error);
      return null;
    }
  }

  // ============================================================
  // GET SNAPSHOT FILES
  // ============================================================
  async getSnapshotFiles(snapshotId: string): Promise<SnapshotFileContent[]> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        return [];
      }

      const result = await api.snapshot.getFiles(snapshotId);
      if (result.success && result.files) {
        return result.files;
      }

      return [];
    } catch (error) {
      console.error('Failed to get snapshot files:', error);
      return [];
    }
  }

  // ============================================================
  // GET SNAPSHOT FILE
  // ============================================================
  async getSnapshotFile(snapshotId: string, filePath: string): Promise<SnapshotFileContent | null> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        return null;
      }

      const result = await api.snapshot.getFile(snapshotId, filePath);
      if (result.success && result.file) {
        return result.file;
      }

      return null;
    } catch (error) {
      console.error('Failed to get snapshot file:', error);
      return null;
    }
  }

  // ============================================================
  // COMPARE SNAPSHOTS
  // ============================================================
  async compareSnapshots(
    snapshotAId: string,
    snapshotBId: string
  ): Promise<SnapshotCompareResult | null> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        return null;
      }

      const result = await api.snapshot.compare(snapshotAId, snapshotBId);
      if (result.success) {
        return {
          snapshotA: result.snapshotA,
          snapshotB: result.snapshotB,
          changedFiles: result.changes.filter((c: any) => c.status !== 'unchanged'),
          addedFiles: result.changes.filter((c: any) => c.status === 'added'),
          deletedFiles: result.changes.filter((c: any) => c.status === 'deleted'),
          modifiedFiles: result.changes.filter((c: any) => c.status === 'modified'),
          fileDiffs: result.changes,
        };
      }

      return null;
    } catch (error) {
      console.error('Failed to compare snapshots:', error);
      return null;
    }
  }

  // ============================================================
  // RESTORE SNAPSHOT - WITH FILE EXPLORER REFRESH
  // ============================================================
  async restoreSnapshot(
    snapshotId: string,
    options?: {
      files?: string[];
      restoreAll?: boolean;
      createSafetySnapshot?: boolean;
    }
  ): Promise<{ success: boolean; restoredFiles: number; error?: string }> {
    const workspacePath = await this.getWorkspacePath();

    if (!workspacePath) {
      return {
        success: false,
        restoredFiles: 0,
        error: 'No workspace open',
      };
    }

    const store = useSnapshotStore.getState();
    const snapshot = store.getSnapshot(snapshotId);
    if (!snapshot) {
      return {
        success: false,
        restoredFiles: 0,
        error: 'Snapshot not found',
      };
    }

    if (this.restoringSnapshots.has(snapshotId)) {
      return {
        success: false,
        restoredFiles: 0,
        error: 'Snapshot is already being restored',
      };
    }

    try {
      this.restoringSnapshots.add(snapshotId);
      store.updateSnapshot(snapshotId, { status: 'restoring' });

      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        throw new Error('Electron API not available');
      }

      const result = await api.snapshot.restore(
        snapshotId,
        workspacePath,
        {
          createSafetySnapshot: options?.createSafetySnapshot !== false,
          files: options?.files,
        }
      );

      if (!result.success) {
        throw new Error('Restore failed');
      }

      store.updateSnapshot(snapshotId, { status: 'ready' });

      // ===== REFRESH EVERYTHING AFTER RESTORE =====
      this.refreshWorkspace();

      notificationService.notify(
        '⏪ Snapshot Restored',
        `"${snapshot.name}" - ${result.restoredCount || 0} files restored`,
        'success',
        'Snapshots',
        {
          label: 'View Changes',
          type: 'NAVIGATE',
          payload: { target: 'snapshots' },
        }
      );

      // Show a second notification to refresh explorer
      setTimeout(() => {
        notificationService.notify(
          '🔄 File Explorer Refreshed',
          'Please check the file explorer for restored files',
          'info',
          'Snapshots'
        );
      }, 1000);

      this.restoringSnapshots.delete(snapshotId);
      return {
        success: true,
        restoredFiles: result.restoredCount || 0,
      };

    } catch (error) {
      store.updateSnapshot(snapshotId, { status: 'ready' });

      notificationService.notify(
        '❌ Snapshot Restore Failed',
        error instanceof Error ? error.message : 'Unknown error',
        'error',
        'Snapshots'
      );

      this.restoringSnapshots.delete(snapshotId);
      return {
        success: false,
        restoredFiles: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  // ============================================================
  // REFRESH WORKSPACE - NEW METHOD
  // ============================================================
  private refreshWorkspace() {
    try {
      // Dispatch multiple events to ensure all UI components refresh
      console.log('[Snapshot] Refreshing workspace after restore...');
      
      // 1. Refresh the file explorer
      window.dispatchEvent(new CustomEvent('refreshWorkspace'));
      window.dispatchEvent(new CustomEvent('refreshExplorer'));
      
      // 2. Refresh the editor
      window.dispatchEvent(new CustomEvent('refreshEditor'));
      
      // 3. Refresh the snapshot list
      window.dispatchEvent(new CustomEvent('refreshSnapshots'));
      
      // 4. Force store update
      const store = useSnapshotStore.getState();
      store.setSnapshots(store.getSnapshots());
      
      console.log('[Snapshot] Refresh events dispatched');
    } catch (error) {
      console.error('[Snapshot] Failed to refresh workspace:', error);
    }
  }

  // ============================================================
  // DELETE SNAPSHOT
  // ============================================================
  async deleteSnapshot(id: string): Promise<boolean> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        const store = useSnapshotStore.getState();
        store.deleteSnapshot(id);
        return true;
      }

      const result = await api.snapshot.delete(id);
      if (result.success) {
        const store = useSnapshotStore.getState();
        const snapshot = store.getSnapshot(id);
        store.deleteSnapshot(id);

        notificationService.notify(
          '🗑 Snapshot Deleted',
          `"${snapshot?.name || 'Unknown'}" was removed`,
          'info',
          'Snapshots'
        );
        return true;
      }

      return false;
    } catch (error) {
      console.error('Failed to delete snapshot:', error);
      return false;
    }
  }

  // ============================================================
  // RENAME SNAPSHOT
  // ============================================================
  async renameSnapshot(id: string, newName: string): Promise<boolean> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        useSnapshotStore.getState().renameSnapshot(id, newName);
        return true;
      }

      const result = await api.snapshot.rename(id, newName);
      if (result.success) {
        useSnapshotStore.getState().renameSnapshot(id, newName);
        return true;
      }

      return false;
    } catch (error) {
      console.error('Failed to rename snapshot:', error);
      return false;
    }
  }

  // ============================================================
  // STAR / UNSTAR
  // ============================================================
  async starSnapshot(id: string): Promise<boolean> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        useSnapshotStore.getState().starSnapshot(id);
        return true;
      }

      const result = await api.snapshot.star(id);
      if (result.success) {
        useSnapshotStore.getState().starSnapshot(id);
        return true;
      }

      return false;
    } catch (error) {
      console.error('Failed to star snapshot:', error);
      return false;
    }
  }

  async unstarSnapshot(id: string): Promise<boolean> {
    try {
      const api = window.electronAPI;
      if (!api || !api.snapshot) {
        useSnapshotStore.getState().unstarSnapshot(id);
        return true;
      }

      const result = await api.snapshot.unstar(id);
      if (result.success) {
        useSnapshotStore.getState().unstarSnapshot(id);
        return true;
      }

      return false;
    } catch (error) {
      console.error('Failed to unstar snapshot:', error);
      return false;
    }
  }

  // ============================================================
  // HELPERS
  // ============================================================
  private getProjectIdFromPath(workspacePath: string): string {
    const sanitized = workspacePath
      .replace(/[/\\:]/g, '_')
      .replace(/__+/g, '_')
      .replace(/^_+|_+$/g, '');
    return `project_${sanitized}`;
  }

  getSuggestedNames(currentProject?: string): string[] {
    const now = new Date();
    const dateStr = now.toLocaleDateString();
    const timeStr = now.toLocaleTimeString();

    return [
      `Before ${currentProject || 'Project'} Changes`,
      `${currentProject || 'Project'} - Working Version`,
      `Stable Version - ${dateStr}`,
      `Checkpoint - ${dateStr} ${timeStr}`,
      'Before Refactor',
      'Working State',
      'Clean Version',
    ];
  }

  getAvailableTags(): string[] {
    const snapshots = useSnapshotStore.getState().getSnapshots();
    const tagSet = new Set<string>();
    snapshots.forEach((s) => {
      if (s.tags) {
        s.tags.forEach((tag) => tagSet.add(tag));
      }
    });
    return Array.from(tagSet);
  }

  getCurrentProject(): string {
    const store = useSnapshotStore.getState();
    const projectId = store.getProjectId();
    if (projectId) {
      return projectId.split(/[/\\]/).pop() || 'Project';
    }
    return 'Project';
  }

  dispose() {
    // Cleanup if needed
  }
}

export const snapshotService = SnapshotService.getInstance();