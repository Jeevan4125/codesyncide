// src/renderer/store/taskStore.ts

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CodeSyncTask, TaskStatus, TaskPriority, TaskFilter, TaskSortField, TaskSortOrder } from '../types/task';

interface TaskState {
  tasks: CodeSyncTask[];
  workspacePath: string | null;
  isLoading: boolean;
  error: string | null;
}

interface TaskActions {
  // CRUD
  addTask: (task: Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>) => CodeSyncTask;
  updateTask: (id: string, updates: Partial<Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>>) => void;
  deleteTask: (id: string) => void;
  moveTask: (id: string, newStatus: TaskStatus) => void;
  getTask: (id: string) => CodeSyncTask | undefined;
  getTasks: () => CodeSyncTask[];
  setTasks: (tasks: CodeSyncTask[]) => void;
  clearTasks: () => void;

  // ➕ Networked/upsert helpers (used by TaskBoard + socket events)
  upsertTask: (task: CodeSyncTask) => void;
  removeTask: (id: string) => void;

  // Selectors
  getTodoTasks: () => CodeSyncTask[];
  getInProgressTasks: () => CodeSyncTask[];
  getDoneTasks: () => CodeSyncTask[];
  getHighPriorityTasks: () => CodeSyncTask[];
  getOverdueTasks: () => CodeSyncTask[];
  getTasksByStatus: (status: TaskStatus) => CodeSyncTask[];
  getPendingTasksCount: () => number;
  getOverdueCount: () => number;
  getHighPriorityCount: () => number;

  // Workspace
  setWorkspace: (path: string) => void;
  getWorkspace: () => string | null;

  // Filter/Sort
  getFilteredTasks: (filter: TaskFilter) => CodeSyncTask[];
  getSortedTasks: (tasks: CodeSyncTask[], sortBy: TaskSortField, order: TaskSortOrder) => CodeSyncTask[];
}

type TaskStore = TaskState & TaskActions;

const generateId = () => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

