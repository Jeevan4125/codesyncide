// src/renderer/types/notification.ts

export type NotificationType = "error" | "warning" | "info" | "success";

export interface CodeSyncNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  source?: string;
  action?: {
    label: string;
    type: string;
    payload?: unknown;
  };
}

export interface NotificationFilter {
  type?: NotificationType | 'all';
  search?: string;
}

export type NotificationSort = 'newest' | 'oldest';