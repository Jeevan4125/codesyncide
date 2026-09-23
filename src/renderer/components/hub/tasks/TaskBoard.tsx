// src/renderer/components/hub/tasks/TaskBoard.tsx

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useTaskStore } from '../../../store/taskStore';
import { taskService } from '../../../services/taskService';
import { taskApi, connectTaskSocket } from '../../../services/taskApi';
import {
  CodeSyncTask, TaskStatus, TaskPriority, TaskFilter,
  TaskSortField, TaskSortOrder
} from '../../../types/task';
import { useWorkspaceStore } from '../../../store/workspaceStore';
import TaskColumn from './TaskColumn';
import TaskModal from './TaskModal';
import TaskFilters from './TaskFilters';
import TaskSearch from './TaskSearch';
import QuickAddTask from './QuickAddTask';
import { Plus, Filter, SortAsc, SortDesc, Loader2 } from 'lucide-react';

const TaskBoard: React.FC = () => {
  const {
    tasks, getFilteredTasks, getSortedTasks, getPendingTasksCount,
    getOverdueCount, getHighPriorityCount, upsertTask, removeTask,
  } = useTaskStore();
  const { workspacePath } = useWorkspaceStore();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<CodeSyncTask | null>(null);
  const [filter, setFilter] = useState<TaskFilter>({});
  const [sortBy, setSortBy] = useState<TaskSortField>('priority');
  const [sortOrder, setSortOrder] = useState<TaskSortOrder>('asc');
  const [showFilters, setShowFilters] = useState(false);

  // + Track in-flight mutations for subtle UI feedback
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  const markSaving = useCallback((id: string, on: boolean) => {
    setSavingIds(prev => {
      const next = new Set(prev);
      on ? next.add(id) : next.delete(id);
      return next;
    });
  }, []);

  // + Real-time socket subscription with proper reconnect cleanup
  useEffect(() => {
    if (!workspacePath) return;
    let disconnect: (() => void) | undefined;
    let cancelled = false;

    try {
      disconnect = connectTaskSocket(workspacePath, {
        onCreated: (task) => upsertTask(task),
        onUpdated: (task) => upsertTask(task),
        onMoved: (task) => upsertTask(task),
        onDeleted: ({ id }) => removeTask(id),
      });
    } catch (err) {
      console.error('[TaskBoard] Socket connect failed:', err);
    }

    return () => {
      cancelled = true;
      try { disconnect?.(); } catch { /* noop */ }
    };
  }, [workspacePath, upsertTask, removeTask]);

  // + Memoize derived lists
  const filteredTasks = useMemo(() => {
    const filtered = getFilteredTasks(filter);
    return getSortedTasks(filtered, sortBy, sortOrder);
  }, [tasks, filter, sortBy, sortOrder, getFilteredTasks, getSortedTasks]);

  const { todoTasks, inProgressTasks, doneTasks } = useMemo(() => ({
    todoTasks: filteredTasks.filter(t => t.status === 'todo'),
    inProgressTasks: filteredTasks.filter(t => t.status === 'in-progress'),
    doneTasks: filteredTasks.filter(t => t.status === 'done'),
  }), [filteredTasks]);

  const pendingCount = getPendingTasksCount();
  const overdueCount = getOverdueCount();
  const highPriorityCount = getHighPriorityCount();

  // ---- Unified save ----------------------------------------------------
  const handleSaveTask = useCallback(async (
    id: string | undefined,
    taskData: Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    const tempId = id || `temp-${Date.now()}`;
    markSaving(tempId, true);

    try {
      if (id) {
        const updated = await taskApi.update(id, taskData);
        upsertTask(updated);
        setEditingTask(null);
      } else {
        const created = await taskApi.create({
          ...taskData,
          workspaceId: workspacePath || undefined,
        });
        upsertTask(created);
        setShowCreateModal(false);
      }
    } catch (err) {
      console.error('[TaskBoard] Save failed, falling back to local:', err);
      if (id) {
        taskService.updateTask(id, taskData);
        setEditingTask(null);
      } else {
        taskService.createTask(taskData.title, taskData);
        setShowCreateModal(false);
      }
    } finally {
      markSaving(tempId, false);
    }
  }, [workspacePath, upsertTask, markSaving]);

  // ---- Quick add -------------------------------------------------------
  const handleQuickAdd = useCallback(async (input: {
    title: string;
    priority?: TaskPriority;
    tags?: string[];
  }) => {
    const tempId = `temp-${Date.now()}`;
    markSaving(tempId, true);
    try {
      const created = await taskApi.create({
        title: input.title,
        priority: input.priority || 'medium',
        status: 'todo',
        tags: input.tags,
        workspaceId: workspacePath || undefined,
      });
      upsertTask(created);
    } catch (err) {
      // Fallback locally, but still surface the error to QuickAddTask
      try {
        taskService.createTask(input.title, {
          priority: input.priority,
          tags: input.tags,
        });
      } catch { /* noop */ }
      throw err;
    } finally {
      markSaving(tempId, false);
    }
  }, [workspacePath, upsertTask, markSaving]);

  // ---- Delete ----------------------------------------------------------
  const handleDeleteTask = useCallback(async (id: string) => {
    const snapshot = tasks.find(t => t.id === id);
    // Optimistic remove
    removeTask(id);
    setEditingTask(null);

    try {
      await taskApi.remove(id);
    } catch (err) {
      console.error('[TaskBoard] Delete failed, restoring:', err);
      if (snapshot) upsertTask(snapshot); // rollback
    }
  }, [tasks, removeTask, upsertTask]);

  // ---- Move ------------------------------------------------------------
  const handleMoveTask = useCallback(async (id: string, newStatus: TaskStatus) => {
    const existing = tasks.find(t => t.id === id);
    if (!existing || existing.status === newStatus) return;

    markSaving(id, true);
    // Optimistic
    upsertTask({ ...existing, status: newStatus });

    try {
      const updated = await taskApi.move(id, newStatus);
      upsertTask(updated);
    } catch (err) {
      console.error('[TaskBoard] Move failed, reverting:', err);
      upsertTask(existing);
    } finally {
      markSaving(id, false);
    }
  }, [tasks, upsertTask, markSaving]);

  // + NEW: Priority change with optimistic update
  const handlePriorityChange = useCallback(async (id: string, priority: TaskPriority) => {
    const existing = tasks.find(t => t.id === id);
    if (!existing || existing.priority === priority) return;

    markSaving(id, true);
    upsertTask({ ...existing, priority });

    try {
      const updated = await taskApi.update(id, { priority });
      upsertTask(updated);
    } catch (err) {
      console.error('[TaskBoard] Priority change failed, reverting:', err);
      upsertTask(existing);
    } finally {
      markSaving(id, false);
    }
  }, [tasks, upsertTask, markSaving]);

  const handleOpenTask = useCallback((task: CodeSyncTask) => {
    setEditingTask(task);
  }, []);

  const handleFilterChange = useCallback((newFilter: TaskFilter) => {
    setFilter(newFilter);
  }, []);

  const handleClearFilters = useCallback(() => setFilter({}), []);

  const handleSortChange = useCallback((field: TaskSortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  }, [sortBy, sortOrder]);

  const activeFilterCount = useMemo(() =>
    Object.keys(filter).filter(key => {
      const value = filter[key as keyof TaskFilter];
      if (Array.isArray(value)) return value.length > 0;
      return value !== undefined && value !== '';
    }).length,
    [filter]
  );

  const isSavingAny = savingIds.size > 0;

  return (
    <div className="h-full flex flex-col p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-primary">📋 TASKS</h2>
          {pendingCount > 0 && (
            <span className="text-[10px] px-2 py-0.5 rounded bg-secondary/10 text-secondary/60">
              {pendingCount} pending
            </span>
          )}
          {overdueCount > 0 && (
            <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/10 text-red-500">
              {overdueCount} overdue
            </span>
          )}
          {highPriorityCount > 0 && (
            <span className="text-[10px] px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-500">
              {highPriorityCount} high priority
            </span>
          )}
          {/* + Subtle sync indicator */}
          {isSavingAny && (
            <span className="flex items-center gap-1 text-[10px] text-blue-400">
              <Loader2 size={10} className="animate-spin" /> syncing…
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <TaskSearch
            value={filter.search || ''}
            onChange={(search) => setFilter({ ...filter, search })}
          />

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`p-1.5 rounded transition-colors duration-150 relative ${
              showFilters || activeFilterCount > 0
                ? 'bg-btn-hover/30 text-primary'
                : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
            }`}
            title="Filter tasks"
          >
            <Filter size={16} />
            {activeFilterCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 text-[8px] font-bold bg-blue-500 text-white rounded-full flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            onClick={() => handleSortChange(sortBy === 'priority' ? 'dueDate' : 'priority')}
            className="p-1.5 rounded transition-colors duration-150 text-secondary hover:bg-btn-hover/30 hover:text-primary"
            title={`Sort by ${sortBy === 'priority' ? 'due date' : 'priority'} (${
              sortOrder === 'asc' ? 'ascending' : 'descending'
            })`}
          >
            {sortOrder === 'asc' ? <SortAsc size={16} /> : <SortDesc size={16} />}
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3 py-1.5 rounded text-xs font-medium transition-colors duration-150
                       bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
            title="Open full task form"
          >
            <Plus size={14} />
            New Task
          </button>
        </div>
      </div>

      <QuickAddTask onAdd={handleQuickAdd} />

      {showFilters && (
        <div className="mb-4 flex-shrink-0">
          <TaskFilters
            filter={filter}
            onChange={handleFilterChange}
            onClear={handleClearFilters}
          />
        </div>
      )}

      {/* Board */}
      <div className="flex-1 flex gap-4 overflow-x-auto min-h-0">
        <TaskColumn
          title="TODO"
          status="todo"
          tasks={todoTasks}
          onMoveTask={handleMoveTask}
          onOpenTask={handleOpenTask}
          onDeleteTask={handleDeleteTask}
          onPriorityChange={handlePriorityChange}
        />
        <TaskColumn
          title="IN PROGRESS"
          status="in-progress"
          tasks={inProgressTasks}
          onMoveTask={handleMoveTask}
          onOpenTask={handleOpenTask}
          onDeleteTask={handleDeleteTask}
          onPriorityChange={handlePriorityChange}
        />
        <TaskColumn
          title="DONE"
          status="done"
          tasks={doneTasks}
          onMoveTask={handleMoveTask}
          onOpenTask={handleOpenTask}
          onDeleteTask={handleDeleteTask}
          onPriorityChange={handlePriorityChange}
        />
      </div>

      {(showCreateModal || editingTask) && (
        <TaskModal
          task={editingTask || undefined}
          onSave={handleSaveTask}
          onDelete={editingTask ? handleDeleteTask : undefined}
          onClose={() => {
            setShowCreateModal(false);
            setEditingTask(null);
          }}
        />
      )}
    </div>
  );
};

export default TaskBoard;