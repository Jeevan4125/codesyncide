// src/renderer/components/ide/TabContextMenu.tsx

import React, { useEffect, useRef, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OpenFile } from './EditorPanel';

interface TabContextMenuProps {
  x: number;
  y: number;
  file: OpenFile;
  index: number;
  totalTabs: number;
  onClose: () => void;
  onCloseTab: (id: string) => void;
  onCloseOthers: (id: string) => void;
  onCloseToRight: (index: number) => void;
  onCloseSaved: () => void;
  onCloseAll: () => void;
  onCopyPath: (path: string) => void;
  onCopyRelativePath: (path: string) => void;
  onCopyBreadcrumbsPath: (path: string) => void;
  onRevealInFileExplorer: (path: string) => void;
  onRevealInExplorerView: (path: string) => void;
  onTogglePin: (id: string) => void;
  isPinned: boolean;
  onSplitRight: (id: string) => void;
  onAddFileToChat: (path: string) => void;
  onFindFileReferences: (path: string) => void;
}

interface MenuItem {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  submenu?: boolean;
}

const TabContextMenu: React.FC<TabContextMenuProps> = ({
  x, y, file, index, totalTabs, onClose, onCloseTab, onCloseOthers, onCloseToRight,
  onCloseSaved, onCloseAll, onCopyPath, onCopyRelativePath, onCopyBreadcrumbsPath,
  onRevealInFileExplorer, onRevealInExplorerView, onTogglePin, isPinned,
  onSplitRight, onAddFileToChat, onFindFileReferences,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y, ready: false });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    
    // Force a reflow to get accurate dimensions
    el.style.visibility = 'hidden';
    el.style.display = 'block';
    
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const padding = 4;
    
    let nx = x;
    let ny = y;
    
    // Horizontal adjustment - prefer right-aligned to cursor
    if (nx + rect.width > window.innerWidth - margin) {
      nx = Math.max(margin, window.innerWidth - rect.width - margin);
    }
    
    // Vertical adjustment - prefer below cursor, but adjust if needed
    if (ny + rect.height > window.innerHeight - margin) {
      // Try placing above cursor
      const aboveY = y - rect.height - padding;
      if (aboveY > margin) {
        ny = aboveY;
      } else {
        // If neither above nor below works, place at bottom with scroll
        ny = Math.max(margin, window.innerHeight - rect.height - margin);
      }
    }
    
    // Ensure minimum visible area
    if (nx < margin) nx = margin;
    if (ny < margin) ny = margin;
    
    el.style.visibility = 'visible';
    el.style.display = '';
    
    setPos({ x: nx, y: ny, ready: true });
  }, [x, y]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const handleEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const t = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('contextmenu', handleClickOutside);
    }, 0);
    document.addEventListener('keydown', handleEscape);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('contextmenu', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  const run = (fn: () => void) => { fn(); onClose(); };
  const isLastTab = totalTabs <= 1;
  const isLastVisibleIndex = index >= totalTabs - 1;

  const sections: MenuItem[][] = [
    [
      { label: 'Close', shortcut: 'Ctrl+F4', onClick: () => run(() => onCloseTab(file.id)) },
      { label: 'Close Others', onClick: () => run(() => onCloseOthers(file.id)), disabled: isLastTab },
      { label: 'Close to the Right', onClick: () => run(() => onCloseToRight(index)), disabled: isLastVisibleIndex },
      { label: 'Close Saved', shortcut: 'Ctrl+K U', onClick: () => run(onCloseSaved) },
      { label: 'Close All', shortcut: 'Ctrl+K W', onClick: () => run(onCloseAll) },
    ],
    [
      { label: 'Copy Path', shortcut: 'Shift+Alt+C', onClick: () => run(() => onCopyPath(file.path)) },
      { label: 'Copy Relative Path', shortcut: 'Ctrl+K Ctrl+Shift+C', onClick: () => run(() => onCopyRelativePath(file.path)) },
      { label: 'Copy Breadcrumbs Path', onClick: () => run(() => onCopyBreadcrumbsPath(file.path)) },
    ],
    [{ label: 'Reopen Editor With...', disabled: true }],
    [{ label: 'Share', submenu: true, disabled: true }],
    [{ label: 'Add File to Chat', onClick: () => run(() => onAddFileToChat(file.path)) }],
    [
      { label: 'Reveal in File Explorer', shortcut: 'Shift+Alt+R', onClick: () => run(() => onRevealInFileExplorer(file.path)) },
      { label: 'Reveal in Explorer View', onClick: () => run(() => onRevealInExplorerView(file.path)) },
    ],
    [
      { label: isPinned ? 'Unpin' : 'Pin', shortcut: 'Ctrl+K Shift+Enter', onClick: () => run(() => onTogglePin(file.id)) },
    ],
    [
      { label: 'Split Right', shortcut: 'Ctrl+\\', onClick: () => run(() => onSplitRight(file.id)) },
      { label: 'Split & Move', submenu: true, disabled: true },
    ],
    [
      { label: 'Move into New Window', disabled: true },
      { label: 'Copy into New Window', shortcut: 'Ctrl+K O', disabled: true },
    ],
    [{ label: 'Find File References', onClick: () => run(() => onFindFileReferences(file.path)) }],
  ];

  const menu = (
    <div
      ref={menuRef}
      className="fixed z-[99999] min-w-[240px] py-1 rounded-md text-[13px] select-none"
      style={{
        left: pos.x,
        top: pos.y,
        visibility: pos.ready ? 'visible' : 'hidden',
        background: 'var(--vsc-menu-background, var(--vsc-side-bar-background, #1e1e1e))',
        border: '1px solid var(--vsc-side-bar-border, #454545)',
        boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
        color: 'var(--vsc-foreground, #cccccc)',
        fontFamily: 'inherit',
        maxHeight: 'calc(100vh - 40px)',
        overflowY: 'auto',
        pointerEvents: 'auto',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {sections.map((items, sIdx) => (
        <React.Fragment key={sIdx}>
          {sIdx > 0 && <div className="my-1" style={{ borderTop: '1px solid var(--vsc-side-bar-border, #454545)' }} />}
          {items.map((item, iIdx) => (
            <button
              key={iIdx}
              disabled={item.disabled}
              onClick={item.onClick}
              className="w-full flex items-center justify-between gap-8 px-3 py-[4px] text-left transition-colors"
              style={{
                color: item.disabled ? 'var(--vsc-description-foreground, #6f6f6f)' : 'var(--vsc-foreground, #cccccc)',
                cursor: item.disabled ? 'default' : 'pointer',
                background: 'transparent',
              }}
              onMouseEnter={(e) => { if (!item.disabled) e.currentTarget.style.background = 'var(--vsc-list-hover-background, #04395e)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <span>{item.label}</span>
              <span className="flex items-center gap-1 text-xs opacity-60">
                {item.shortcut}
                {item.submenu && <span className="ml-1">&#8250;</span>}
              </span>
            </button>
          ))}
        </React.Fragment>
      ))}
    </div>
  );

  return createPortal(menu, document.body);
};

export default TabContextMenu;