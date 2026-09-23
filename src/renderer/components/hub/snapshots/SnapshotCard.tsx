// src/renderer/components/hub/snapshots/SnapshotCard.tsx

import React, { useState, useCallback } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import { Star, MoreVertical, File, GitBranch, Clock, Eye } from 'lucide-react';
import SnapshotContextMenu from './SnapshotContextMenu';

interface SnapshotCardProps {
  snapshot: CodeSyncSnapshot;
  onOpen: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onStar: () => void;
  onUnstar: () => void;
  onRename: (newName: string) => Promise<void>;
  onViewDetails?: () => void;  // NEW: callback for details view
}

const SnapshotCard: React.FC<SnapshotCardProps> = ({
  snapshot,
  onOpen,
  onDelete,
  onRestore,
  onStar,
  onUnstar,
  onRename,
  onViewDetails,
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

  const isSafetySnapshot = snapshot.tags?.includes('safety') || snapshot.tags?.includes('auto');

  return (
    <div
      className="rounded-lg p-3 transition-all duration-150 hover:bg-btn-hover/20 cursor-pointer group"
      style={{
        backgroundColor: isSafetySnapshot 
          ? 'rgba(255, 200, 0, 0.05)' 
          : 'var(--vsc-toolbar-hoverBackground)',
        border: `1px solid ${isSafetySnapshot ? 'rgba(255, 200, 0, 0.15)' : 'var(--vsc-side-bar-border)'}`,
      }}
      onContextMenu={handleContextMenu}
    >
      <div className="flex items-start justify-between gap-2">
        {/* Left side - Content */}
        <div className="flex-1 min-w-0" onClick={onOpen}>
          <div className="flex items-center gap-2">
            {isRenaming ? (
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleRenameSubmit}
                className="text-sm font-medium bg-transparent outline-none border-b border-blue-400 flex-1"
                style={{ color: 'var(--vsc-foreground)' }}
                autoFocus
              />
            ) : (
              <>
                <span className="text-sm font-medium text-primary truncate">
                  {snapshot.isStarred && '⭐ '}
                  {snapshot.name}
                </span>
                {isSafetySnapshot && (
                  <span 
                    className="text-[8px] px-1.5 py-0.5 rounded flex-shrink-0"
                    style={{
                      backgroundColor: 'rgba(255, 200, 0, 0.15)',
                      color: 'rgb(255, 200, 0)',
                      border: '1px solid rgba(255, 200, 0, 0.2)',
                    }}
                  >
                    🔒 Safety
                  </span>
                )}
                {snapshot.status === 'creating' && (
                  <span className="text-[8px] text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded flex-shrink-0">
                    creating...
                  </span>
                )}
                {snapshot.status === 'restoring' && (
                  <span className="text-[8px] text-blue-400 bg-blue-400/10 px-1.5 py-0.5 rounded flex-shrink-0">
                    restoring...
                  </span>
                )}
              </>
            )}
          </div>

          {snapshot.description && (
            <div className="text-xs text-secondary/60 truncate mt-0.5">
              {snapshot.description}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[9px] text-secondary/40">
            <span className="flex items-center gap-0.5">
              <Clock size={9} />
              {formatDate(snapshot.createdAt)} • {formatTime(snapshot.createdAt)}
            </span>
            <span className="flex items-center gap-0.5">
              <File size={9} />
              {snapshot.fileCount} files
            </span>
            {snapshot.changedFileCount !== undefined && snapshot.changedFileCount > 0 && (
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

          {snapshot.tags && snapshot.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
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

        {/* Right side - Actions */}
        <div className="flex items-center gap-0.5 flex-shrink-0 ml-2">
          {/* DETAILS BUTTON - Opens details in a new view */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (onViewDetails) {
                onViewDetails();
              } else {
                onOpen();
              }
            }}
            className="p-1.5 rounded hover:bg-btn-hover/30 text-secondary/40 hover:text-secondary transition-colors"
            title="View Details"
          >
            <Eye size={14} />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              snapshot.isStarred ? onUnstar() : onStar();
            }}
            className="p-1.5 rounded hover:bg-btn-hover/30 transition-colors"
            title={snapshot.isStarred ? 'Unstar' : 'Star'}
          >
            <Star
              size={14}
              className={snapshot.isStarred ? 'fill-yellow-400 text-yellow-400' : 'text-secondary/40'}
            />
          </button>
          
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRestore();
            }}
            className="px-2.5 py-1 rounded text-[9px] font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap"
          >
            Restore
          </button>
          
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleContextMenu(e);
            }}
            className="p-1.5 rounded hover:bg-btn-hover/30 text-secondary/40 hover:text-secondary transition-colors"
          >
            <MoreVertical size={14} />
          </button>
        </div>
      </div>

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
          onViewDetails={onViewDetails}
        />
      )}
    </div>
  );
};

export default SnapshotCard;