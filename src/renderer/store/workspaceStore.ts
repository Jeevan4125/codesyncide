import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WorkspaceStore {
  workspacePath: string | null;
  workspaceName: string | null;
  isLoading: boolean;
  error: string | null;
  
  setWorkspace: (path: string) => void;
  clearWorkspace: () => void;
  openFolder: (path: string) => Promise<{ success: boolean; error?: string }>;
  validateWorkspace: (path: string) => Promise<boolean>;
  getWorkspacePath: () => string | null;
}

export const useWorkspaceStore = create<WorkspaceStore>()(
  persist(
    (set, get) => ({
      workspacePath: null,
      workspaceName: null,
      isLoading: false,
      error: null,

      setWorkspace: (path: string) => {
        const name = path.split(/[\\/]/).pop() || path;
        console.log(`[WorkspaceStore] Setting workspace: ${path}, name: ${name}`);
        set({ 
          workspacePath: path, 
          workspaceName: name,
          error: null 
        });
        // Save to localStorage for terminal to use
        try {
          localStorage.setItem('workspacePath', JSON.stringify(path));
          localStorage.setItem('workspaceName', JSON.stringify(name));
        } catch (e) {
          console.error('[WorkspaceStore] Failed to save to localStorage:', e);
        }
        // Also save to Electron store for main process
        const api = (window as any).electronAPI;
        if (api && api.workspace) {
          api.workspace.set(path).catch((err: Error) => {
            console.error('[WorkspaceStore] Failed to save workspace to Electron:', err);
          });
        }
      },

      clearWorkspace: () => {
        console.log('[WorkspaceStore] Clearing workspace');
        set({ workspacePath: null, workspaceName: null, error: null });
        try {
          localStorage.removeItem('workspacePath');
          localStorage.removeItem('workspaceName');
        } catch (e) {
          console.error('[WorkspaceStore] Failed to clear localStorage:', e);
        }
        const api = (window as any).electronAPI;
        if (api && api.workspace) {
          api.workspace.clear().catch((err: Error) => {
            console.error('[WorkspaceStore] Failed to clear workspace in Electron:', err);
          });
        }
      },

      openFolder: async (path: string) => {
        console.log(`[WorkspaceStore] Opening folder: ${path}`);
        set({ isLoading: true, error: null });
        try {
          const isValid = await get().validateWorkspace(path);
          if (!isValid) {
            throw new Error('Invalid workspace path');
          }
          get().setWorkspace(path);
          set({ isLoading: false });
          return { success: true };
        } catch (error: any) {
          console.error('[WorkspaceStore] Failed to open folder:', error);
          set({ error: error.message, isLoading: false });
          return { success: false, error: error.message };
        }
      },

      validateWorkspace: async (path: string): Promise<boolean> => {
        const api = (window as any).electronAPI;
        if (!api) return false;
        try {
          const result = api.validatePath
            ? await api.validatePath(path)
            : await api.readTree(path);
          return result && result.success;
        } catch {
          return false;
        }
      },

      getWorkspacePath: () => {
        return get().workspacePath;
      },
    }),
    {
      name: 'workspace-storage',
      partialize: (state) => ({
        workspacePath: state.workspacePath,
        workspaceName: state.workspaceName,
      }),
    }
  )
);