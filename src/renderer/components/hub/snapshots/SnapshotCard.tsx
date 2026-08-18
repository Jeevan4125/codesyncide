// src/renderer/components/hub/snapshots/SnapshotCard.tsx

import React, { useState, useCallback } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import { Star, MoreVertical, Clock, File, GitBranch } from 'lucide-react';
import SnapshotContextMenu from './SnapshotContextMenu';

interface SnapshotCardProps {
  snapshot: CodeSyncSnapshot;
  onOpen: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onStar: () => void;
  onUnstar: () => void;
  onRename: (newName: string) => Promise<void>;
}

const SnapshotCard: React.FC<SnapshotCardProps> = ({
  snapshot,
  onOpen,
  onDelete,
  onRestore,
  onStar,
  onUnstar,
  onRename,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(snapshot.name);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleRenameSubmit = useCallback(async () => {
    if (renameValue.trim() && renameValue !== snapshot.name) {
      await onRename(renameValue.trim());
    }
    setIsRenaming(false);
  }, [renameValue, snapshot.name, onRename]);

  const handleRenameCancel = useCallback(() => {
    setRenameValue(snapshot.name);
    setIsRenaming(false);
  }, [snapshot.name]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleRenameSubmit();
    } else if (e.key === 'Escape') {
      handleRenameCancel();
    }
  }, [handleRenameSubmit, handleRenameCancel]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setShowContextMenu(true);
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setShowContextMenu(false);
  }, []);

  return (
    <div
      className="rounded-lg p-3 transition-all duration-150 hover:scale-[1.01] cursor-pointer group"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
      onContextMenu={handleContextMenu}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0" onClick={onOpen}>
          {/* Name */}
          {isRenaming ? (
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleRenameSubmit}
              className="text-sm font-medium bg-transparent outline-none border-b border-blue-400"
              style={{ color: 'var(--vsc-foreground)' }}
              autoFocus
            />
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-primary">
                {snapshot.isStarred && '⭐ '}
                {snapshot.name}
              </span>
              {snapshot.status === 'creating' && (
                <span className="text-[8px] text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded">
                  creating...
                </span>
              )}
            </div>
          )}

          {/* Description */}
          {snapshot.description && (
            <div className="text-xs text-secondary/60 truncate mt-0.5">
              {snapshot.description}
            </div>
          )}

          {/* Metadata */}
          <div className="flex items-center gap-3 mt-1.5 text-[9px] text-secondary/40">
            <span>{formatDate(snapshot.createdAt)} • {formatTime(snapshot.createdAt)}</span>
            <span className="flex items-center gap-0.5">
              <File size={9} />
              {snapshot.fileCount} files
            </span>
            {snapshot.changedFileCount > 0 && (
              <span className="text-yellow-500/60">
                {snapshot.changedFileCount} changed
              </span>
            )}
            {snapshot.metadata?.branch && (
              <span className="flex items-center gap-0.5">
                <GitBranch size={9} />
                {snapshot.metadata.branch}
              </span>
            )}
          </div>

          {/* Tags */}
          {snapshot.tags && snapshot.tags.length > 0 && (
            <div className="flex gap-1 mt-1">
              {snapshot.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="text-[7px] px-1.5 py-0.5 rounded bg-secondary/10 text-secondary/40"
                >
                  #{tag}
                </span>
              ))}
              {snapshot.tags.length > 3 && (
                <span className="text-[7px] text-secondary/30">+{snapshot.tags.length - 3}</span>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 flex-shrink-0 ml-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              snapshot.isStarred ? onUnstar() : onStar();
            }}
            className="p-1 rounded hover:bg-btn-hover/30 transition-colors"
            title={snapshot.isStarred ? 'Unstar' : 'Star'}
          >
            <Star
              size={14}
              className={snapshot.isStarred ? 'fill-yellow-400 text-yellow-400' : 'text-secondary/40'}
            />
          </button>
          <button
            onClick={onRestore}
            className="px-2 py-0.5 rounded text-[9px] font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            Restore
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleContextMenu(e);
            }}
            className="p-1 rounded hover:bg-btn-hover/30 text-secondary/40 hover:text-secondary transition-colors"
          >
            <MoreVertical size={14} />
          </button>
        </div>
      </div>

      {/* Context Menu */}
      {showContextMenu && (
        <SnapshotContextMenu
          snapshot={snapshot}
          x={contextMenuPos.x}
          y={contextMenuPos.y}
          onClose={handleCloseContextMenu}
          onOpen={onOpen}
          onDelete={onDelete}
          onRestore={onRestore}
          onStar={onStar}
          onUnstar={onUnstar}
          onRename={() => setIsRenaming(true)}
        />
      )}
    </div>
  );
};

export default SnapshotCard;