export const useTaskStore = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],
      workspacePath: null,
      isLoading: false,
      error: null,

      // ===== CRUD =====
      addTask: (taskData) => {
        const now = Date.now();
        const task: CodeSyncTask = {
          id: generateId(),
          ...taskData,
          createdAt: now,
          updatedAt: now,
          completedAt: taskData.status === 'done' ? now : undefined,
        };

        set((state) => ({
          tasks: [...state.tasks, task],
        }));

        return task;
      },

      updateTask: (id, updates) => {
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== id) return task;

            const updated = {
              ...task,
              ...updates,
              updatedAt: Date.now(),
              completedAt: updates.status === 'done' ? Date.now() : task.completedAt,
            };

            return updated;
          }),
        }));
      },

      deleteTask: (id) => {
        set((state) => ({
          tasks: state.tasks.filter((task) => task.id !== id),
        }));
      },

      moveTask: (id, newStatus) => {
        get().updateTask(id, { status: newStatus });
      },

      getTask: (id) => {
        return get().tasks.find((task) => task.id === id);
      },

      getTasks: () => {
        return get().tasks;
      },

      setTasks: (tasks) => {
        set({ tasks });
      },

      clearTasks: () => {
        set({ tasks: [] });
      },

      // ===== Upsert / Remove (network-aware) =====
      upsertTask: (task) => {
        set((state) => {
          const idx = state.tasks.findIndex((t) => t.id === task.id);
          if (idx === -1) {
            return { tasks: [...state.tasks, task] };
          }
          const next = [...state.tasks];
          next[idx] = task;
          return { tasks: next };
        });
      },

      removeTask: (id) => {
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id),
        }));
      },

      // ===== Selectors =====
      getTodoTasks: () => {
        return get().tasks.filter((task) => task.status === 'todo');
      },

      getInProgressTasks: () => {
        return get().tasks.filter((task) => task.status === 'in-progress');
      },

      getDoneTasks: () => {
        return get().tasks.filter((task) => task.status === 'done');
      },

      getHighPriorityTasks: () => {
        return get().tasks.filter(
          (task) => task.priority === 'high' || task.priority === 'critical'
        );
      },

      getOverdueTasks: () => {
        const now = Date.now();
        return get().tasks.filter(
          (task) =>
            task.dueDate &&
            task.dueDate < now &&
            task.status !== 'done'
        );
      },

      getTasksByStatus: (status) => {
        return get().tasks.filter((task) => task.status === status);
      },

      getPendingTasksCount: () => {
        return get().tasks.filter((task) => task.status !== 'done').length;
      },

      getOverdueCount: () => {
        return get().getOverdueTasks().length;
      },

      getHighPriorityCount: () => {
        return get().getHighPriorityTasks().length;
      },

      // ===== Workspace =====
      setWorkspace: (path) => {
        set({ workspacePath: path });
      },

      getWorkspace: () => {
        return get().workspacePath;
      },

      // ===== Filter/Sort =====
      getFilteredTasks: (filter) => {
        let result = get().tasks;

        if (filter.status && filter.status.length > 0) {
          result = result.filter((task) => filter.status!.includes(task.status));
        }

        if (filter.priority && filter.priority.length > 0) {
          result = result.filter((task) => filter.priority!.includes(task.priority));
        }

        if (filter.due === 'today') {
          const now = new Date();
          now.setHours(0, 0, 0, 0);
          const endOfDay = new Date(now);
          endOfDay.setHours(23, 59, 59, 999);
          result = result.filter(
            (task) => task.dueDate && task.dueDate >= now.getTime() && task.dueDate <= endOfDay.getTime()
          );
        } else if (filter.due === 'overdue') {
          const now = Date.now();
          result = result.filter(
            (task) => task.dueDate && task.dueDate < now && task.status !== 'done'
          );
        } else if (filter.due === 'upcoming') {
          const now = Date.now();
          const oneWeekFromNow = now + 7 * 24 * 60 * 60 * 1000;
          result = result.filter(
            (task) => task.dueDate && task.dueDate > now && task.dueDate <= oneWeekFromNow
          );
        }

        if (filter.search) {
          const search = filter.search.toLowerCase();
          result = result.filter(
            (task) =>
              task.title.toLowerCase().includes(search) ||
              (task.description && task.description.toLowerCase().includes(search)) ||
              (task.tags && task.tags.some((tag) => tag.toLowerCase().includes(search))) ||
              (task.relatedFiles && task.relatedFiles.some((file) => file.name.toLowerCase().includes(search)))
          );
        }

        return result;
      },

      getSortedTasks: (tasks, sortBy, order) => {
        const sorted = [...tasks];
        const priorityOrder: Record<TaskPriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };

        sorted.sort((a, b) => {
          let comparison = 0;
          switch (sortBy) {
            case 'priority':
              comparison = priorityOrder[a.priority] - priorityOrder[b.priority];
              break;
            case 'dueDate':
              const aDue = a.dueDate || Infinity;
              const bDue = b.dueDate || Infinity;
              comparison = aDue - bDue;
              break;
            case 'createdAt':
              comparison = a.createdAt - b.createdAt;
              break;
            case 'updatedAt':
              comparison = a.updatedAt - b.updatedAt;
              break;
            default:
              comparison = 0;
          }
          return order === 'asc' ? comparison : -comparison;
        });

        return sorted;
      },
    }),
    {
      name: 'codesync-tasks',
      storage: createJSONStorage(() => ({
        getItem: async (name) => {
          if (window.electronAPI?.getStore) {
            return window.electronAPI.getStore(name);
          }
          return localStorage.getItem(name);
        },
        setItem: async (name, value) => {
          if (window.electronAPI?.setStore) {
            return window.electronAPI.setStore(name, value);
          }
          localStorage.setItem(name, value);
        },
        removeItem: async (name) => {
          if (window.electronAPI?.setStore) {
            return window.electronAPI.setStore(name, null);
          }
          localStorage.removeItem(name);
        },
      })),
      partialize: (state) => ({
        tasks: state.tasks,
        workspacePath: state.workspacePath,
      }),
    }
  )
);