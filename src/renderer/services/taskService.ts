// src/renderer/services/taskService.ts

import { useTaskStore } from '../store/taskStore';
import { CodeSyncTask, TaskStatus, TaskPriority, TaskFileReference } from '../types/task';
import { notificationService } from './notificationService';

class TaskService {
  private static instance: TaskService;
  private overdueNotified: Set<string> = new Set();
  private checkInterval: NodeJS.Timeout | null = null;

  private constructor() {
    this.startOverdueCheck();
  }

  static getInstance(): TaskService {
    if (!TaskService.instance) {
      TaskService.instance = new TaskService();
    }
    return TaskService.instance;
  }

  // ===== CRUD =====
  createTask(
    title: string,
    options?: {
      description?: string;
      priority?: TaskPriority;
      status?: TaskStatus;
      dueDate?: number;
      relatedFiles?: TaskFileReference[];
      tags?: string[];
    }
  ): CodeSyncTask {
    const task = useTaskStore.getState().addTask({
      title,
      description: options?.description,
      priority: options?.priority || 'medium',
      status: options?.status || 'todo',
      dueDate: options?.dueDate,
      relatedFiles: options?.relatedFiles || [],
      tags: options?.tags || [],
    });

    // Notification
    const statusLabel = this.getStatusLabel(task.status);
    const priorityLabel = this.getPriorityLabel(task.priority);

    // Notify for task creation
    notificationService.notify(
      '📋 Task Created',
      `"${task.title}" was added (${priorityLabel})`,
      'info',
      'Task Board',
      {
        label: 'View Task',
        type: 'NAVIGATE',
        payload: { target: 'tasks', taskId: task.id },
      }
    );

    // Special notification for high priority tasks
    if (task.priority === 'high' || task.priority === 'critical') {
      notificationService.notify(
        `🚨 ${task.priority === 'critical' ? 'Critical' : 'High Priority'} Task`,
        `"${task.title}" requires attention`,
        task.priority === 'critical' ? 'error' : 'warning',
        'Task Board',
        {
          label: 'View Task',
          type: 'NAVIGATE',
          payload: { target: 'tasks', taskId: task.id },
        }
      );
    }

    return task;
  }

  updateTask(id: string, updates: Partial<Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>>) {
    const task = useTaskStore.getState().getTask(id);
    if (!task) return;

    const oldStatus = task.status;
    useTaskStore.getState().updateTask(id, updates);

    const updatedTask = useTaskStore.getState().getTask(id);
    if (!updatedTask) return;

    // Notify for status changes
    if (updates.status && updates.status !== oldStatus) {
      if (updates.status === 'done') {
        notificationService.notify(
          '✓ Task Completed',
          `"${updatedTask.title}" was completed.`,
          'success',
          'Task Board'
        );
      } else {
        notificationService.notify(
          '📋 Task Updated',
          `"${updatedTask.title}" moved to ${this.getStatusLabel(updates.status)}`,
          'info',
          'Task Board'
        );
      }
    }

    // Notify for priority changes
    if (updates.priority && updates.priority !== task.priority) {
      if (updates.priority === 'high' || updates.priority === 'critical') {
        notificationService.notify(
          `🚨 ${updates.priority === 'critical' ? 'Critical' : 'High Priority'} Task`,
          `"${updatedTask.title}" priority changed to ${this.getPriorityLabel(updates.priority)}`,
          updates.priority === 'critical' ? 'error' : 'warning',
          'Task Board'
        );
      }
    }
  }

  deleteTask(id: string) {
    const task = useTaskStore.getState().getTask(id);
    if (!task) return;

    useTaskStore.getState().deleteTask(id);

    notificationService.notify(
      '🗑 Task Deleted',
      `"${task.title}" was removed.`,
      'info',
      'Task Board'
    );
  }

  // ===== Overdue Check =====
  private startOverdueCheck() {
    this.checkInterval = setInterval(() => {
      this.checkOverdueTasks();
    }, 60 * 1000); // Check every minute
  }

  private checkOverdueTasks() {
    const overdueTasks = useTaskStore.getState().getOverdueTasks();
    const now = Date.now();

    for (const task of overdueTasks) {
      const key = `${task.id}-${new Date(now).toDateString()}`;
      if (!this.overdueNotified.has(key)) {
        this.overdueNotified.add(key);

        // Calculate days overdue
        const daysOverdue = Math.floor((now - (task.dueDate || now)) / (24 * 60 * 60 * 1000));

        notificationService.notify(
          '🔴 Task Overdue',
          `"${task.title}" is overdue by ${daysOverdue} day${daysOverdue > 1 ? 's' : ''}.`,
          'error',
          'Task Board',
          {
            label: 'View Task',
            type: 'NAVIGATE',
            payload: { target: 'tasks', taskId: task.id },
          }
        );
      }
    }

    // Clean up old notifications (keep last 30 days)
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    for (const key of this.overdueNotified) {
      const [taskId, dateStr] = key.split('-');
      const date = new Date(dateStr);
      if (date.getTime() < thirtyDaysAgo) {
        this.overdueNotified.delete(key);
      }
    }
  }

  // ===== Helpers =====
  private getStatusLabel(status: TaskStatus): string {
    switch (status) {
      case 'todo': return 'TODO';
      case 'in-progress': return 'IN PROGRESS';
      case 'done': return 'DONE';
      default: return status;
    }
  }

  private getPriorityLabel(priority: TaskPriority): string {
    switch (priority) {
      case 'low': return 'Low';
      case 'medium': return 'Medium';
      case 'high': return 'High';
      case 'critical': return 'Critical';
      default: return priority;
    }
  }

  // ===== Cleanup =====
  dispose() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
}

export const taskService = TaskService.getInstance();