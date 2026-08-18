// src/renderer/types/task.ts

export type TaskStatus = 'todo' | 'in-progress' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface TaskFileReference {
  path: string;
  name: string;
  startLine?: number;
  endLine?: number;
}

export interface CodeSyncTask {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: number;
  updatedAt: number;
  dueDate?: number;
  relatedFiles?: TaskFileReference[];
  tags?: string[];
  completedAt?: number;
}

export interface TaskFilter {
  status?: TaskStatus[];
  priority?: TaskPriority[];
  due?: 'today' | 'overdue' | 'upcoming';
  search?: string;
}

export type TaskSortField = 'priority' | 'dueDate' | 'createdAt' | 'updatedAt';
export type TaskSortOrder = 'asc' | 'desc';