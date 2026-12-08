import React from "react";
import { 
  AlertCircle, 
  FileText, 
  Bug, 
  Terminal as TerminalIcon, 
  Plug,
  ChevronDown,
  ChevronUp,
  Square,
  X,
  Settings
} from "lucide-react";
import { PanelTab, useTerminalStore } from "../../store/terminalStore";
import TerminalToolbar from "../terminal/TerminalToolbar";

interface PanelTabsProps {
  activeTab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  isCollapsed: boolean;
  isMaximized: boolean;
  onToggleCollapse: () => void;
  onToggleMaximize: () => void;
  onClose?: () => void;
  onOpenSettings?: () => void;  // Added this
}

const TABS: { id: PanelTab; label: string; icon: React.ElementType }[] = [
  { id: "problems", label: "Problems", icon: AlertCircle },
  { id: "output", label: "Output", icon: FileText },
  { id: "debug", label: "Debug Console", icon: Bug },
  { id: "terminal", label: "Terminal", icon: TerminalIcon },
  { id: "ports", label: "Ports", icon: Plug },
];

const barClass =
  "flex items-center h-8 bg-[var(--vsc-panel-background)] border-b border-[var(--vsc-panel-border)] select-none flex-shrink-0 box-border overflow-visible relative z-10 rounded-t-xl";

const iconBarClass = "flex min-w-0 items-center h-full gap-1 px-2 bg-[var(--vsc-panel-background)]";

const panelBtnClass =
  "flex h-8 w-8 items-center justify-center rounded-md text-[var(--vsc-panel-inactive-title-foreground)] hover:text-[var(--vsc-panel-active-title-foreground)] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100";

const PanelTabs: React.FC<PanelTabsProps> = ({
  activeTab,
  onTabChange,
  isCollapsed,
  isMaximized,
  onToggleCollapse,
  onToggleMaximize,
  onClose,
  onOpenSettings,
}) => {
  const {
    splitTerminal,
    killTerminal,
    clearTerminal,
    activeTerminalId,
    selectedProfile,
    setSelectedProfile,
    addTerminal,
    restartTerminal,
    duplicateTerminal,
    terminals,
    closeTerminal,
    setActiveTerminal,
  } = useTerminalStore();
  const panelTerminals = terminals.filter((terminal) => (terminal.placement || "panel") === "panel");
  const visibleTabs = isCollapsed
    ? TABS.filter((tab) => tab.id === "terminal")
    : TABS;

  return (
    <div className={barClass}>
      
      {/* Left: Tab Selectors */}
      <div className="flex items-center h-full px-1">
        {isCollapsed ? (
          <div className="flex h-full min-w-0 items-center">
            {panelTerminals.length > 0 ? panelTerminals.map((terminal) => (
              <div key={terminal.id} className="flex h-full items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (terminal.id !== activeTerminalId) setActiveTerminal(terminal.id);
                    onTabChange("terminal");
                    onToggleCollapse();
                  }}
                  title={`Open ${terminal.title}`}
                  className="flex h-7 items-center gap-1.5 rounded px-2 text-[10px] text-[var(--vsc-panel-active-title-foreground)] hover:bg-[var(--vsc-menu-selection-background)]/10"
                >
                  <TerminalIcon size={13} />
                  <span>{terminal.title}</span>
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    closeTerminal(terminal.id);
                  }}
                  title={`Close ${terminal.title}`}
                  aria-label={`Close ${terminal.title}`}
                  className="flex h-6 w-6 items-center justify-center rounded text-[var(--vsc-panel-inactive-title-foreground)] hover:bg-[var(--vsc-menu-selection-background)]/10 hover:text-[var(--vsc-panel-active-title-foreground)]"
                >
                  <X size={12} />
                </button>
              </div>
            )) : (
              <button
                type="button"
                onClick={() => {
                  onTabChange("terminal");
                  onToggleCollapse();
                }}
                title="Open Terminal"
                className="flex h-7 items-center gap-1.5 rounded px-2 text-[10px] text-[var(--vsc-panel-active-title-foreground)]"
              >
                <TerminalIcon size={13} />
                <span>Terminal</span>
              </button>
            )}
          </div>
        ) : visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                onTabChange(tab.id);
                if (isCollapsed) onToggleCollapse();
              }}
              className={`
                relative flex items-center gap-1.5 h-full px-2.5 text-[10px] font-medium
                transition-colors duration-100 rounded-t-lg
                ${isActive 
                  ? "text-[var(--vsc-panel-active-title-foreground)] bg-[var(--vsc-menu-selection-background)]/20" 
                  : "text-[var(--vsc-panel-inactive-title-foreground)] hover:text-[var(--vsc-panel-active-title-foreground)] hover:bg-[var(--vsc-menu-selection-background)]/10"
                }
              `}
              style={{
                borderBottom: isActive
                  ? "2px solid var(--vsc-focus-border)"
                  : "2px solid transparent",
              }}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
      
      {!isCollapsed && <div className="grow" />}

      {!isCollapsed && activeTab === "terminal" ? (
        <div className={iconBarClass}>
          <TerminalToolbar
            selectedProfile={selectedProfile}
            onProfileChange={setSelectedProfile}
            onNew={addTerminal}
            onSplit={() => splitTerminal(activeTerminalId || undefined)}
            onKill={() => { if(activeTerminalId) killTerminal(activeTerminalId) }}
            onClear={() => { if(activeTerminalId) clearTerminal(activeTerminalId) }}
            onRestart={() => { if(activeTerminalId) restartTerminal(activeTerminalId) }}
            onDuplicate={() => { if(activeTerminalId) duplicateTerminal(activeTerminalId) }}
          />

          <div className="w-px h-5 bg-[var(--vsc-panel-border)] shrink-0 mx-1" />

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            title="Terminal Settings"
            className={panelBtnClass}
          >
            <Settings size={16} />
          </button>

          <div className="w-px h-5 bg-[var(--vsc-panel-border)] shrink-0 mx-1" />

          <div className="flex items-center h-full gap-1 pr-1">
            <button
              onClick={onToggleCollapse}
              title={isCollapsed ? "Restore Panel" : "Collapse Panel"}
              className={panelBtnClass}
            >
              {isCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            <button
              onClick={onToggleMaximize}
              title={isMaximized ? "Restore Panel Size" : "Maximize Panel"}
              className={panelBtnClass}
            >
              <Square size={15} />
            </button>
            {onClose && (
              <button
                onClick={onClose}
                title="Close Panel"
                className={panelBtnClass}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      ) : !isCollapsed ? (
        <div className={iconBarClass}>
          <div className="flex items-center h-full gap-0.5 pr-1">
            <button
              onClick={onToggleCollapse}
              title={isCollapsed ? "Restore Panel" : "Collapse Panel"}
              className={panelBtnClass}
            >
              {isCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            <button
              onClick={onToggleMaximize}
              title={isMaximized ? "Restore Panel Size" : "Maximize Panel"}
              className={panelBtnClass}
            >
              <Square size={15} />
            </button>
            {onClose && (
              <button
                onClick={onClose}
                title="Close Panel"
                className={panelBtnClass}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default PanelTabs;