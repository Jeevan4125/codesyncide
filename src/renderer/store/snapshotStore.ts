// src/renderer/store/snapshotStore.ts

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CodeSyncSnapshot, SnapshotFilter, SnapshotSortField, SnapshotSortOrder } from '../types/snapshot';

interface SnapshotState {
  snapshots: CodeSyncSnapshot[];
  currentSnapshotId: string | null;
  projectId: string | null;
  isLoading: boolean;
  error: string | null;
}

interface SnapshotActions {
  // CRUD
  addSnapshot: (snapshot: CodeSyncSnapshot) => void;
  updateSnapshot: (id: string, updates: Partial<Omit<CodeSyncSnapshot, 'id'>>) => void;
  deleteSnapshot: (id: string) => void;
  getSnapshot: (id: string) => CodeSyncSnapshot | undefined;
  getSnapshots: () => CodeSyncSnapshot[];
  setSnapshots: (snapshots: CodeSyncSnapshot[]) => void;
  clearSnapshots: () => void;

  // Selectors
  getFilteredSnapshots: (filter: SnapshotFilter) => CodeSyncSnapshot[];
  getSortedSnapshots: (snapshots: CodeSyncSnapshot[], sortBy: SnapshotSortField, order: SnapshotSortOrder) => CodeSyncSnapshot[];
  getStarredSnapshots: () => CodeSyncSnapshot[];
  getSnapshotCount: () => number;
  getLatestSnapshot: () => CodeSyncSnapshot | undefined;

  // Project
  setProjectId: (id: string) => void;
  getProjectId: () => string | null;

  // Actions
  starSnapshot: (id: string) => void;
  unstarSnapshot: (id: string) => void;
  renameSnapshot: (id: string, newName: string) => void;
  setCurrentSnapshot: (id: string | null) => void;
  getCurrentSnapshot: () => CodeSyncSnapshot | undefined;
}

type SnapshotStore = SnapshotState & SnapshotActions;

export const useSnapshotStore = create<SnapshotStore>()(
  persist(
    (set, get) => ({
      snapshots: [],
      currentSnapshotId: null,
      projectId: null,
      isLoading: false,
      error: null,

      // ===== CRUD =====
      addSnapshot: (snapshot) => {
        set((state) => ({
          snapshots: [snapshot, ...state.snapshots],
        }));
      },

      updateSnapshot: (id, updates) => {
        set((state) => ({
          snapshots: state.snapshots.map((s) =>
            s.id === id ? { ...s, ...updates } : s
          ),
        }));
      },

      deleteSnapshot: (id) => {
        set((state) => ({
          snapshots: state.snapshots.filter((s) => s.id !== id),
        }));
      },

      getSnapshot: (id) => {
        return get().snapshots.find((s) => s.id === id);
      },

      getSnapshots: () => {
        return get().snapshots;
      },

      setSnapshots: (snapshots) => {
        set({ snapshots });
      },

      clearSnapshots: () => {
        set({ snapshots: [] });
      },

      // ===== Selectors =====
      getFilteredSnapshots: (filter) => {
        let result = get().snapshots;

        if (filter.search) {
          const search = filter.search.toLowerCase();
          result = result.filter(
            (s) =>
              s.name.toLowerCase().includes(search) ||
              (s.description && s.description.toLowerCase().includes(search)) ||
              (s.tags && s.tags.some((tag) => tag.toLowerCase().includes(search))) ||
              new Date(s.createdAt).toLocaleDateString().includes(search)
          );
        }

        if (filter.starred) {
          result = result.filter((s) => s.isStarred);
        }

        if (filter.hasTasks) {
          result = result.filter((s) => s.taskIds && s.taskIds.length > 0);
        }

        if (filter.tag) {
          result = result.filter((s) => s.tags && s.tags.includes(filter.tag!));
        }

        if (filter.date === 'today') {
          const now = new Date();
          now.setHours(0, 0, 0, 0);
          result = result.filter((s) => s.createdAt >= now.getTime());
        } else if (filter.date === 'week') {
          const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
          result = result.filter((s) => s.createdAt >= weekAgo);
        } else if (filter.date === 'month') {
          const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
          result = result.filter((s) => s.createdAt >= monthAgo);
        }

        return result;
      },

      getSortedSnapshots: (snapshots, sortBy, order) => {
        const sorted = [...snapshots];
        sorted.sort((a, b) => {
          let comparison = 0;
          switch (sortBy) {
            case 'createdAt':
              comparison = a.createdAt - b.createdAt;
              break;
            case 'name':
              comparison = a.name.localeCompare(b.name);
              break;
            case 'fileCount':
              comparison = a.fileCount - b.fileCount;
              break;
            case 'size':
              comparison = (a.totalSize || 0) - (b.totalSize || 0);
              break;
            default:
              comparison = 0;
          }
          return order === 'asc' ? comparison : -comparison;
        });
        return sorted;
      },

      getStarredSnapshots: () => {
        return get().snapshots.filter((s) => s.isStarred);
      },

      getSnapshotCount: () => {
        return get().snapshots.length;
      },

      getLatestSnapshot: () => {
        const snapshots = get().snapshots;
        if (snapshots.length === 0) return undefined;
        return snapshots.reduce((a, b) => a.createdAt > b.createdAt ? a : b);
      },

      // ===== Project =====
      setProjectId: (id) => {
        set({ projectId: id });
      },

      getProjectId: () => {
        return get().projectId;
      },

      // ===== Actions =====
      starSnapshot: (id) => {
        get().updateSnapshot(id, { isStarred: true });
      },

      unstarSnapshot: (id) => {
        get().updateSnapshot(id, { isStarred: false });
      },

      renameSnapshot: (id, newName) => {
        get().updateSnapshot(id, { name: newName });
      },

      setCurrentSnapshot: (id) => {
        set({ currentSnapshotId: id });
      },

      getCurrentSnapshot: () => {
        const id = get().currentSnapshotId;
        return id ? get().getSnapshot(id) : undefined;
      },
    }),
    {
      name: 'codesync-snapshots',
      storage: createJSONStorage(() => ({
        getItem: async (name) => {
          if (window.electronAPI?.getStore) {
            return window.electronAPI.getStore(name);
          }
          return localStorage.getItem(name);
        },
        setItem: async (name, value) => {
          if (window.electronAPI?.setStore) {
            return window.electronAPI.setStore(name, value);
          }
          localStorage.setItem(name, value);
        },
        removeItem: async (name) => {
          if (window.electronAPI?.setStore) {
            return window.electronAPI.setStore(name, null);
          }
          localStorage.removeItem(name);
        },
      })),
      partialize: (state) => ({
        snapshots: state.snapshots.map(s => ({
          ...s,
          // Only persist metadata, not file contents
          // File contents are stored in Electron's userData
        })),
        projectId: state.projectId,
      }),
    }
  )
);