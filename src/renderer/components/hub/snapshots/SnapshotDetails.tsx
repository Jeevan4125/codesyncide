// src/renderer/components/hub/snapshots/SnapshotDetails.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import { CodeSyncTask } from '../../../types/task'; // <-- ADD THIS IMPORT
import { useTaskStore } from '../../../store/taskStore';
import { X, Star, GitBranch, File, Clock, Calendar, Tag, FolderOpen } from 'lucide-react';

interface SnapshotDetailsProps {
  snapshot: CodeSyncSnapshot;
  onClose: () => void;
  onRestore: (id: string, files?: string[]) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onStar: (id: string) => void;
  onUnstar: (id: string) => void;
}

const SnapshotDetails: React.FC<SnapshotDetailsProps> = ({
  snapshot,
  onClose,
  onRestore,
  onDelete,
  onRename,
  onStar,
  onUnstar,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(snapshot.name);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { getTask } = useTaskStore();

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'long',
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
      onRename(snapshot.id, renameValue.trim());
    }
    setIsRenaming(false);
  }, [renameValue, snapshot.name, snapshot.id, onRename]);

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

  const handleRestoreClick = useCallback(() => {
    onRestore(snapshot.id);
    onClose();
  }, [snapshot.id, onRestore, onClose]);

  const handleDeleteClick = useCallback(() => {
    setShowDeleteConfirm(true);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    onDelete(snapshot.id);
    onClose();
  }, [snapshot.id, onDelete, onClose]);

  const handleStarToggle = useCallback(() => {
    if (snapshot.isStarred) {
      onUnstar(snapshot.id);
    } else {
      onStar(snapshot.id);
    }
  }, [snapshot.isStarred, snapshot.id, onStar, onUnstar]);

  // Get related tasks - filter out undefined
  const relatedTasks = snapshot.taskIds
    ?.map(id => getTask(id))
    .filter((task): task is CodeSyncTask => task !== undefined) || [];

  const getPriorityIcon = (priority?: string) => {
    switch (priority) {
      case 'critical': return '🚨';
      case 'high': return '🔴';
      case 'medium': return '🟡';
      case 'low': return '🟢';
      default: return '●';
    }
  };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={onClose}
    >
      <div
        className="relative w-[500px] max-h-[90vh] overflow-y-auto rounded-lg shadow-2xl"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background)',
          border: '1px solid var(--vsc-side-bar-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--vsc-side-bar-border)]">
          <div className="flex items-center gap-2 min-w-0">
            {isRenaming ? (
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleRenameSubmit}
                className="text-sm font-semibold bg-transparent outline-none border-b border-blue-400"
                style={{ color: 'var(--vsc-foreground)' }}
                autoFocus
              />
            ) : (
              <>
                {snapshot.isStarred && <Star size={16} className="fill-yellow-400 text-yellow-400" />}
                <h3 className="text-sm font-semibold text-primary truncate">
                  {snapshot.name}
                </h3>
              </>
            )}
            {snapshot.status === 'creating' && (
              <span className="text-[8px] text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded">
                creating...
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Star and Rename actions */}
          <div className="flex gap-2">
            <button
              onClick={handleStarToggle}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                snapshot.isStarred
                  ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                  : 'bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary'
              }`}
            >
              {snapshot.isStarred ? '⭐ Starred' : '☆ Star'}
            </button>
            <button
              onClick={() => setIsRenaming(true)}
              className="px-3 py-1 rounded text-xs font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors"
            >
              Rename
            </button>
            <button
              onClick={handleDeleteClick}
              className="px-3 py-1 rounded text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors"
            >
              Delete
            </button>
          </div>

          {/* Created */}
          <div>
            <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Created</div>
            <div className="text-xs text-primary flex items-center gap-2 mt-0.5">
              <Calendar size={12} className="text-secondary/40" />
              {formatDate(snapshot.createdAt)} • {formatTime(snapshot.createdAt)}
            </div>
          </div>

          {/* Description */}
          {snapshot.description && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Description</div>
              <div className="text-xs text-secondary/70 mt-0.5">{snapshot.description}</div>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded p-2" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)' }}>
              <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">Files</div>
              <div className="text-sm font-medium text-primary">{snapshot.fileCount}</div>
            </div>
            <div className="rounded p-2" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)' }}>
              <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">Changed</div>
              <div className="text-sm font-medium text-yellow-500">{snapshot.changedFileCount}</div>
            </div>
          </div>

          {/* Git metadata */}
          {snapshot.metadata?.branch && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Branch</div>
              <div className="text-xs text-primary flex items-center gap-2 mt-0.5">
                <GitBranch size={12} className="text-secondary/40" />
                {snapshot.metadata.branch}
                {snapshot.metadata.commitHash && (
                  <span className="text-[9px] text-secondary/40">
                    {snapshot.metadata.commitHash.slice(0, 7)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Tags */}
          {snapshot.tags && snapshot.tags.length > 0 && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Tags</div>
              <div className="flex flex-wrap gap-1 mt-0.5">
                {snapshot.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[8px] px-1.5 py-0.5 rounded bg-secondary/10 text-secondary/60"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Related Tasks */}
          {relatedTasks.length > 0 && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Related Tasks</div>
              <div className="space-y-1 mt-0.5">
                {relatedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center gap-1.5 px-2 py-1 rounded text-xs"
                    style={{
                      backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                      color: 'var(--vsc-foreground)',
                    }}
                  >
                    <span>{getPriorityIcon(task.priority)}</span>
                    <span className="truncate">{task.title}</span>
                    <span className="text-[8px] text-secondary/40 ml-auto">
                      {task.status === 'todo' ? 'TODO' : task.status === 'in-progress' ? 'IN PROGRESS' : 'DONE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-4 border-t border-[var(--vsc-side-bar-border)]">
            <button
              onClick={handleRestoreClick}
              className="flex-1 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              Restore Snapshot
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded text-xs font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
            >
              Close
            </button>
          </div>
        </div>

        {/* Delete Confirmation */}
        {showDeleteConfirm && (
          <div
            className="absolute inset-0 flex items-center justify-center rounded-lg"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.7)' }}
          >
            <div
              className="p-6 rounded-lg max-w-sm"
              style={{
                backgroundColor: 'var(--vsc-sideBar-background)',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <h4 className="text-sm font-semibold text-primary mb-2">Delete Snapshot?</h4>
              <p className="text-xs text-secondary/70 mb-4">
                "{snapshot.name}" will be permanently removed.
              </p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1 rounded text-xs text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-3 py-1 rounded text-xs font-medium bg-red-600 hover:bg-red-500 text-white transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SnapshotDetails;