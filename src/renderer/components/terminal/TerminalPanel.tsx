import React, { useEffect } from "react";
import { useTerminalStore } from "../../store/terminalStore";
import TerminalTabs from "./TerminalTabs";
import TerminalToolbar from "./TerminalToolbar";
import TerminalView from "./TerminalView";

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

    // Listen for terminal exit events
    const removeExit = api.terminal.onExit((terminalId: string, code: number) => {
      updateTerminalStatus(terminalId, 'exited', code);
    });

    // Listen for terminal error events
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

  return (
    <div className="h-full flex flex-col bg-[#1e1e1e]">
      <div className="flex items-center border-b border-[#2d2d2d] flex-shrink-0">
        <TerminalTabs
          terminals={terminals}
          activeTerminalId={activeTerminalId}
          onSelect={setActiveTerminal}
          onClose={closeTerminal}
          onNew={addTerminal}
          onRename={renameTerminal}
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