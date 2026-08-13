import React, { useEffect, useRef } from 'react';
import { TerminalSession } from '../../store/terminalStore';

interface TerminalContextMenuProps {
  x: number;
  y: number;
  terminal: TerminalSession;
  onClose: () => void;
  onSplitRight: () => void;
  onSplitDown: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onRestart: () => void;
  onKill: () => void;
  onClear: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onCopyPath: () => void;
  onOpenInExplorer: () => void;
  onCloseTab: () => void;  // Renamed from onClose
  onCloseOthers: () => void;
  onCloseAll: () => void;
  hasSelection: boolean;
  isRunning: boolean;
}

const TerminalContextMenu: React.FC<TerminalContextMenuProps> = ({
  x,
  y,
  terminal,
  onClose,
  onSplitRight,
  onSplitDown,
  onRename,
  onDuplicate,
  onRestart,
  onKill,
  onClear,
  onCopy,
  onPaste,
  onSelectAll,
  onCopyPath,
  onOpenInExplorer,
  onCloseTab,
  onCloseOthers,
  onCloseAll,
  hasSelection,
  isRunning,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  // Adjust position to stay in viewport
  const adjustedX = Math.min(x, window.innerWidth - 260);
  const adjustedY = Math.min(y, window.innerHeight - 400);

  const menuItemClass = "w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 flex items-center justify-between";
  const menuItemStyle = { color: "var(--vsc-menu-foreground)" };
  const menuBorderStyle = { borderColor: "var(--vsc-menu-border)" };
  const dangerStyle = { color: "var(--vsc-terminal-red)" };

  return (
    <div
      ref={menuRef}
      className="fixed rounded shadow-lg z-50 min-w-[220px] py-1 border"
      style={{
        top: adjustedY,
        left: adjustedX,
        backgroundColor: "var(--vsc-menu-background)",
        borderColor: "var(--vsc-menu-border)",
        boxShadow: "0 4px 12px rgba(0,0,0,0.5)"
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* New Terminal */}
      <button
        onClick={onSplitRight}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Split Right</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+5</span>
      </button>

      <button
        onClick={onSplitDown}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Split Down</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+\\</span>
      </button>

      <button
        onClick={onDuplicate}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Duplicate Terminal</span>
      </button>

      <div className="border-t my-1" style={menuBorderStyle} />

      {/* Edit Actions */}
      {hasSelection && (
        <button
          onClick={onCopy}
          className={menuItemClass}
          style={menuItemStyle}
        >
          <span>Copy</span>
          <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+C</span>
        </button>
      )}

      <button
        onClick={onPaste}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Paste</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+V</span>
      </button>

      <button
        onClick={onSelectAll}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Select All</span>
      </button>

      <div className="border-t my-1" style={menuBorderStyle} />

      {/* Terminal Actions */}
      <button
        onClick={onRename}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Rename</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">F2</span>
      </button>

      {isRunning && (
        <button
          onClick={onRestart}
          className={menuItemClass}
          style={menuItemStyle}
        >
          <span>Restart Terminal</span>
        </button>
      )}

      <button
        onClick={onClear}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Clear</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+L</span>
      </button>

      <div className="border-t my-1" style={menuBorderStyle} />

      {/* Path Actions */}
      <button
        onClick={onCopyPath}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Copy Current Directory</span>
      </button>

      <button
        onClick={onOpenInExplorer}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Open in Explorer</span>
      </button>

      <div className="border-t my-1" style={menuBorderStyle} />

      {/* Close Actions */}
      <button
        onClick={onCloseTab}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Close</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Del</span>
      </button>

      <button
        onClick={onCloseOthers}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Close Others</span>
      </button>

      <button
        onClick={onCloseAll}
        className={menuItemClass}
        style={menuItemStyle}
      >
        <span>Close All</span>
      </button>

      <div className="border-t my-1" style={menuBorderStyle} />

      <button
        onClick={onKill}
        className={menuItemClass}
        style={dangerStyle}
      >
        <span>Kill Terminal</span>
        <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Del</span>
      </button>
    </div>
  );
};

export default TerminalContextMenu;