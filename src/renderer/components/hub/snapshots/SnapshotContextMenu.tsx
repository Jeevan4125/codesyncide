// src/renderer/components/hub/snapshots/SnapshotContextMenu.tsx

import React, { useCallback, useEffect, useRef } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';

interface SnapshotContextMenuProps {
  snapshot: CodeSyncSnapshot;
  x: number;
  y: number;
  onClose: () => void;
  onOpen: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onStar: () => void;
  onUnstar: () => void;
  onRename: () => void;
  onViewDetails?: () => void;  // NEW
}

const SnapshotContextMenu: React.FC<SnapshotContextMenuProps> = ({
  snapshot,
  x,
  y,
  onClose,
  onOpen,
  onDelete,
  onRestore,
  onStar,
  onUnstar,
  onRename,
  onViewDetails,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  const menuStyle: React.CSSProperties = {
    position: 'fixed',
    left: Math.min(x, window.innerWidth - 220),
    top: Math.min(y, window.innerHeight - 300),
    zIndex: 1000,
    minWidth: '180px',
    backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
    border: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
    borderRadius: '8px',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
    padding: '4px',
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
  };

  const menuItemStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    width: '100%',
    padding: '6px 12px',
    fontSize: '11px',
    color: 'var(--vsc-foreground, #cccccc)',
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.1s',
  };

  return (
    <div ref={menuRef} style={menuStyle}>
      <button style={menuItemStyle} onClick={() => { 
        if (onViewDetails) {
          onViewDetails();
        } else {
          onOpen();
        }
        onClose(); 
      }}>
        👁️ Details
      </button>
      <button style={menuItemStyle} onClick={() => { onOpen(); onClose(); }}>
        📄 Open
      </button>
      <button style={menuItemStyle} onClick={() => { onRestore(); onClose(); }}>
        ⏪ Restore
      </button>
      <button style={menuItemStyle} onClick={() => { onRename(); onClose(); }}>
        ✏️ Rename
      </button>
      <button
        style={menuItemStyle}
        onClick={() => {
          snapshot.isStarred ? onUnstar() : onStar();
          onClose();
        }}
      >
        {snapshot.isStarred ? '☆ Unstar' : '⭐ Star'}
      </button>

      <hr style={{ borderColor: 'var(--vsc-side-bar-border, #2d2d2d)', margin: '4px 8px' }} />

      <button
        style={{ ...menuItemStyle, color: 'var(--vsc-errorForeground, #f48771)' }}
        onClick={() => { onDelete(); onClose(); }}
      >
        🗑 Delete
      </button>
    </div>
  );
};

export default SnapshotContextMenu;