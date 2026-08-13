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
  "flex items-center h-[36px] bg-[var(--vsc-panel-background)] border-b border-[var(--vsc-panel-border)] select-none flex-shrink-0 box-border overflow-visible relative z-10 rounded-t-xl";

const iconBarClass = "flex items-center h-full gap-0.5 pr-1 bg-[var(--vsc-panel-background)]";

const panelBtnClass =
  "p-1 rounded-md text-[var(--vsc-panel-inactive-title-foreground)] hover:text-[var(--vsc-panel-active-title-foreground)] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100";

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
  } = useTerminalStore();

  return (
    <div className={barClass}>
      
      {/* Left: Tab Selectors */}
      <div className="flex items-center h-full px-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = !isCollapsed && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`
                relative flex items-center gap-1.5 h-full px-3 text-[11px] font-medium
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
      
      <div className="grow" />

      {activeTab === "terminal" ? (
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

          <div className="w-px h-4 bg-[var(--vsc-panel-border)] shrink-0 mx-0.5" />

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            title="Terminal Settings"
            className={panelBtnClass}
          >
            <Settings size={13} />
          </button>

          <div className="w-px h-4 bg-[var(--vsc-panel-border)] shrink-0 mx-0.5" />

          <div className="flex items-center h-full gap-0.5 pr-1">
            <button
              onClick={onToggleCollapse}
              title={isCollapsed ? "Restore Panel" : "Collapse Panel"}
              className={panelBtnClass}
            >
              {isCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            <button
              onClick={onToggleMaximize}
              title={isMaximized ? "Restore Panel Size" : "Maximize Panel"}
              className={panelBtnClass}
            >
              <Square size={11} />
            </button>
            {onClose && (
              <button
                onClick={onClose}
                title="Close Panel"
                className={panelBtnClass}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className={iconBarClass}>
          <div className="flex items-center h-full gap-0.5 pr-1">
            <button
              onClick={onToggleCollapse}
              title={isCollapsed ? "Restore Panel" : "Collapse Panel"}
              className={panelBtnClass}
            >
              {isCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            <button
              onClick={onToggleMaximize}
              title={isMaximized ? "Restore Panel Size" : "Maximize Panel"}
              className={panelBtnClass}
            >
              <Square size={11} />
            </button>
            {onClose && (
              <button
                onClick={onClose}
                title="Close Panel"
                className={panelBtnClass}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PanelTabs;