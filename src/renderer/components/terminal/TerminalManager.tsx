import React, { useState, useEffect, useRef, useCallback } from "react";
import { useTerminalStore } from "../../store/terminalStore";
import { useWorkspaceStore } from "../../store/workspaceStore";
import TerminalView from "./TerminalView";
import TerminalTabs from "./TerminalTabs";
import { X, Plus, Terminal } from "lucide-react";

const TerminalManager: React.FC = () => {
  const {
    terminals,
    activeTerminalId,
    setActiveTerminal,
    closeTerminal,
    addTerminal,
    renameTerminal,
    splitTerminal,
    killTerminal,
    clearTerminal,
    isVisible,
    restartTerminal,
    duplicateTerminal,
  } = useTerminalStore();

  const { workspacePath } = useWorkspaceStore();

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; terminal: any } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const activeSession = terminals.find((t) => t.id === activeTerminalId) ?? terminals[0];

  // Auto-create terminal when panel becomes visible and no terminals exist
  useEffect(() => {
    if (isVisible && terminals.length === 0) {
      console.log('[TerminalManager] No terminals, creating one with workspace:', workspacePath);
      addTerminal(undefined, workspacePath || undefined);
    }
  }, [isVisible, terminals.length, addTerminal, workspacePath]);

  // Also create terminal on mount if panel is visible
  useEffect(() => {
    if (isVisible && terminals.length === 0) {
      console.log('[TerminalManager] Initial mount - creating terminal with workspace:', workspacePath);
      addTerminal(undefined, workspacePath || undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watch for workspace changes
  useEffect(() => {
    if (workspacePath && terminals.length === 0 && isVisible) {
      console.log('[TerminalManager] Workspace changed, creating terminal with new workspace:', workspacePath);
      addTerminal(undefined, workspacePath);
    }
  }, [workspacePath, terminals.length, addTerminal, isVisible]);

  // --- Effects ---
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    if (renamingId && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [renamingId]);

  useEffect(() => {
    const handleRenameEvent = (e: CustomEvent) => {
      const { id } = e.detail;
      const terminal = terminals.find(t => t.id === id);
      if (terminal) {
        setRenamingId(id);
        setDraftTitle(terminal.title);
      }
    };
    document.addEventListener('startRename', handleRenameEvent as EventListener);
    return () => document.removeEventListener('startRename', handleRenameEvent as EventListener);
  }, [terminals]);

  // --- Handlers ---
  const handleClear = () => { if (activeSession) clearTerminal(activeSession.id); };
  const handleKill = () => { if (activeSession) killTerminal(activeSession.id); };
  const handleSplit = () => splitTerminal(activeTerminalId || undefined);
  const handleRestart = () => { if (activeSession) restartTerminal(activeSession.id); };
  const handleDuplicate = () => { if (activeSession) duplicateTerminal(activeSession.id); };
  const handleNewTerminal = (profile?: string) => {
    console.log('[TerminalManager] Creating new terminal with workspace:', workspacePath);
    addTerminal(profile as any, workspacePath || undefined);
  };

  const handleTabContextMenu = (e: React.MouseEvent, terminal: any) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, terminal });
  };

  const commitRename = () => {
    if (renamingId) renameTerminal(renamingId, draftTitle);
    setRenamingId(null);
  };

  const cancelRename = () => setRenamingId(null);

  // --- Context Menu Actions ---
  const handleRenameFromContext = () => {
    if (contextMenu?.terminal) {
      setRenamingId(contextMenu.terminal.id);
      setDraftTitle(contextMenu.terminal.title);
    }
    setContextMenu(null);
  };

  const handleCloseFromContext = () => {
    if (contextMenu?.terminal) closeTerminal(contextMenu.terminal.id);
    setContextMenu(null);
  };

  const handleCloseOthers = () => {
    if (contextMenu?.terminal) {
      terminals.forEach(t => {
        if (t.id !== contextMenu.terminal.id) closeTerminal(t.id);
      });
    }
    setContextMenu(null);
  };

  const handleCloseAll = () => {
    terminals.forEach(t => closeTerminal(t.id));
    setContextMenu(null);
  };

  const handleSplitFromContext = () => {
    if (contextMenu?.terminal) {
      splitTerminal(contextMenu.terminal.id);
    }
    setContextMenu(null);
  };

  const handleRestartFromContext = () => {
    if (contextMenu?.terminal) {
      restartTerminal(contextMenu.terminal.id);
    }
    setContextMenu(null);
  };

  const handleDuplicateFromContext = () => {
    if (contextMenu?.terminal) {
      duplicateTerminal(contextMenu.terminal.id);
    }
    setContextMenu(null);
  };

  return (
    <div className="flex h-full w-full bg-[var(--vsc-panel-background)] flex-col">
      
      {/* Horizontal Terminal Tabs */}
      <div className="flex-shrink-0 border-b border-[var(--vsc-panel-border)]">
        <TerminalTabs
          terminals={terminals}
          activeTerminalId={activeTerminalId}
          onSelect={setActiveTerminal}
          onClose={closeTerminal}
          onNew={handleNewTerminal}
          onRename={renameTerminal}
          onContextMenu={handleTabContextMenu}
        />
      </div>

      {/* Terminal Output */}
      <div className="flex-1 min-h-0 bg-[var(--vsc-terminal-background)]">
        {activeSession ? (
          <TerminalView 
            session={activeSession}
            onRename={() => {
              setRenamingId(activeSession.id);
              setDraftTitle(activeSession.title);
            }}
            onKill={handleKill}
            onSplit={handleSplit}
            onRestart={handleRestart}
            onDuplicate={handleDuplicate}
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-[10px] text-[var(--vsc-description-foreground)]">
            No terminal open
          </div>
        )}
      </div>

      {/* Context Menu for Tabs */}
      {contextMenu && (
        <div 
          className="fixed bg-[var(--vsc-menu-background)] border border-[var(--vsc-menu-border)] rounded shadow-lg z-50 min-w-[160px] py-1"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button 
            onClick={handleSplitFromContext} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Split Right
          </button>
          <button 
            onClick={handleDuplicateFromContext} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Duplicate
          </button>
          <button 
            onClick={handleRestartFromContext} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Restart
          </button>
          <div className="border-t border-[var(--vsc-menu-border)] my-1" />
          <button 
            onClick={handleRenameFromContext} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Rename
          </button>
          <button 
            onClick={handleCloseFromContext} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Close
          </button>
          <button 
            onClick={handleCloseOthers} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Close Others
          </button>
          <button 
            onClick={handleCloseAll} 
            className="w-full px-3 py-1 text-left text-[12px] text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]"
          >
            Close All
          </button>
        </div>
      )}
    </div>
  );
};

export default TerminalManager;