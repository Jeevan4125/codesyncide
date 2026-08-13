import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TerminalProfile = 'pwsh' | 'powershell' | 'cmd' | 'bash' | 'zsh';
export type PanelTab = 'terminal' | 'problems' | 'output' | 'debug' | 'ports';
export type TerminalStatus = 'running' | 'exited' | 'starting' | 'stopping' | 'error';

export interface TerminalSession {
  id: string;
  title: string;
  profile: TerminalProfile;
  status: TerminalStatus;
  currentPath?: string;
  pid?: number;
  cwd?: string;
  exitCode?: number;
  createdAt: number;
  isPinned?: boolean;
  parentId?: string; // For split terminals
  layout?: 'horizontal' | 'vertical';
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
  addTerminal: (profile?: TerminalProfile, cwd?: string, parentId?: string) => string;
  closeTerminal: (id: string) => void;
  setActiveTerminal: (id: string) => void;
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

const DEFAULT_PANEL_HEIGHT = 150;
const DEFAULT_SETTINGS = {
  fontFamily: 'Consolas, "Courier New", monospace',
  fontSize: 13,
  lineHeight: 1.5,
  cursorStyle: 'block' as const,
  cursorBlink: true,
  scrollback: 5000,
  theme: 'CodeSync Dark',
};

export const useTerminalStore = create<TerminalStore>()(
  persist(
    (set, get) => ({
      terminals: [],
      activeTerminalId: null,
      selectedProfile: 'pwsh',
      activePanelTab: 'terminal',
      isPanelCollapsed: false,
      isPanelMaximized: false,
      panelHeight: DEFAULT_PANEL_HEIGHT,
      isVisible: false,
      layout: [],
      settings: DEFAULT_SETTINGS,

      addTerminal: (profile?: TerminalProfile, cwd?: string, parentId?: string) => {
        const selectedProfile = profile || get().selectedProfile;
        const id = generateId();
        const title = getDefaultTitle(selectedProfile);
        const workspacePath = cwd || getWorkspacePath() || undefined;
        
        console.log(`[TerminalStore] Creating terminal with cwd: ${workspacePath || 'default'}`);
        
        const newTerminal: TerminalSession = {
          id,
          title,
          profile: selectedProfile,
          status: 'starting',
          cwd: workspacePath,
          createdAt: Date.now(),
          parentId,
        };

        set((state) => {
          const shouldActivate = state.terminals.length === 0 || state.activeTerminalId === null;
          
          return {
            terminals: [...state.terminals, newTerminal],
            activeTerminalId: shouldActivate ? id : state.activeTerminalId,
            isVisible: true,
          };
        });

        // Create real terminal process via Electron
        const api = (window as any).electronAPI;
        if (api && api.terminal) {
          api.terminal.create(id, {
            profile: selectedProfile,
            cwd: workspacePath,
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
          const newActiveId = state.activeTerminalId === id 
            ? (newTerminals.length > 0 ? newTerminals[newTerminals.length - 1].id : null)
            : state.activeTerminalId;
          
          return {
            terminals: newTerminals,
            activeTerminalId: newActiveId,
            isVisible: newTerminals.length > 0 ? state.isVisible : false,
          };
        });
      },

      setActiveTerminal: (id: string) => {
        set({ activeTerminalId: id });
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
          const cwd = sourceTerminal.cwd || getWorkspacePath() || undefined;
          console.log(`[TerminalStore] Splitting terminal ${sourceId}, direction: ${direction}, inheriting cwd: ${cwd}`);
          const newId = get().addTerminal(sourceTerminal.profile, cwd, sourceId);
          set({ activeTerminalId: newId });
          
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
        
        // Kill existing process
        get().killTerminal(id);
        
        // Create new process
        const api = (window as any).electronAPI;
        if (api && api.terminal) {
          get().updateTerminalStatus(id, 'starting');
          
          api.terminal.create(id, {
            profile: terminal.profile,
            cwd: terminal.cwd || getWorkspacePath() || undefined,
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
              console.error(`Failed to restart terminal ${id}:`, result?.error);
              get().updateTerminalStatus(id, 'error');
            }
          }).catch((err: Error) => {
            console.error(`Error restarting terminal ${id}:`, err);
            get().updateTerminalStatus(id, 'error');
          });
        }
      },

      duplicateTerminal: (id: string) => {
        const terminal = get().terminals.find(t => t.id === id);
        if (!terminal) return;
        
        const newId = get().addTerminal(terminal.profile, terminal.cwd);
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
      partialize: (state) => ({
        settings: state.settings,
        selectedProfile: state.selectedProfile,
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