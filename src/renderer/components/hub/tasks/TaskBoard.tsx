// src/renderer/components/hub/tasks/TaskBoard.tsx

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useTaskStore } from '../../../store/taskStore';
import { taskService } from '../../../services/taskService';
import { CodeSyncTask, TaskStatus, TaskPriority, TaskFilter, TaskSortField, TaskSortOrder } from '../../../types/task';
import TaskColumn from './TaskColumn';
import TaskModal from './TaskModal';
import TaskFilters from './TaskFilters';
import TaskSearch from './TaskSearch';
import { Plus, Filter, SortAsc, SortDesc } from 'lucide-react';

const TaskBoard: React.FC = () => {
  const { tasks, getFilteredTasks, getSortedTasks, getPendingTasksCount, getOverdueCount, getHighPriorityCount } = useTaskStore();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<CodeSyncTask | null>(null);
  const [filter, setFilter] = useState<TaskFilter>({});
  const [sortBy, setSortBy] = useState<TaskSortField>('priority');
  const [sortOrder, setSortOrder] = useState<TaskSortOrder>('asc');
  const [showFilters, setShowFilters] = useState(false);

  // Get filtered and sorted tasks
  const filteredTasks = useMemo(() => {
    const filtered = getFilteredTasks(filter);
    return getSortedTasks(filtered, sortBy, sortOrder);
  }, [tasks, filter, sortBy, sortOrder, getFilteredTasks, getSortedTasks]);

  // Group by status
  const todoTasks = filteredTasks.filter(t => t.status === 'todo');
  const inProgressTasks = filteredTasks.filter(t => t.status === 'in-progress');
  const doneTasks = filteredTasks.filter(t => t.status === 'done');

  const pendingCount = getPendingTasksCount();
  const overdueCount = getOverdueCount();
  const highPriorityCount = getHighPriorityCount();

  // Unified save handler for both create and update
  const handleSaveTask = useCallback((id: string | undefined, taskData: Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (id) {
      // Update existing task
      taskService.updateTask(id, taskData);
      setEditingTask(null);
    } else {
      // Create new task
      taskService.createTask(taskData.title, {
        description: taskData.description,
        priority: taskData.priority,
        status: taskData.status,
        dueDate: taskData.dueDate,
        relatedFiles: taskData.relatedFiles,
        tags: taskData.tags,
      });
      setShowCreateModal(false);
    }
  }, []);

  const handleDeleteTask = useCallback((id: string) => {
    taskService.deleteTask(id);
    setEditingTask(null);
  }, []);

  const handleMoveTask = useCallback((id: string, newStatus: TaskStatus) => {
    taskService.updateTask(id, { status: newStatus });
  }, []);

  const handleOpenTask = useCallback((task: CodeSyncTask) => {
    setEditingTask(task);
  }, []);

  const handleFilterChange = useCallback((newFilter: TaskFilter) => {
    setFilter(newFilter);
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilter({});
  }, []);

  const handleSortChange = useCallback((field: TaskSortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  }, [sortBy, sortOrder]);

  const activeFilterCount = Object.keys(filter).filter(key => {
    const value = filter[key as keyof TaskFilter];
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== '';
  }).length;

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
            title="Sort tasks"
          >
            {sortOrder === 'asc' ? <SortAsc size={16} /> : <SortDesc size={16} />}
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3 py-1.5 rounded text-xs font-medium transition-colors duration-150
                       bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
          >
            <Plus size={14} />
            New Task
          </button>
        </div>
      </div>

      {/* Filters */}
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
        />
        <TaskColumn
          title="IN PROGRESS"
          status="in-progress"
          tasks={inProgressTasks}
          onMoveTask={handleMoveTask}
          onOpenTask={handleOpenTask}
          onDeleteTask={handleDeleteTask}
        />
        <TaskColumn
          title="DONE"
          status="done"
          tasks={doneTasks}
          onMoveTask={handleMoveTask}
          onOpenTask={handleOpenTask}
          onDeleteTask={handleDeleteTask}
        />
      </div>

      {/* Create/Edit Modal */}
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