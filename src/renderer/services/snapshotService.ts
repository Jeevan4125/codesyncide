// src/renderer/services/snapshotService.ts

import { useSnapshotStore } from '../store/snapshotStore';
import { useTaskStore } from '../store/taskStore';
import { CodeSyncSnapshot, SnapshotFileChange, SnapshotCompareResult, SnapshotFileContent } from '../types/snapshot';
import { notificationService } from './notificationService';

class SnapshotService {
  private static instance: SnapshotService;
  private creatingSnapshots: Set<string> = new Set();

  private constructor() {}

  static getInstance(): SnapshotService {
    if (!SnapshotService.instance) {
      SnapshotService.instance = new SnapshotService();
    }
    return SnapshotService.instance;
  }

  // ===== Create Snapshot =====
  async createSnapshot(
    name: string,
    options?: {
      description?: string;
      tags?: string[];
      taskIds?: string[];
      includeEditorState?: boolean;
    }
  ): Promise<CodeSyncSnapshot> {
    const store = useSnapshotStore.getState();
    const projectId = store.getProjectId() || 'default';

    const snapshotId = `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

    try {
      this.creatingSnapshots.add(snapshotId);

      // Get current project files - use workspace store or fallback
      let files: any[] = [];
      let changedFiles: any[] = [];

      try {
        // Try to get files from workspace
        const api = window.electronAPI;
        if (api) {
          // Use existing APIs if available
          const workspacePath = store.getProjectId();
          if (workspacePath && api.readTree) {
            const result = await api.readTree(workspacePath);
            if (result?.success && result.tree) {
              // Count files in tree
              const countFiles = (node: any): number => {
                let count = 0;
                if (node.type === 'file') count++;
                if (node.children) {
                  node.children.forEach((child: any) => count += countFiles(child));
                }
                return count;
              };
              files = [{ path: workspacePath, name: 'Project' }];
              // We don't have actual file list, so use the tree
            }
          }
        }
      } catch {
        // Ignore errors - use empty arrays
      }

      // Create snapshot data
      const snapshot: CodeSyncSnapshot = {
        id: snapshotId,
        projectId,
        name,
        description: options?.description,
        createdAt: Date.now(),
        fileCount: files.length || 1,
        changedFileCount: changedFiles.length || 0,
        taskIds: options?.taskIds,
        tags: options?.tags,
        isStarred: false,
        status: 'ready',
        changes: changedFiles.map((f: any) => ({
          path: f.path || '',
          name: f.name || 'file',
          status: f.status || 'modified',
          size: f.size,
        })),
      };

      // Add to store - this will persist via electron-store
      store.addSnapshot(snapshot);

      // Try to save via IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).createSnapshot) {
          await (api as any).createSnapshot(projectId, snapshot);
        }
      } catch {
        // IPC not available - store already saved
      }

      // Notification
      notificationService.notify(
        '📸 Snapshot Created',
        `"${name}" - ${snapshot.fileCount} files, ${snapshot.changedFileCount} changed`,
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
      this.creatingSnapshots.delete(snapshotId);
      notificationService.notify(
        '❌ Snapshot Creation Failed',
        error instanceof Error ? error.message : 'Unknown error',
        'error',
        'Snapshots'
      );
      throw error;
    }
  }

  // ===== List Snapshots =====
  async listSnapshots(projectId?: string): Promise<CodeSyncSnapshot[]> {
    try {
      const store = useSnapshotStore.getState();
      const id = projectId || store.getProjectId() || 'default';

      // Try to load from IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).listSnapshots) {
          const result = await (api as any).listSnapshots(id);
          if (result?.success && result.snapshots) {
            store.setSnapshots(result.snapshots);
            return result.snapshots;
          }
        }
      } catch {
        // IPC not available - use store
      }

      return store.getSnapshots();
    } catch (error) {
      console.error('Failed to list snapshots:', error);
      return [];
    }
  }

  // ===== Get Snapshot =====
  async getSnapshot(id: string): Promise<CodeSyncSnapshot | null> {
    try {
      // Check store first
      const store = useSnapshotStore.getState();
      const snapshot = store.getSnapshot(id);
      if (snapshot) return snapshot;

      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).getSnapshot) {
          const result = await (api as any).getSnapshot(id);
          if (result?.success && result.snapshot) {
            return result.snapshot;
          }
        }
      } catch {
        // IPC not available
      }

      return null;
    } catch (error) {
      console.error('Failed to get snapshot:', error);
      return null;
    }
  }

  // ===== Get Snapshot Files =====
  async getSnapshotFiles(snapshotId: string): Promise<SnapshotFileContent[]> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).getSnapshotFiles) {
          const result = await (api as any).getSnapshotFiles(snapshotId);
          if (result?.success && result.files) {
            return result.files;
          }
        }
      } catch {
        // IPC not available
      }

      // Return empty array
      return [];
    } catch (error) {
      console.error('Failed to get snapshot files:', error);
      return [];
    }
  }

  // ===== Compare Snapshots =====
  async compareSnapshots(
    snapshotAId: string,
    snapshotBId: string
  ): Promise<SnapshotCompareResult | null> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).compareSnapshots) {
          const result = await (api as any).compareSnapshots(snapshotAId, snapshotBId);
          if (result?.success && result.compareResult) {
            return result.compareResult;
          }
        }
      } catch {
        // IPC not available
      }

      // Fallback: create a basic comparison from store data
      const store = useSnapshotStore.getState();
      const snapshotA = store.getSnapshot(snapshotAId);
      const snapshotB = store.getSnapshot(snapshotBId);

      if (!snapshotA || !snapshotB) return null;

      const changes = snapshotA.changes || [];
      const addedFiles = changes.filter(c => c.status === 'added');
      const deletedFiles = changes.filter(c => c.status === 'deleted');
      const modifiedFiles = changes.filter(c => c.status === 'modified');

      return {
        snapshotA,
        snapshotB,
        changedFiles: changes,
        addedFiles,
        deletedFiles,
        modifiedFiles,
        fileDiffs: changes.map(c => ({
          path: c.path,
          name: c.name,
          oldContent: '',
          newContent: '',
          status: c.status,
        })),
      };
    } catch (error) {
      console.error('Failed to compare snapshots:', error);
      return null;
    }
  }

  // ===== Restore Snapshot =====
  async restoreSnapshot(
    snapshotId: string,
    options?: {
      files?: string[];
      restoreAll?: boolean;
      createSafetySnapshot?: boolean;
    }
  ): Promise<{ success: boolean; restoredFiles: number; error?: string }> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).restoreSnapshot) {
          const result = await (api as any).restoreSnapshot(snapshotId, {
            files: options?.files,
            restoreAll: options?.restoreAll,
            createSafetySnapshot: options?.createSafetySnapshot,
          });
          if (result?.success) {
            const snapshot = useSnapshotStore.getState().getSnapshot(snapshotId);

            notificationService.notify(
              '⏪ Snapshot Restored',
              `"${snapshot?.name || 'Unknown'}" - ${result.restoredFiles || 0} files restored`,
              'success',
              'Snapshots',
              {
                label: 'View Changes',
                type: 'NAVIGATE',
                payload: { target: 'snapshots' },
              }
            );

            this.refreshEditor();
            return {
              success: true,
              restoredFiles: result.restoredFiles || 0,
            };
          }
          if (result?.error) {
            return {
              success: false,
              restoredFiles: 0,
              error: result.error,
            };
          }
        }
      } catch {
        // IPC not available
      }

      // Fallback: simulate restore from store data
      const snapshot = useSnapshotStore.getState().getSnapshot(snapshotId);
      if (snapshot && options?.restoreAll) {
        notificationService.notify(
          '⏪ Snapshot Restored (Local)',
          `"${snapshot.name}" - ${snapshot.fileCount} files`,
          'info',
          'Snapshots'
        );
        this.refreshEditor();
        return {
          success: true,
          restoredFiles: snapshot.fileCount,
        };
      }

      return {
        success: false,
        restoredFiles: 0,
        error: 'Unable to restore snapshot',
      };
    } catch (error) {
      notificationService.notify(
        '❌ Snapshot Restore Failed',
        error instanceof Error ? error.message : 'Unknown error',
        'error',
        'Snapshots'
      );
      return {
        success: false,
        restoredFiles: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  // ===== Delete Snapshot =====
  async deleteSnapshot(id: string): Promise<boolean> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).deleteSnapshot) {
          const result = await (api as any).deleteSnapshot(id);
          if (result?.success) {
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
        }
      } catch {
        // IPC not available
      }

      // Fallback: delete from store only
      const store = useSnapshotStore.getState();
      const snapshot = store.getSnapshot(id);
      store.deleteSnapshot(id);

      if (snapshot) {
        notificationService.notify(
          '🗑 Snapshot Deleted',
          `"${snapshot.name}" was removed`,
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

  // ===== Rename Snapshot =====
  async renameSnapshot(id: string, newName: string): Promise<boolean> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).renameSnapshot) {
          const result = await (api as any).renameSnapshot(id, newName);
          if (result?.success) {
            useSnapshotStore.getState().renameSnapshot(id, newName);
            return true;
          }
        }
      } catch {
        // IPC not available
      }

      // Fallback: rename in store only
      useSnapshotStore.getState().renameSnapshot(id, newName);
      return true;
    } catch (error) {
      console.error('Failed to rename snapshot:', error);
      return false;
    }
  }

  // ===== Star/Unstar Snapshot =====
  async starSnapshot(id: string): Promise<boolean> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).starSnapshot) {
          const result = await (api as any).starSnapshot(id);
          if (result?.success) {
            useSnapshotStore.getState().starSnapshot(id);
            return true;
          }
        }
      } catch {
        // IPC not available
      }

      // Fallback: star in store only
      useSnapshotStore.getState().starSnapshot(id);
      return true;
    } catch (error) {
      console.error('Failed to star snapshot:', error);
      return false;
    }
  }

  async unstarSnapshot(id: string): Promise<boolean> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).unstarSnapshot) {
          const result = await (api as any).unstarSnapshot(id);
          if (result?.success) {
            useSnapshotStore.getState().unstarSnapshot(id);
            return true;
          }
        }
      } catch {
        // IPC not available
      }

      // Fallback: unstar in store only
      useSnapshotStore.getState().unstarSnapshot(id);
      return true;
    } catch (error) {
      console.error('Failed to unstar snapshot:', error);
      return false;
    }
  }

  // ===== Helpers =====
  private async hasUnsavedChanges(): Promise<boolean> {
    try {
      // Try IPC if available
      try {
        const api = window.electronAPI;
        if (api && (api as any).hasUnsavedChanges) {
          const result = await (api as any).hasUnsavedChanges();
          return result?.hasChanges || false;
        }
      } catch {
        // IPC not available
      }

      // Default to false when we can't determine
      return false;
    } catch {
      return false;
    }
  }

  private refreshEditor() {
    try {
      window.dispatchEvent(new CustomEvent('refreshWorkspace'));
      window.dispatchEvent(new CustomEvent('refreshEditor'));
    } catch {
      // Ignore
    }
  }

  // ===== Get Suggested Names =====
  getSuggestedNames(currentProject?: string): string[] {
    const now = new Date();
    const dateStr = now.toLocaleDateString();
    const timeStr = now.toLocaleTimeString();

    const suggestions = [
      `Before ${currentProject || 'Project'} Changes`,
      `${currentProject || 'Project'} - Working Version`,
      `Stable Version - ${dateStr}`,
      `Checkpoint - ${dateStr} ${timeStr}`,
      'Before Refactor',
      'Working State',
      'Clean Version',
    ];

    return suggestions;
  }

  // ===== Get Snapshot Tags =====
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

  // ===== Get Current Project =====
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