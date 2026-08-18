// src/renderer/components/hub/tasks/TaskContextMenu.tsx

import React, { useCallback, useEffect, useRef } from 'react';
import { CodeSyncTask, TaskStatus, TaskPriority } from '../../../types/task';

interface TaskContextMenuProps {
  task: CodeSyncTask;
  x: number;
  y: number;
  onClose: () => void;
  onOpen: () => void;
  onDelete: () => void;
  onMove: (status: TaskStatus) => void;
}

const TaskContextMenu: React.FC<TaskContextMenuProps> = ({
  task,
  x,
  y,
  onClose,
  onOpen,
  onDelete,
  onMove,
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

  // Adjust position to stay in viewport
  const menuStyle: React.CSSProperties = {
    position: 'fixed',
    left: Math.min(x, window.innerWidth - 220),
    top: Math.min(y, window.innerHeight - 300),
    zIndex: 1000,
    minWidth: '180px',
    backgroundColor: 'var(--vsc-sideBar-background)',
    border: '1px solid var(--vsc-side-bar-border)',
    borderRadius: '6px',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
    padding: '4px',
  };

  const menuItemStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    width: '100%',
    padding: '6px 12px',
    fontSize: '11px',
    color: 'var(--vsc-foreground)',
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.1s',
  };

  const getPriorityLabel = (priority: TaskPriority): string => {
    switch (priority) {
      case 'critical': return '🚨 Critical';
      case 'high': return '🔴 High';
      case 'medium': return '🟡 Medium';
      case 'low': return '🟢 Low';
      default: return priority;
    }
  };

  const getStatusLabel = (status: TaskStatus): string => {
    switch (status) {
      case 'todo': return 'TODO';
      case 'in-progress': return 'IN PROGRESS';
      case 'done': return 'DONE';
      default: return status;
    }
  };

  const availableStatuses: TaskStatus[] = ['todo', 'in-progress', 'done'];
  const availablePriorities: TaskPriority[] = ['critical', 'high', 'medium', 'low'];

  return (
    <div ref={menuRef} style={menuStyle}>
      {/* Open */}
      <button style={menuItemStyle} onClick={() => { onOpen(); onClose(); }}>
        📄 Open
      </button>

      {/* Move to status */}
      {availableStatuses.map((status) => {
        if (status === task.status) return null;
        return (
          <button
            key={status}
            style={menuItemStyle}
            onClick={() => { onMove(status); onClose(); }}
          >
            → {getStatusLabel(status)}
          </button>
        );
      })}

      <hr style={{ borderColor: 'var(--vsc-side-bar-border)', margin: '4px 8px' }} />

      {/* Change Priority */}
      {availablePriorities.map((priority) => {
        if (priority === task.priority) return null;
        return (
          <button
            key={priority}
            style={menuItemStyle}
            onClick={() => {
              // Update priority through onMove with a special flag
              // We'll use onOpen to trigger edit mode
              onClose();
              // This will be handled by the parent component
            }}
          >
            {getPriorityLabel(priority)}
          </button>
        );
      })}

      <hr style={{ borderColor: 'var(--vsc-side-bar-border)', margin: '4px 8px' }} />

      {/* Delete */}
      <button
        style={{ ...menuItemStyle, color: 'var(--vsc-errorForeground)' }}
        onClick={() => { onDelete(); onClose(); }}
      >
        🗑 Delete
      </button>
    </div>
  );
};

export default TaskContextMenu;