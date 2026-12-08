import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TerminalProfile = 'pwsh' | 'powershell' | 'cmd' | 'bash' | 'zsh';
export type PanelTab = 'terminal' | 'problems' | 'output' | 'debug' | 'ports';
export type TerminalStatus = 'running' | 'exited' | 'starting' | 'stopping' | 'error';
export type TerminalIcon = 'terminal' | 'code' | 'cpu' | 'database';
export type TerminalColor = 'default' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';
export type TerminalPlacement = 'panel' | 'editor';

export interface TerminalSession {
  id: string;
  title: string;
  profile: TerminalProfile;
  status: TerminalStatus;
  currentPath?: string;
  workspacePath?: string | null;
  pid?: number;
  cwd?: string;
  exitCode?: number;
  createdAt: number;
  isPinned?: boolean;
  parentId?: string; // For split terminals
  layout?: 'horizontal' | 'vertical';
  color?: TerminalColor;
  icon?: TerminalIcon;
  sizeToContent?: boolean;
  placement?: TerminalPlacement;
}

export interface TerminalLayout {
  id: string;
  type: 'tab' | 'split';
  children?: TerminalLayout[];
  terminalId?: string;
  size?: number; // Percentage
  direction?: 'horizontal' | 'vertical';
}

interface TerminalStore {
  // Terminal state
  terminals: TerminalSession[];
  activeTerminalId: string | null;
  activeEditorTerminalId: string | null;
  selectedProfile: TerminalProfile;
  
  // Panel state
  activePanelTab: PanelTab;
  isPanelCollapsed: boolean;
  isPanelMaximized: boolean;
  panelHeight: number;
  isVisible: boolean;
  
  // Layout state
  layout: TerminalLayout[];
  
  // Settings
  settings: {
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
    cursorStyle: 'block' | 'underline' | 'bar';
    cursorBlink: boolean;
    scrollback: number;
    theme: string;
  };
  
  // Terminal Actions
  addTerminal: (
    profile?: TerminalProfile,
    cwd?: string,
    parentId?: string,
    workspacePath?: string | null,
    placement?: TerminalPlacement,
  ) => string;
  ensureTerminal: (cwd?: string) => string;
  ensureWorkspaceTerminal: (workspacePath: string | null) => string;
  closeTerminal: (id: string) => void;
  setActiveTerminal: (id: string) => void;
  setActiveEditorTerminal: (id: string) => void;
  moveTerminal: (id: string, placement: TerminalPlacement) => void;
  killTerminal: (id: string) => void;
  clearTerminal: (id: string) => void;
  splitTerminal: (sourceId?: string, direction?: 'horizontal' | 'vertical') => void;
  renameTerminal: (id: string, title: string) => void;
  restartTerminal: (id: string) => void;
  duplicateTerminal: (id: string) => void;
  setSelectedProfile: (profile: TerminalProfile) => void;
  updateTerminalStatus: (id: string, status: TerminalStatus, exitCode?: number) => void;
  updateTerminalCwd: (id: string, cwd: string) => void;
  updateTerminalPid: (id: string, pid: number) => void;
  updateTerminalTitle: (id: string, title: string) => void;
  updateTerminalAppearance: (
    id: string,
    appearance: Partial<Pick<TerminalSession, 'color' | 'icon' | 'sizeToContent'>>
  ) => void;
  
  // Panel Actions
  setActivePanelTab: (tab: PanelTab) => void;
  toggleCollapse: () => void;
  toggleMaximize: () => void;
  setPanelHeight: (height: number) => void;
  hidePanel: () => void;
  showPanel: () => void;
  
  // Settings Actions
  updateSettings: (settings: Partial<TerminalStore['settings']>) => void;
}

let terminalIdCounter = 0;

const generateId = () => `terminal-${Date.now()}-${++terminalIdCounter}`;

