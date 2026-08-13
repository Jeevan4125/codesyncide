import React, { useCallback, useRef, useEffect, useState } from 'react';
import { useTerminalStore, PanelTab } from '../../store/terminalStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import PanelTabs from './PanelTabs';
import TerminalManager from '../terminal/TerminalManager';
import TerminalSettings from '../terminal/TerminalSettings';

const MIN_PANEL_HEIGHT = 80;
const DEFAULT_PANEL_HEIGHT = 150;
const MAX_PANEL_HEIGHT_RATIO = 0.7;
const COLLAPSED_HEIGHT = 24;

interface BottomPanelProps {
  onClose?: () => void;
}

const BottomPanel: React.FC<BottomPanelProps> = ({ onClose }) => {
  const {
    activePanelTab,
    setActivePanelTab,
    isPanelCollapsed,
    isPanelMaximized,
    panelHeight,
    toggleCollapse,
    toggleMaximize,
    setPanelHeight,
    hidePanel,
    showPanel,
    isVisible,
  } = useTerminalStore();

  const [showSettings, setShowSettings] = useState(false);

  // Show panel on mount if not visible
  useEffect(() => {
    if (!isVisible) {
      showPanel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isResizingRef = useRef(false);
  const resizeStartYRef = useRef(0);
  const resizeStartHeightRef = useRef(0);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      if (isPanelCollapsed || isPanelMaximized) return;
      e.preventDefault();
      e.stopPropagation();
      isResizingRef.current = true;
      resizeStartYRef.current = e.clientY;
      resizeStartHeightRef.current = panelHeight;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        if (!isResizingRef.current) return;
        const delta = resizeStartYRef.current - moveEvent.clientY;
        const maxHeight = window.innerHeight * MAX_PANEL_HEIGHT_RATIO;
        const nextHeight = Math.min(
          maxHeight,
          Math.max(MIN_PANEL_HEIGHT, resizeStartHeightRef.current + delta)
        );
        setPanelHeight(nextHeight);
      };

      const handleMouseUp = () => {
        isResizingRef.current = false;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [isPanelCollapsed, isPanelMaximized, panelHeight, setPanelHeight]
  );

  const panelBodyClass =
    'h-full p-2 text-[11px] font-mono overflow-y-auto bg-[var(--vsc-panel-background)]';
  const mutedTextStyle: React.CSSProperties = { color: 'var(--vsc-description-foreground)' };
  const primaryTextStyle: React.CSSProperties = { color: 'var(--vsc-foreground)' };
  const warningTextStyle: React.CSSProperties = { color: 'var(--vsc-warning-foreground)' };
  const successTextStyle: React.CSSProperties = { color: 'var(--vsc-terminal-green)' };

  const renderPanelContent = () => {
    switch (activePanelTab) {
      case 'terminal':
        return <TerminalManager />;
      case 'problems':
        return (
          <div className={panelBodyClass} style={mutedTextStyle}>
            <div className="flex items-center gap-2 py-0.5" style={warningTextStyle}>
              <span style={primaryTextStyle}>●</span>
              <span>Warning: 'useState' is defined but never used</span>
              <span className="ml-auto" style={mutedTextStyle}>
                App.tsx:3
              </span>
            </div>
            <div className="flex items-center gap-2 py-0.5" style={warningTextStyle}>
              <span style={primaryTextStyle}>●</span>
              <span>Warning: Missing return type on function</span>
              <span className="ml-auto" style={mutedTextStyle}>
                AuthContext.tsx:45
              </span>
            </div>
          </div>
        );
      case 'output':
        return (
          <div className={panelBodyClass} style={mutedTextStyle}>
            <div style={primaryTextStyle}>[build] Building for production...</div>
            <div style={successTextStyle}>[build] ✓ Compiled successfully</div>
            <div style={primaryTextStyle}>[build] dist/index.html 0.45 kB</div>
          </div>
        );
      case 'debug':
        return (
          <div className={panelBodyClass} style={mutedTextStyle}>
            <div style={primaryTextStyle}>Debugger attached.</div>
            <div style={primaryTextStyle}>Breakpoint hit at App.tsx:12</div>
            <div style={successTextStyle}>[debug] User authenticated: true</div>
          </div>
        );
      case 'ports':
        return (
          <div
            className="h-full flex flex-col items-center justify-center text-[11px] bg-[var(--vsc-panel-background)]"
            style={mutedTextStyle}
          >
            <div style={primaryTextStyle}>No forwarded ports</div>
            <div className="text-[10px] mt-0.5" style={mutedTextStyle}>
              Forwarded ports will appear here once a service starts listening.
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const containerStyle: React.CSSProperties = isPanelMaximized
    ? { height: '100%' }
    : isPanelCollapsed
      ? { height: COLLAPSED_HEIGHT }
      : { height: panelHeight };

  const handleClose = useCallback(() => {
    hidePanel();
    if (onClose) {
      onClose();
    }
  }, [hidePanel, onClose]);

  // Don't render if panel is hidden
  if (!isVisible) {
    return null;
  }

  return (
    <div
      className="flex flex-col bg-[var(--vsc-panel-background)] border border-[var(--vsc-panel-border)] flex-shrink-0 relative overflow-hidden"
      style={{
        ...containerStyle,
        borderRadius: '8px',
        margin: '4px',
        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
        backdropFilter: 'blur(8px)',
        background: 'rgba(30, 30, 30, 0.85)',
      }}
    >
      {/* Resize Handle */}
      {!isPanelCollapsed && !isPanelMaximized && (
        <div
          onMouseDown={handleResizeStart}
          className="absolute -top-1.5 left-0 right-0 h-3 cursor-row-resize z-20 hover:bg-[var(--vsc-focus-border)]/20 transition-colors duration-100"
          style={{
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderTopLeftRadius: '8px',
            borderTopRightRadius: '8px',
          }}
          title="Drag to resize"
        >
          <div 
            className="w-12 h-1 rounded-full bg-[var(--vsc-panel-border)] opacity-0 hover:opacity-100 transition-opacity duration-200"
            style={{
              background: 'var(--vsc-panel-border)',
            }}
          />
        </div>
      )}

      <PanelTabs
        activeTab={activePanelTab}
        onTabChange={setActivePanelTab}
        isCollapsed={isPanelCollapsed}
        isMaximized={isPanelMaximized}
        onToggleCollapse={toggleCollapse}
        onToggleMaximize={toggleMaximize}
        onClose={handleClose}
        onOpenSettings={() => setShowSettings(true)}
      />

      {!isPanelCollapsed && (
        <div className="flex-1 min-h-0 overflow-hidden">
          {renderPanelContent()}
        </div>
      )}

      {/* Terminal Settings Modal */}
      {showSettings && (
        <TerminalSettings onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
};

export default BottomPanel;