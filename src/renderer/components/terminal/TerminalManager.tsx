import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { TerminalSession, useTerminalStore } from "../../store/terminalStore";
import { useWorkspaceStore } from "../../store/workspaceStore";
import TerminalView from "./TerminalView";
import TerminalTabs from "./TerminalTabs";

interface TerminalManagerProps {
  placement: "panel" | "editor";
  hideTabs?: boolean;
}

const TERMINAL_COLOR_OPTIONS = [
  { id: "default", color: "var(--vsc-terminal-green, #4caf50)" },
  { id: "red", color: "#f14c4c" },
  { id: "orange", color: "#ce9178" },
  { id: "yellow", color: "#dcdcaa" },
  { id: "green", color: "#4caf50" },
  { id: "blue", color: "#569cd6" },
  { id: "purple", color: "#c586c0" },
] as const;

const TERMINAL_ICON_OPTIONS = [
  { id: "terminal", label: "Terminal" },
  { id: "code", label: "Code" },
  { id: "cpu", label: "CPU" },
  { id: "database", label: "Database" },
] as const;

const TerminalManager: React.FC<TerminalManagerProps> = ({ placement, hideTabs = false }) => {
  const {
    terminals,
    layout,
    activeTerminalId,
    activeEditorTerminalId,
    setActiveTerminal,
    setActiveEditorTerminal,
    moveTerminal,
    closeTerminal,
    addTerminal,
    ensureWorkspaceTerminal,
    renameTerminal,
    splitTerminal,
    killTerminal,
    isVisible,
    restartTerminal,
    duplicateTerminal,
    updateTerminalAppearance,
  } = useTerminalStore();

  const { workspacePath } = useWorkspaceStore();
  const placementTerminals = terminals.filter(
    (terminal) => (terminal.placement || 'panel') === placement,
  );
  const selectedTerminalId = placement === 'editor' ? activeEditorTerminalId : activeTerminalId;
  const setSelectedTerminal = placement === 'editor' ? setActiveEditorTerminal : setActiveTerminal;
  const activeTerminal = placementTerminals.find((terminal) => terminal.id === selectedTerminalId);
  const splitPeer = activeTerminal?.parentId
    ? placementTerminals.find((terminal) => terminal.id === activeTerminal.parentId)
    : placementTerminals.find((terminal) => terminal.parentId === selectedTerminalId);
  const splitDirection = splitPeer
    ? layout.find((item) => item.terminalId === splitPeer.id)?.direction || 'horizontal'
    : 'horizontal';

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; terminal: TerminalSession } | null>(null);
  const [showColors, setShowColors] = useState(false);
  const [showIcons, setShowIcons] = useState(false);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  // Reuse a live session for this workspace or create one without disturbing other sessions.
  useEffect(() => {
    if (isVisible && placement === 'panel') {
      ensureWorkspaceTerminal(workspacePath);
    }
  }, [isVisible, ensureWorkspaceTerminal, workspacePath, placement]);

  // --- Effects ---
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    setContextMenu(null);
    setShowColors(false);
    setShowIcons(false);
  }, [placement]);

  useEffect(() => {
    const handleEditorTabContextMenu = (event: Event) => {
      const { terminalId, x, y } = (event as CustomEvent<{ terminalId: string; x: number; y: number }>).detail;
      const terminal = placementTerminals.find((item) => item.id === terminalId);
      if (!terminal) return;
      setSelectedTerminal(terminalId);
      setContextMenu({ x, y, terminal });
      setShowColors(false);
      setShowIcons(false);
    };
    window.addEventListener('terminal:tab-context-menu', handleEditorTabContextMenu);
    return () => window.removeEventListener('terminal:tab-context-menu', handleEditorTabContextMenu);
  }, [placementTerminals, setSelectedTerminal]);

  // --- Handlers ---
  const handleNewTerminal = (profile?: string) => {
    console.log('[TerminalManager] Creating new terminal with workspace:', workspacePath);
    addTerminal(profile as any, workspacePath || undefined, undefined, workspacePath, placement);
  };

  const handleTabContextMenu = (e: React.MouseEvent, terminal: TerminalSession) => {
    e.preventDefault();
    setSelectedTerminal(terminal.id);
    setShowColors(false);
    setShowIcons(false);
    setContextMenu({ x: e.clientX, y: e.clientY, terminal });
  };

  useLayoutEffect(() => {
    const menu = contextMenuRef.current;
    if (!contextMenu || !menu) return;
    const { width, height } = menu.getBoundingClientRect();
    const belowSpace = window.innerHeight - contextMenu.y - 8;
    const top = contextMenu.y + height <= window.innerHeight - 8
      ? contextMenu.y
      : Math.max(8, contextMenu.y - height);
    const left = Math.max(8, Math.min(contextMenu.x, window.innerWidth - width - 8));
    if (left !== contextMenu.x || top !== contextMenu.y) {
      setContextMenu((current) => current
        ? { ...current, x: left, y: top }
        : current);
    }
    menu.style.maxHeight = `${Math.max(120, Math.max(belowSpace, contextMenu.y - 8))}px`;
  }, [contextMenu]);

  const closeContextMenu = () => {
    setContextMenu(null);
  };

  // --- Context Menu Actions ---
  const handleRenameFromContext = () => {
    if (contextMenu?.terminal) {
      document.dispatchEvent(new CustomEvent('startRename', {
        detail: { id: contextMenu.terminal.id },
      }));
    }
    closeContextMenu();
  };

  const handleCloseFromContext = () => {
    if (contextMenu?.terminal) closeTerminal(contextMenu.terminal.id);
    closeContextMenu();
  };

  const handleCloseOthers = () => {
    if (contextMenu?.terminal) {
      placementTerminals.forEach(t => {
        if (t.id !== contextMenu.terminal.id) closeTerminal(t.id);
      });
    }
    closeContextMenu();
  };

  const handleCloseAll = () => {
    placementTerminals.forEach(t => closeTerminal(t.id));
    closeContextMenu();
  };

  const handleKillFromContext = () => {
    if (contextMenu?.terminal) killTerminal(contextMenu.terminal.id);
    closeContextMenu();
  };

  const handleSplitFromContext = () => {
    if (contextMenu?.terminal) {
      splitTerminal(contextMenu.terminal.id);
    }
    closeContextMenu();
  };

  const handleRestartFromContext = () => {
    if (contextMenu?.terminal) {
      restartTerminal(contextMenu.terminal.id);
    }
    closeContextMenu();
  };

  const handleDuplicateFromContext = () => {
    if (contextMenu?.terminal) {
      duplicateTerminal(contextMenu.terminal.id);
    }
    closeContextMenu();
  };

  const updateContextTerminal = (appearance: Parameters<typeof updateTerminalAppearance>[1]) => {
    if (contextMenu?.terminal) {
      updateTerminalAppearance(contextMenu.terminal.id, appearance);
    }
    closeContextMenu();
  };

  const handleMoveToEditor = () => {
    if (!contextMenu) return;
    moveTerminal(contextMenu.terminal.id, 'editor');
    window.dispatchEvent(new CustomEvent('terminal:move-to-editor', {
      detail: { terminalId: contextMenu.terminal.id },
    }));
    closeContextMenu();
  };

  const handleMoveToPanel = () => {
    if (!contextMenu) return;
    moveTerminal(contextMenu.terminal.id, 'panel');
    window.dispatchEvent(new CustomEvent('terminal:move-to-panel', {
      detail: { terminalId: contextMenu.terminal.id },
    }));
    closeContextMenu();
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 w-full bg-[var(--vsc-panel-background)] flex-col">
      
      {/* Horizontal Terminal Tabs */}
      {!hideTabs && (
      <div className="flex-shrink-0 border-b border-[var(--vsc-panel-border)]">
        <TerminalTabs
          terminals={placementTerminals}
          activeTerminalId={selectedTerminalId}
          onSelect={setSelectedTerminal}
          onClose={closeTerminal}
          onNew={handleNewTerminal}
          onRename={renameTerminal}
          onContextMenu={handleTabContextMenu}
        />
      </div>
      )}

      {/* Terminal Output */}
      <div className={`relative flex flex-1 min-h-0 min-w-0 overflow-hidden bg-[var(--vsc-terminal-background)] ${splitPeer ? splitDirection === 'vertical' ? 'flex-col' : 'flex-row' : ''}`}>
        {placementTerminals.map((terminal) => {
          const isVisible = terminal.id === selectedTerminalId || terminal.id === splitPeer?.id;
          return (
            <div
              key={terminal.id}
              className={`min-h-0 min-w-0 ${splitPeer ? 'flex-1' : 'h-full'} ${terminal.sizeToContent && !splitPeer ? 'w-fit max-w-full' : 'w-full'}`}
              style={{ display: isVisible ? 'block' : 'none' }}
            >
              <TerminalView
                session={terminal}
                isActive={terminal.id === selectedTerminalId}
                onRename={() => document.dispatchEvent(new CustomEvent('startRename', {
                  detail: { id: terminal.id },
                }))}
                onKill={() => killTerminal(terminal.id)}
                onSplit={() => splitTerminal(terminal.id)}
                onRestart={() => restartTerminal(terminal.id)}
                onDuplicate={() => duplicateTerminal(terminal.id)}
              />
            </div>
          );
        })}
        {placementTerminals.length === 0 && (
          <div className="h-full w-full flex items-center justify-center text-[10px] text-[var(--vsc-description-foreground)]">
            No terminal open
          </div>
        )}
      </div>

      {/* Context Menu for Tabs */}
      {contextMenu && createPortal(
        <div
          ref={contextMenuRef}
          role="menu"
          aria-label={`${contextMenu.terminal.title} terminal actions`}
          className="fixed z-[10000] min-w-[240px] max-h-[calc(100vh-16px)] overflow-y-auto rounded border border-[var(--vsc-menu-border)] bg-[var(--vsc-menu-background)] py-1 shadow-lg"
          style={{
            top: contextMenu.y,
            left: contextMenu.x,
          }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <ContextMenuItem label="Split Terminal" shortcut="Ctrl+Shift+5" onClick={handleSplitFromContext} />
          {placement === "panel" ? (
            <ContextMenuItem label="Move Terminal into Editor Area" onClick={handleMoveToEditor} />
          ) : (
            <ContextMenuItem label="Move Terminal to Panel" onClick={handleMoveToPanel} />
          )}
          <ContextMenuItem
            label="Move Terminal into New Window"
            disabled
            title="A running terminal session cannot be transferred to another window yet."
          />
          <ContextMenuSeparator />
          <ContextMenuItem label="Change Color..." onClick={() => setShowColors((visible) => !visible)} />
          {showColors && (
            <div className="flex items-center gap-2 px-3 py-2" role="group" aria-label="Terminal colors">
              {TERMINAL_COLOR_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  title={`Change terminal color to ${option.id}`}
                  aria-label={`Change terminal color to ${option.id}`}
                  onClick={() => updateContextTerminal({ color: option.id })}
                  className="h-4 w-4 rounded-full border border-white/30 hover:scale-110"
                  style={{ backgroundColor: option.color }}
                />
              ))}
            </div>
          )}
          <ContextMenuItem label="Change Icon..." onClick={() => setShowIcons((visible) => !visible)} />
          {showIcons && TERMINAL_ICON_OPTIONS.map((option) => (
            <ContextMenuItem
              key={option.id}
              label={option.label}
              onClick={() => updateContextTerminal({ icon: option.id })}
            />
          ))}
          <ContextMenuItem label="Rename..." shortcut="F2" onClick={handleRenameFromContext} />
          <ContextMenuItem
            label="Toggle Size to Content Width"
            shortcut="Alt+Z"
            onClick={() => updateContextTerminal({
              sizeToContent: !contextMenu.terminal.sizeToContent,
            })}
          />
          <ContextMenuSeparator />
          <ContextMenuItem label="Restart Terminal" onClick={handleRestartFromContext} />
          <ContextMenuItem label="Duplicate Terminal" onClick={handleDuplicateFromContext} />
          <ContextMenuItem label="Close Terminal" onClick={handleCloseFromContext} />
          <ContextMenuItem label="Close Others" onClick={handleCloseOthers} />
          <ContextMenuItem label="Close All" onClick={handleCloseAll} />
          <ContextMenuSeparator />
          <ContextMenuItem label="Kill Terminal" shortcut="Del" danger onClick={handleKillFromContext} />
        </div>,
        document.body,
      )}
    </div>
  );
};

const ContextMenuItem: React.FC<{
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  title?: string;
  onClick?: () => void;
}> = ({ label, shortcut, disabled = false, danger = false, title, onClick }) => (
  <button
    type="button"
    role="menuitem"
    disabled={disabled}
    title={title}
    onClick={onClick}
    className={`flex w-full items-center justify-between px-3 py-1 text-left text-[12px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
      danger ? "text-red-400" : "text-[var(--vsc-menu-foreground)]"
    } hover:bg-[var(--vsc-menu-selection-background)]`}
  >
    <span>{label}</span>
    {shortcut && <span className="ml-5 text-[10px] text-[var(--vsc-description-foreground)]">{shortcut}</span>}
  </button>
);

const ContextMenuSeparator = () => (
  <div className="my-1 border-t border-[var(--vsc-menu-border)]" role="separator" />
);

export default TerminalManager;