const getDefaultTitle = (profile: TerminalProfile): string => {
  const titles: Record<TerminalProfile, string> = {
    pwsh: 'PowerShell 7',
    powershell: 'PowerShell',
    cmd: 'Command Prompt',
    bash: 'Bash',
    zsh: 'Zsh',
  };
  return titles[profile] || 'Terminal';
};

const getWorkspacePath = (): string | null => {
  try {
    const stored = localStorage.getItem('workspacePath');
    if (stored) {
      return JSON.parse(stored);
    }
    return null;
  } catch {
    return null;
  }
};

const normalizeWorkspacePath = (workspacePath: string | null | undefined): string | null =>
  workspacePath?.replace(/[\\/]+$/, '').replace(/\//g, '\\').toLowerCase() || null;

const DEFAULT_PANEL_HEIGHT = 125;
const DEFAULT_TERMINAL_FONT = '"Cascadia Mono", "Cascadia Code", Consolas, monospace';
const DEFAULT_SETTINGS = {
  fontFamily: DEFAULT_TERMINAL_FONT,
  fontSize: 13,
  lineHeight: 1,
  cursorStyle: 'bar' as const,
  cursorBlink: false,
  scrollback: 5000,
  theme: 'CodeSync Dark',
};

export const useTerminalStore = create<TerminalStore>()(
  persist(
    (set, get) => ({
      terminals: [],
      activeTerminalId: null,
      activeEditorTerminalId: null,
      selectedProfile: 'pwsh',
      activePanelTab: 'terminal',
      isPanelCollapsed: false,
      isPanelMaximized: false,
      panelHeight: DEFAULT_PANEL_HEIGHT,
      isVisible: false,
      layout: [],
      settings: DEFAULT_SETTINGS,

      ensureTerminal: (cwd?: string) => {
        const state = get();
        const existingTerminal = state.terminals.find(
          (terminal) => terminal.id === state.activeTerminalId
        ) || state.terminals[0];

        if (existingTerminal) {
          if (state.activeTerminalId !== existingTerminal.id) {
            set({ activeTerminalId: existingTerminal.id });
          }
          return existingTerminal.id;
        }

        return get().addTerminal(undefined, cwd);
      },

      ensureWorkspaceTerminal: (workspacePath: string | null) => {
        const targetPath = normalizeWorkspacePath(workspacePath);
        const matchingTerminal = get().terminals.find(
          (terminal) =>
            terminal.placement !== 'editor' &&
            normalizeWorkspacePath(
              terminal.workspacePath !== undefined ? terminal.workspacePath : terminal.cwd
            ) === targetPath &&
            terminal.status !== 'exited' &&
            terminal.status !== 'error'
        );

        if (matchingTerminal) {
          if (get().activeTerminalId !== matchingTerminal.id) {
            set({ activeTerminalId: matchingTerminal.id });
          }
          return matchingTerminal.id;
        }

        const id = get().addTerminal(
          undefined,
          workspacePath || undefined,
          undefined,
          workspacePath
        );
        set({ activeTerminalId: id });
        return id;
      },

      addTerminal: (
        profile?: TerminalProfile,
        cwd?: string,
        parentId?: string,
        workspacePath?: string | null,
        placement: TerminalPlacement = 'panel',
      ) => {
        const selectedProfile = profile || get().selectedProfile;
        const id = generateId();
        const title = getDefaultTitle(selectedProfile);
        const terminalWorkspacePath = workspacePath === undefined ? getWorkspacePath() : workspacePath;
        const terminalCwd = cwd || terminalWorkspacePath || undefined;
        
        console.log(`[TerminalStore] Creating terminal with cwd: ${terminalCwd || 'default'}`);

        const newTerminal: TerminalSession = {
          id,
          title,
          profile: selectedProfile,
          status: 'starting',
          placement,
          cwd: terminalCwd,
          workspacePath: terminalWorkspacePath,
          createdAt: Date.now(),
          parentId,
        };

        set((state) => {
          return {
            terminals: [...state.terminals, newTerminal],
            activeTerminalId: placement === 'panel' ? id : state.activeTerminalId,
            activeEditorTerminalId: placement === 'editor' ? id : state.activeEditorTerminalId,
            isVisible: placement === 'panel' ? true : state.isVisible,
          };
        });
        if (placement === 'panel') {
          set({ activePanelTab: 'terminal' });
          window.dispatchEvent(new CustomEvent('terminal:reveal'));
        }

        // Create real terminal process via Electron
        const api = (window as any).electronAPI;
        if (api && api.terminal) {
          api.terminal.create(id, {
            profile: selectedProfile,
            cwd: terminalCwd,
            workspacePath: terminalWorkspacePath,
            cols: 80,
            rows: 24,
          }).then((result: any) => {
            if (result && result.success) {
              get().updateTerminalPid(id, result.pid);
              if (result.cwd) {
                get().updateTerminalCwd(id, result.cwd);
              }
              get().updateTerminalStatus(id, 'running');
            } else {
              console.error(`Failed to create terminal ${id}:`, result?.error);
              get().updateTerminalStatus(id, 'error');
            }
          }).catch((err: Error) => {
            console.error(`Error creating terminal ${id}:`, err);
            get().updateTerminalStatus(id, 'error');
          });
        } else {
          console.error('Electron API not available - terminal create failed');
          get().updateTerminalStatus(id, 'error');
        }

        return id;
      },

      closeTerminal: (id: string) => {
        get().killTerminal(id);
        
        set((state) => {
          const newTerminals = state.terminals.filter(t => t.id !== id);
          const panelTerminals = newTerminals.filter((terminal) => terminal.placement !== 'editor');
          const editorTerminals = newTerminals.filter((terminal) => terminal.placement === 'editor');
          const newActiveId = state.activeTerminalId === id || !panelTerminals.some((terminal) => terminal.id === state.activeTerminalId)
            ? (panelTerminals.length > 0 ? panelTerminals[panelTerminals.length - 1].id : null)
            : state.activeTerminalId;
          const newActiveEditorId = state.activeEditorTerminalId === id ||
            !editorTerminals.some((terminal) => terminal.id === state.activeEditorTerminalId)
            ? (editorTerminals.length > 0 ? editorTerminals[editorTerminals.length - 1].id : null)
            : state.activeEditorTerminalId;
          
          return {
            terminals: newTerminals,
            activeTerminalId: newActiveId,
            activeEditorTerminalId: newActiveEditorId,
            isVisible: state.isVisible,
          };
        });
      },

      setActiveTerminal: (id: string) => {
        set({ activeTerminalId: id });
      },

      setActiveEditorTerminal: (id: string) => {
        set({ activeEditorTerminalId: id });
      },

      moveTerminal: (id: string, placement: TerminalPlacement) => {
        set((state) => {
          const terminal = state.terminals.find((item) => item.id === id);
          if (!terminal) return state;
          if ((terminal.placement || 'panel') === placement) {
            return placement === 'editor'
              ? { activeEditorTerminalId: id }
              : { activeTerminalId: id };
          }
          const terminals = state.terminals.map((item) =>
            item.id === id ? { ...item, placement } : item
          );
          const panelTerminals = terminals.filter((item) => item.placement !== 'editor');
          const editorTerminals = terminals.filter((item) => item.placement === 'editor');
          const currentPanelSelectionExists = panelTerminals.some((item) => item.id === state.activeTerminalId);
          const currentEditorSelectionExists = editorTerminals.some((item) => item.id === state.activeEditorTerminalId);
          return {
            terminals,
            activeTerminalId: placement === 'panel'
              ? id
              : currentPanelSelectionExists
                ? state.activeTerminalId
                : (panelTerminals[panelTerminals.length - 1]?.id || null),
            activeEditorTerminalId: placement === 'editor'
              ? id
              : currentEditorSelectionExists
                ? state.activeEditorTerminalId
                : (editorTerminals[editorTerminals.length - 1]?.id || null),
          };
        });
      },

      killTerminal: (id: string) => {
        const api = (window as any).electronAPI;
        if (api && api.terminal) {
          api.terminal.kill(id).catch((err: Error) => {
            console.error(`Failed to kill terminal ${id}:`, err);
          });
        }
        set((state) => ({
          terminals: state.terminals.map(t => 
            t.id === id ? { ...t, status: 'exited' } : t
          ),
        }));
      },

      clearTerminal: (id: string) => {
        const api = (window as any).electronAPI;
        if (api && api.terminal) {
          api.terminal.clear(id).catch((err: Error) => {
            console.error(`Failed to clear terminal ${id}:`, err);
          });
        }
      },

      splitTerminal: (sourceId?: string, direction: 'horizontal' | 'vertical' = 'horizontal') => {
        const state = get();
        const sourceTerminal = sourceId 
          ? state.terminals.find(t => t.id === sourceId)
          : state.terminals.find(t => t.id === state.activeTerminalId);
        
        if (sourceTerminal) {
          const cwd = getWorkspacePath() || undefined;
          console.log(`[TerminalStore] Splitting terminal ${sourceId}, direction: ${direction}, inheriting cwd: ${cwd}`);
          const placement = sourceTerminal.placement || 'panel';
          const newId = get().addTerminal(sourceTerminal.profile, cwd, sourceId, getWorkspacePath(), placement);
          if (placement === 'editor') set({ activeEditorTerminalId: newId });
          else set({ activeTerminalId: newId });
          
          // Update layout
          set((state) => ({
            layout: [...state.layout, {
              id: newId,
              type: 'split',
              terminalId: newId,
              direction,
              size: 50,
            }]
          }));
        } else {
          const workspacePath = getWorkspacePath() || undefined;
          const newId = get().addTerminal(undefined, workspacePath);
          set({ activeTerminalId: newId });
        }
      },

      renameTerminal: (id: string, title: string) => {
        set((state) => ({
          terminals: state.terminals.map(t =>
            t.id === id ? { ...t, title: title.trim() || t.title } : t
          ),
        }));
      },

      restartTerminal: (id: string) => {
        const terminal = get().terminals.find(t => t.id === id);
        if (!terminal) return;
        
        console.log(`[TerminalStore] Restarting terminal ${id}`);
        
        const api = (window as any).electronAPI;
        if (api && api.terminal) {
          get().updateTerminalStatus(id, 'starting');
          void (async () => {
            const killResult = await api.terminal.kill(id);
            if (!killResult?.success && killResult?.error !== 'Terminal not found') {
              throw new Error(killResult?.error || `Failed to stop terminal ${id} before restarting.`);
            }
            const result = await api.terminal.create(id, {
              profile: terminal.profile,
              cwd: terminal.cwd || (
                terminal.workspacePath === undefined
                  ? getWorkspacePath() || undefined
                  : terminal.workspacePath || undefined
              ),
              workspacePath: terminal.workspacePath,
              cols: 80,
              rows: 24,
            });
            if (result && result.success) {
              get().updateTerminalPid(id, result.pid);
              if (result.cwd) {
                get().updateTerminalCwd(id, result.cwd);
              }
              get().updateTerminalStatus(id, 'running');
            } else {
              console.error(`Failed to restart terminal ${id}:`, result?.error);
              get().updateTerminalStatus(id, 'error');
            }
          })().catch((err: Error) => {
            console.error(`Error restarting terminal ${id}:`, err);
            get().updateTerminalStatus(id, 'error');
          });
        }
      },

      duplicateTerminal: (id: string) => {
        const terminal = get().terminals.find(t => t.id === id);
        if (!terminal) return;
        
        const newId = get().addTerminal(
          terminal.profile,
          terminal.cwd,
          undefined,
          terminal.workspacePath,
          terminal.placement || 'panel',
        );
        const newTitle = `${terminal.title} (Copy)`;
        get().renameTerminal(newId, newTitle);
      },

      setSelectedProfile: (profile: TerminalProfile) => {
        set({ selectedProfile: profile });
        try {
          localStorage.setItem('terminalSelectedProfile', JSON.stringify(profile));
        } catch (e) {}
      },

      updateTerminalStatus: (id: string, status: TerminalStatus, exitCode?: number) => {
        set((state) => ({
          terminals: state.terminals.map(t =>
            t.id === id ? { ...t, status, exitCode } : t
          ),
        }));
      },

      updateTerminalCwd: (id: string, cwd: string) => {
        set((state) => ({
          terminals: state.terminals.map(t =>
            t.id === id ? { ...t, cwd, currentPath: cwd } : t
          ),
        }));
      },

      updateTerminalPid: (id: string, pid: number) => {
        set((state) => ({
          terminals: state.terminals.map(t =>
            t.id === id ? { ...t, pid } : t
          ),
        }));
      },

      updateTerminalTitle: (id: string, title: string) => {
        set((state) => ({
          terminals: state.terminals.map(t =>
            t.id === id ? { ...t, title } : t
          ),
        }));
      },

      updateTerminalAppearance: (id, appearance) => {
        set((state) => ({
          terminals: state.terminals.map((terminal) =>
            terminal.id === id ? { ...terminal, ...appearance } : terminal
          ),
        }));
      },

      setActivePanelTab: (tab: PanelTab) => {
        set({ activePanelTab: tab });
      },

      toggleCollapse: () => {
        set((state) => ({ 
          isPanelCollapsed: !state.isPanelCollapsed,
          isPanelMaximized: state.isPanelCollapsed ? state.isPanelMaximized : false
        }));
      },

      toggleMaximize: () => {
        set((state) => ({ 
          isPanelMaximized: !state.isPanelMaximized,
          isPanelCollapsed: state.isPanelMaximized ? state.isPanelCollapsed : false
        }));
      },

      setPanelHeight: (height: number) => {
        set({ panelHeight: height });
      },

      hidePanel: () => {
        set({ isVisible: false });
      },

      showPanel: () => {
        set({ isVisible: true });
      },

      updateSettings: (settings: Partial<TerminalStore['settings']>) => {
        set((state) => ({
          settings: { ...state.settings, ...settings }
        }));
      },
    }),
    {
      name: 'terminal-storage',
      version: 3,
      migrate: (persistedState, version) => {
        const persisted = persistedState && typeof persistedState === 'object'
          ? persistedState as {
              settings?: Partial<TerminalStore['settings']>;
              selectedProfile?: TerminalProfile;
              panelHeight?: number;
            }
          : {};
        return {
          ...persisted,
          ...(version < 1 && persisted.settings
            ? {
                settings: {
                  ...persisted.settings,
                  fontFamily: DEFAULT_TERMINAL_FONT,
                  fontSize: 13,
                  lineHeight: 1,
                },
              }
            : {}),
          panelHeight: version < 3 && persisted.panelHeight === 150
            ? DEFAULT_PANEL_HEIGHT
            : Number.isFinite(persisted.panelHeight) && persisted.panelHeight! > 0
              ? persisted.panelHeight
              : DEFAULT_PANEL_HEIGHT,
        } as {
          settings?: Partial<TerminalStore['settings']>;
          selectedProfile?: TerminalProfile;
          panelHeight: number;
        };
      },
      partialize: (state) => ({
        settings: state.settings,
        selectedProfile: state.selectedProfile,
        panelHeight: state.panelHeight,
      }),
    }
  )
);

// Initialize selected profile from localStorage
const savedProfile = localStorage.getItem('terminalSelectedProfile');
if (savedProfile) {
  try {
    const profile = JSON.parse(savedProfile) as TerminalProfile;
    useTerminalStore.setState({ selectedProfile: profile });
  } catch (e) {}
}