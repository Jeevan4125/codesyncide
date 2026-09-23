// src/renderer/components/hub/tasks/TaskColumn.tsx

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { CodeSyncTask, TaskStatus, TaskPriority } from '../../../types/task';
import TaskCard from './TaskCard';

interface TaskColumnProps {
  title: string;
  status: TaskStatus;
  tasks: CodeSyncTask[];
  onMoveTask: (id: string, newStatus: TaskStatus) => void;
  onOpenTask: (task: CodeSyncTask) => void;
  onDeleteTask: (id: string) => void;
  onPriorityChange: (id: string, priority: TaskPriority) => void; // + NEW
}

const TaskColumn: React.FC<TaskColumnProps> = ({
  title,
  status,
  tasks,
  onMoveTask,
  onOpenTask,
  onDeleteTask,
  onPriorityChange,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounter = useRef(0);

  // + Reset drag state when drag ends anywhere (handles drop outside column)
  useEffect(() => {
    const reset = () => {
      dragCounter.current = 0;
      setIsDragOver(false);
    };
    window.addEventListener('dragend', reset);
    window.addEventListener('drop', reset);
    return () => {
      window.removeEventListener('dragend', reset);
      window.removeEventListener('drop', reset);
    };
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (dragCounter.current === 1) setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) setIsDragOver(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragOver(false);

    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) onMoveTask(taskId, status);
  }, [onMoveTask, status]);

  return (
    <div
      className={`flex-1 min-w-[250px] rounded-lg p-2 transition-all duration-150 ${
        isDragOver ? 'ring-1 ring-blue-400 scale-[1.01]' : ''
      }`}
      style={{
        border: '1px solid var(--vsc-side-bar-border)',
        backgroundColor: isDragOver
          ? 'var(--vsc-toolbar-hoverBackground)'
          : 'var(--vsc-sideBar-background)',
      }}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between px-2 py-1.5 mb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60">
          {title}
        </span>
        <span className="text-[9px] text-secondary/40 bg-secondary/10 px-1.5 py-0.5 rounded">
          {tasks.length}
        </span>
      </div>

      <div className="space-y-1.5 overflow-y-auto max-h-full">
        {tasks.length === 0 ? (
          <div className="text-center py-4 text-[10px] text-secondary/30">
            No tasks
          </div>
        ) : (
          tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onOpen={() => onOpenTask(task)}
              onDelete={() => onDeleteTask(task.id)}
              onMove={(newStatus: TaskStatus) => onMoveTask(task.id, newStatus)}
              onPriorityChange={(p: TaskPriority) => onPriorityChange(task.id, p)} // + NEW
            />
          ))
        )}
      </div>
    </div>
  );
};

export default TaskColumn;