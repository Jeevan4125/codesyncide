// src/renderer/components/bottom-panel/BottomPanel.tsx

import React, { useCallback, useRef, useEffect, useState } from 'react';
import { useTerminalStore, PanelTab } from '../../store/terminalStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import PanelTabs from './PanelTabs';
import TerminalManager from '../terminal/TerminalManager';
import TerminalSettings from '../terminal/TerminalSettings';

// ===== Extended with endLine/endColumn so the full diagnostic RANGE
// (not just the start position) is available to consumers of this type.
// IDEWorkspace's DiagnosticProblem is the source of truth and must be
// kept in lockstep with this shape. =====
export interface DiagnosticProblem {
  filePath: string;
  fileName: string;
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  source?: string;
  endLine?: number;
  endColumn?: number;
}

const MIN_PANEL_HEIGHT = 80;
const DEFAULT_PANEL_HEIGHT = 150;
const MAX_PANEL_HEIGHT_RATIO = 0.7;
const COLLAPSED_HEIGHT = 24;

interface BottomPanelProps {
  onClose?: () => void;
  problems?: DiagnosticProblem[];
  // ===== FIX: optional `column` param so callers (IDEWorkspace) can
  // navigate to the exact column, without breaking any existing caller
  // that only passes (filePath, line). IDEWorkspace looks up endLine/
  // endColumn itself from the matching problem in its own diagnosticProblems
  // state, so no extra params are needed here. =====
  onProblemClick?: (filePath: string, line: number, column?: number) => void;
  activeTab?: PanelTab;
  onTabChange?: (tab: PanelTab) => void;
}

const BottomPanel: React.FC<BottomPanelProps> = ({ 
  onClose, 
  problems = [], 
  onProblemClick,
  activeTab: externalActiveTab,
  onTabChange: externalOnTabChange,
}) => {
  const {
    activePanelTab: storeActiveTab,
    setActivePanelTab: storeSetActiveTab,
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

  // Use external control if provided, otherwise use store.
  // This is the ONE source of truth (Bug #9): when IDEWorkspace passes
  // activeTab/onTabChange, this component's tab state is fully driven by
  // IDEWorkspace's `activeBottomPanel`; when it doesn't, the store is used.
  const activePanelTab = externalActiveTab !== undefined ? externalActiveTab : storeActiveTab;
  const setActivePanelTab = externalOnTabChange || storeSetActiveTab;

  const [showSettings, setShowSettings] = useState(false);

  // Show panel on mount if not visible
  useEffect(() => {
    if (!isVisible) {
      showPanel();
    }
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
  const errorTextStyle: React.CSSProperties = { color: 'var(--vsc-error-foreground, #f48771)' };
  const successTextStyle: React.CSSProperties = { color: 'var(--vsc-terminal-green)' };

  const renderProblemsContent = () => {
    if (problems.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center text-[11px] bg-[var(--vsc-panel-background)]" style={mutedTextStyle}>
          <div style={primaryTextStyle}>No problems found</div>
          <div className="text-[10px] mt-0.5" style={mutedTextStyle}>
            Errors and warnings will appear here as you edit code.
          </div>
        </div>
      );
    }

    const errors = problems.filter(p => p.severity === 'error');
    const warnings = problems.filter(p => p.severity === 'warning');
    const infos = problems.filter(p => p.severity === 'info');

    return (
      <div className={panelBodyClass} style={mutedTextStyle}>
        <div className="flex items-center gap-4 text-[10px] pb-1 border-b border-[var(--vsc-panel-border)] mb-1" style={mutedTextStyle}>
          <span style={errorTextStyle}>● {errors.length} errors</span>
          <span style={warningTextStyle}>● {warnings.length} warnings</span>
          <span style={mutedTextStyle}>● {infos.length} info</span>
        </div>

        {problems.map((problem, index) => {
          const isError = problem.severity === 'error';
          const isWarning = problem.severity === 'warning';
          const lineStyle = isError ? errorTextStyle : isWarning ? warningTextStyle : primaryTextStyle;

          return (
            <div
              key={`${problem.filePath}-${problem.line}-${problem.column}-${problem.severity}-${index}`}
              className="flex items-start gap-2 py-1 px-1 rounded hover:bg-[var(--vsc-list-hoverBackground)] cursor-pointer transition-colors group"
              onClick={() => onProblemClick?.(problem.filePath, problem.line, problem.column)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onProblemClick?.(problem.filePath, problem.line, problem.column);
                }
              }}
              tabIndex={0}
              role="button"
              title="Click to navigate to this problem"
            >
              <span className="mt-0.5 flex-shrink-0" style={lineStyle}>
                {isError ? '✕' : isWarning ? '⚠' : 'ℹ'}
              </span>
              <span className="flex-1 min-w-0" style={primaryTextStyle}>
                <span className="truncate block">
                  {problem.message}
                </span>
              </span>
              <span className="flex-shrink-0 text-[10px] opacity-60" style={mutedTextStyle}>
                {problem.fileName}:{problem.line}:{problem.column}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  const renderPanelContent = () => {
    switch (activePanelTab) {
      case 'terminal':
        return <TerminalManager />;
      case 'problems':
        return renderProblemsContent();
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

      {showSettings && (
        <TerminalSettings onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
};

export default BottomPanel;