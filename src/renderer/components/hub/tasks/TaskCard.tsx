// src/renderer/components/hub/tasks/TaskCard.tsx

import React, { useCallback, useRef, useState } from 'react';
import { CodeSyncTask, TaskStatus, TaskPriority } from '../../../types/task';
import TaskContextMenu from './TaskContextMenu';

interface TaskCardProps {
  task: CodeSyncTask;
  onOpen: () => void;
  onDelete: () => void;
  onMove: (status: TaskStatus) => void;
  onPriorityChange: (priority: TaskPriority) => void; // + NEW
}

const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onOpen,
  onDelete,
  onMove,
  onPriorityChange, // + NEW
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });
  const cardRef = useRef<HTMLDivElement>(null);

  const getPriorityColor = (priority: TaskPriority): string => {
    switch (priority) {
      case 'critical': return 'text-red-500 bg-red-500/10';
      case 'high': return 'text-orange-500 bg-orange-500/10';
      case 'medium': return 'text-yellow-500 bg-yellow-500/10';
      case 'low': return 'text-green-500 bg-green-500/10';
      default: return 'text-secondary/40 bg-secondary/10';
    }
  };

  const getPriorityIcon = (priority: TaskPriority): string => {
    switch (priority) {
      case 'critical': return '🚨';
      case 'high': return '🔴';
      case 'medium': return '🟡';
      case 'low': return '🟢';
      default: return '●';
    }
  };

  const getPriorityLabel = (priority: TaskPriority): string => {
    switch (priority) {
      case 'critical': return 'Critical';
      case 'high': return 'High';
      case 'medium': return 'Medium';
      case 'low': return 'Low';
      default: return '';
    }
  };

  const getDueDateLabel = (dueDate?: number): string | null => {
    if (!dueDate) return null;
    const now = Date.now();
    const diff = dueDate - now;
    const days = Math.ceil(diff / (24 * 60 * 60 * 1000));

    if (days < 0) return `Overdue by ${Math.abs(days)}d`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    if (days <= 7) return `Due in ${days}d`;
    return new Date(dueDate).toLocaleDateString();
  };

  const isOverdue = task.dueDate && task.dueDate < Date.now() && task.status !== 'done';

  const handleDragStart = useCallback((e: React.DragEvent) => {
    setIsDragging(true);
    e.dataTransfer.setData('text/plain', task.id);
    e.dataTransfer.effectAllowed = 'move';
  }, [task.id]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setShowContextMenu(true);
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setShowContextMenu(false);
  }, []);

  const handleClick = useCallback(() => {
    onOpen();
  }, [onOpen]);

  return (
    <>
      <div
        ref={cardRef}
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        className={`rounded-lg p-2.5 cursor-pointer transition-all duration-150 group
          ${isDragging ? 'opacity-50 scale-95' : 'hover:scale-[1.02]'}
          ${isOverdue ? 'border-l-2 border-l-red-500' : ''}
        `}
        style={{
          backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
          border: '1px solid var(--vsc-side-bar-border)',
          boxShadow: isDragging ? '0 4px 12px rgba(0,0,0,0.2)' : 'none',
        }}
      >
        {/* Priority badge */}
        <div className="flex items-center gap-1.5 mb-1">
          <span className={`text-[8px] font-semibold px-1.5 py-0.5 rounded ${getPriorityColor(task.priority)}`}>
            {getPriorityIcon(task.priority)} {getPriorityLabel(task.priority)}
          </span>
          {isOverdue && (
            <span className="text-[8px] font-semibold px-1.5 py-0.5 rounded bg-red-500/20 text-red-500">
              OVERDUE
            </span>
          )}
        </div>

        {/* Title */}
        <div className="text-xs font-medium text-primary truncate">
          {task.title}
        </div>

        {/* Description preview */}
        {task.description && (
          <div className="text-[9px] text-secondary/50 truncate mt-0.5">
            {task.description}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between mt-1.5">
          <div className="flex items-center gap-1.5">
            {task.tags && task.tags.length > 0 && (
              <div className="flex items-center gap-0.5">
                {task.tags.slice(0, 2).map((tag) => (
                  <span key={tag} className="text-[7px] px-1 py-0.5 rounded bg-secondary/10 text-secondary/40">
                    #{tag}
                  </span>
                ))}
                {task.tags.length > 2 && (
                  <span className="text-[7px] text-secondary/30">+{task.tags.length - 2}</span>
                )}
              </div>
            )}
          </div>

          {task.dueDate && (
            <span className={`text-[8px] ${isOverdue ? 'text-red-500' : 'text-secondary/40'}`}>
              {getDueDateLabel(task.dueDate)}
            </span>
          )}
        </div>

        {/* Related files indicator */}
        {task.relatedFiles && task.relatedFiles.length > 0 && (
          <div className="flex items-center gap-1 mt-1">
            <span className="text-[7px] text-secondary/30">📄</span>
            <span className="text-[7px] text-secondary/30 truncate">
              {task.relatedFiles.length} file{task.relatedFiles.length > 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Context Menu — now forwards onPriorityChange */}
      {showContextMenu && (
        <TaskContextMenu
          task={task}
          x={contextMenuPos.x}
          y={contextMenuPos.y}
          onClose={handleCloseContextMenu}
          onOpen={onOpen}
          onDelete={onDelete}
          onMove={onMove}
          onPriorityChange={onPriorityChange} // + FIXES BOTH ERRORS
        />
      )}
    </>
  );
};

export default TaskCard;