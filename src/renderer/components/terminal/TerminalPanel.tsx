import React, { useEffect } from "react";
import { useTerminalStore } from "../../store/terminalStore";
import TerminalTabs from "./TerminalTabs";
import TerminalToolbar from "./TerminalToolbar";
import TerminalView from "./TerminalView";

// Import TerminalSession type
import { TerminalSession } from "../../store/terminalStore";

const TerminalPanel: React.FC = () => {
  const {
    terminals,
    activeTerminalId,
    setActiveTerminal,
    closeTerminal,
    addTerminal,
    splitTerminal,
    killTerminal,
    clearTerminal,
    renameTerminal,
    selectedProfile,
    setSelectedProfile,
    toggleMaximize,
    hidePanel,
    updateTerminalStatus,
  } = useTerminalStore();

  const activeTerminal = terminals.find(t => t.id === activeTerminalId) || terminals[0];

  // Set up IPC listeners for terminal events
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api || !api.terminal) return;

    const removeExit = api.terminal.onExit((terminalId: string, code: number) => {
      updateTerminalStatus(terminalId, 'exited', code);
    });

    const removeError = api.terminal.onError((terminalId: string, error: string) => {
      console.error(`Terminal ${terminalId} error:`, error);
      updateTerminalStatus(terminalId, 'exited');
    });

    return () => {
      if (removeExit) removeExit();
      if (removeError) removeError();
    };
  }, [updateTerminalStatus]);

  // Auto-create a terminal if none exists
  useEffect(() => {
    if (terminals.length === 0) {
      addTerminal();
    }
  }, [terminals.length, addTerminal]);

  const handleClear = () => {
    if (activeTerminal) {
      clearTerminal(activeTerminal.id);
    }
  };

  const handleKill = () => {
    if (activeTerminal) {
      killTerminal(activeTerminal.id);
    }
  };

  const handleRename = () => {
    if (activeTerminal) {
      const event = new CustomEvent('startRename', { detail: { id: activeTerminal.id } });
      document.dispatchEvent(event);
    }
  };

  const handleSplit = () => {
    splitTerminal(activeTerminalId || undefined);
  };

  // ===== FIX: Correct signature for context menu =====
  const handleContextMenu = (e: React.MouseEvent, terminal: TerminalSession) => {
    e.preventDefault();
    e.stopPropagation();
    
    // You can implement context menu logic here
    console.log(`Context menu for terminal ${terminal.id} (${terminal.title})`);
    
    // Example: Show a custom context menu with options
    const contextMenuItems = [
      { label: 'Kill Terminal', action: () => killTerminal(terminal.id) },
      { label: 'Rename...', action: () => {
        const event = new CustomEvent('startRename', { detail: { id: terminal.id } });
        document.dispatchEvent(event);
      }},
      { label: 'Split Terminal', action: () => splitTerminal(terminal.id) },
      { label: 'Clear', action: () => clearTerminal(terminal.id) },
    ];

    // Dispatch event for context menu
    const menuEvent = new CustomEvent('showTerminalContextMenu', {
      detail: {
        x: e.clientX,
        y: e.clientY,
        terminalId: terminal.id,
        items: contextMenuItems,
      }
    });
    document.dispatchEvent(menuEvent);
  };

  // ===== FIX: Handle new terminal from tabs =====
  const handleAddTerminal = () => {
    addTerminal();
  };

  return (
    <div className="h-full flex flex-col bg-[#1e1e1e]">
      <div className="flex items-center border-b border-[#2d2d2d] flex-shrink-0">
        <TerminalTabs
          terminals={terminals}
          activeTerminalId={activeTerminalId}
          onSelect={setActiveTerminal}
          onClose={closeTerminal}
          onNew={handleAddTerminal}
          onRename={renameTerminal}
          onContextMenu={handleContextMenu} // ✅ Now matches the expected signature
        />
        <TerminalToolbar
          selectedProfile={selectedProfile}
          onProfileChange={setSelectedProfile}
          onNew={() => addTerminal()}
          onSplit={handleSplit}
          onKill={handleKill}
          onClear={handleClear}
          onMaximize={toggleMaximize}
          onClose={hidePanel}
          onRename={handleRename}
        />
      </div>
      <div className="flex-1 min-h-0">
        {activeTerminal ? (
          <TerminalView 
            session={activeTerminal}
            onRename={handleRename}
            onKill={handleKill}
            onSplit={handleSplit}
          />
        ) : (
          <div className="h-full flex items-center justify-center text-[#808080] text-sm">
            No terminal sessions
          </div>
        )}
      </div>
    </div>
  );
};

export default TerminalPanel;