// src/renderer/services/notificationService.ts

import { useNotificationStore } from '../store/notificationStore';
import { NotificationType, CodeSyncNotification } from '../types/notification';

class NotificationService {
  private static instance: NotificationService;
  private eventListeners: Map<string, Set<Function>> = new Map();

  private constructor() {}

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  /**
   * Send a notification
   */
  notify(
    title: string,
    message: string,
    type: NotificationType,
    source?: string,
    action?: CodeSyncNotification['action'],
    playSound = true
  ): string {
    const id = useNotificationStore.getState().addNotification(
      title,
      message,
      type,
      source,
      action,
      playSound,
    );

    // Emit event for real-time updates
    this.emit('notification', { id, title, message, type, source });

    return id;
  }

  /**
   * Notify about a build error
   */
  notifyBuildError(filePath: string, error: string) {
    return this.notify(
      'Build Failed',
      `${filePath}: ${error}`,
      'error',
      'Build System',
      {
        label: 'Open Problems',
        type: 'NAVIGATE',
        payload: { target: 'problems-panel' },
      },
      false
    );
  }

  /**
   * Notify about a build success
   */
  notifyBuildSuccess() {
    return this.notify(
      'Build Successful',
      'Build completed without errors.',
      'success',
      'Build System'
    );
  }

  /**
   * Notify about a Git conflict
   */
  notifyGitConflict(filePath: string) {
    return this.notify(
      'Git Conflict',
      `${filePath} has merge conflicts.`,
      'warning',
      'Source Control',
      {
        label: 'Open File',
        type: 'NAVIGATE',
        payload: { target: 'file', path: filePath },
      }
    );
  }

  /**
   * Notify about a file save
   */
  notifyFileSaved(fileName: string) {
    return this.notify(
      'File Saved',
      `${fileName} saved successfully.`,
      'success',
      'Editor',
      undefined,
      false
    );
  }

  /**
   * Notify about a runtime error
   */
  notifyRuntimeError(error: string) {
    return this.notify(
      'Runtime Error',
      error,
      'error',
      'Runtime',
      {
        label: 'View Error',
        type: 'NAVIGATE',
        payload: { target: 'problems-panel' },
      }
    );
  }

  /**
   * Notify about a project opened
   */
  notifyProjectOpened(projectName: string) {
    return this.notify(
      'Project Opened',
      `Opened project: ${projectName}`,
      'info',
      'Workspace',
      undefined,
      false
    );
  }

  /**
   * Notify about a task reminder (for future phases)
   */
  notifyTaskReminder(taskTitle: string) {
    return this.notify(
      'Task Reminder',
      `Task "${taskTitle}" is due soon.`,
      'warning',
      'Task Board',
      {
        label: 'View Task',
        type: 'NAVIGATE',
        payload: { target: 'tasks' },
      }
    );
  }

  /**
   * Event system for real-time notifications
   */
  on(event: string, callback: Function) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(callback);
  }

  off(event: string, callback: Function) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event)!.delete(callback);
    }
  }

  private emit(event: string, data: any) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event)!.forEach((callback) => {
        try {
          callback(data);
        } catch (e) {
          console.error('Error in notification event handler:', e);
        }
      });
    }
  }
}

export const notificationService = NotificationService.getInstance();