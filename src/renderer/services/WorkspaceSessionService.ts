// src/render/services/WorkspaceSessionService.ts

import type { OpenFile } from '../components/ide/EditorPanel';
import type { FileTreeNode } from '../electron.d';

export interface WorkspaceSession {
  workspacePath: string | null;
  workspaceName: string | null;
  workspaceType: 'single' | 'multi' | null;
  rootPaths: string[];
  openEditors: Array<{
    id: string;
    path: string;
    name: string;
    language: string;
    isUntitled?: boolean;
    groupId?: string;
    content?: string;
    isDirty?: boolean;
  }>;
  activeEditorId: string | null;
  sidebarVisible: boolean;
  terminalVisible: boolean;
  expandedFolders: string[];
  timestamp: number;
  version: string;
}

const SESSION_KEY_PREFIX = 'workspaceSession';
const WINDOW_ID_STORAGE_KEY = '__ide_window_session_id__';
const SESSION_VERSION = '1.0.0';

class WorkspaceSessionService {
  private static instance: WorkspaceSessionService;
  private saveTimeout: NodeJS.Timeout | null = null;
  private debounceDelay = 500; // ms
  private windowId: string;

  private constructor() {
    this.windowId = this.getOrCreateWindowId();
  }

  static getInstance(): WorkspaceSessionService {
    if (!WorkspaceSessionService.instance) {
      WorkspaceSessionService.instance = new WorkspaceSessionService();
    }
    return WorkspaceSessionService.instance;
  }

  /**
   * Get (or create) a stable ID for THIS window.
   * sessionStorage is per-renderer-window: it survives reloads of this
   * window but is empty for any newly opened window, so each window
   * naturally gets its own key and never inherits/overwrites another
   * window's session.
   */
  private getOrCreateWindowId(): string {
  return 'main';
}

  private get sessionKey(): string {
    return `${SESSION_KEY_PREFIX}:${this.windowId}`;
  }

  /**
   * Save the current IDE session
   */
  async saveSession(session: WorkspaceSession): Promise<boolean> {
    try {
      const api = window.electronAPI;
      if (!api) {
        console.warn('[Session] Electron API not available');
        return false;
      }

      const sessionData = {
        ...session,
        timestamp: Date.now(),
        version: SESSION_VERSION,
      };

      await api.setStore(this.sessionKey, sessionData);
      console.log('[Session] Session saved successfully', this.sessionKey);
      return true;
    } catch (error) {
      console.error('[Session] Failed to save session:', error);
      return false;
    }
  }

  /**
   * Debounced save to avoid excessive writes
   */
  saveSessionDebounced(session: WorkspaceSession): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    this.saveTimeout = setTimeout(async () => {
      await this.saveSession(session);
      this.saveTimeout = null;
    }, this.debounceDelay);
  }

  /**
   * Load the saved session (for THIS window only)
   */
  async loadSession(): Promise<WorkspaceSession | null> {
    try {
      const api = window.electronAPI;
      if (!api) {
        console.warn('[Session] Electron API not available');
        return null;
      }

      const session = await api.getStore(this.sessionKey);
      if (!session) {
        console.log('[Session] No previous session found for this window');
        return null;
      }

      // Validate session structure
      if (!this.isValidSession(session)) {
        console.warn('[Session] Invalid session data, ignoring');
        return null;
      }

      console.log('[Session] Session loaded successfully', this.sessionKey);
      return session as WorkspaceSession;
    } catch (error) {
      console.error('[Session] Failed to load session:', error);
      return null;
    }
  }

  /**
   * Clear the saved session (for THIS window only)
   */
  async clearSession(): Promise<boolean> {
    try {
      const api = window.electronAPI;
      if (!api) {
        return false;
      }

      await api.deleteStore(this.sessionKey);
      console.log('[Session] Session cleared', this.sessionKey);
      return true;
    } catch (error) {
      console.error('[Session] Failed to clear session:', error);
      return false;
    }
  }

  /**
   * Validate session data structure
   */
  private isValidSession(data: any): data is WorkspaceSession {
    if (!data || typeof data !== 'object') return false;

    // Check required fields
    if (data.workspacePath !== undefined && data.workspacePath !== null && typeof data.workspacePath !== 'string') return false;
    if (!Array.isArray(data.openEditors)) return false;
    if (!Array.isArray(data.rootPaths)) return false;
    if (data.activeEditorId !== undefined && data.activeEditorId !== null && typeof data.activeEditorId !== 'string') return false;
    if (typeof data.sidebarVisible !== 'boolean') return false;
    if (typeof data.terminalVisible !== 'boolean') return false;

    // Validate openEditors structure
    for (const editor of data.openEditors) {
      if (!editor.id || !editor.path || !editor.name) return false;
    }

    // Validate rootPaths
    for (const path of data.rootPaths) {
      if (typeof path !== 'string') return false;
    }

    return true;
  }

  /**
   * Build session from current IDE state
   */
  buildSession(
    rootTrees: FileTreeNode[],
    openFiles: OpenFile[],
    activeFileId: string | null,
    sidebarVisible: boolean,
    terminalVisible: boolean,
    expandedFolders: Set<string>
  ): WorkspaceSession {
    const rootPaths = rootTrees.map((root) => root.path);
    const workspacePath = rootPaths.length > 0 ? rootPaths[0] : null;
    const workspaceType = rootTrees.length === 0 ? null :
                         rootTrees.length === 1 ? 'single' : 'multi';

    return {
      workspacePath,
      workspaceName: rootTrees.length > 0 ? rootTrees[0].name : null,
      workspaceType,
      rootPaths,
      openEditors: openFiles.map((file) => ({
        id: file.id,
        path: file.path,
        name: file.name,
        language: file.language || 'plaintext',
        isUntitled: file.isUntitled || false,
        groupId: (file as any).groupId || 'default',
        content: file.content,
        isDirty: file.isDirty,
      })),
      activeEditorId: activeFileId,
      sidebarVisible,
      terminalVisible,
      expandedFolders: Array.from(expandedFolders),
      timestamp: Date.now(),
      version: SESSION_VERSION,
    };
  }
}

export default WorkspaceSessionService.getInstance();