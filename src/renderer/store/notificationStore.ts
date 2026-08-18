// src/renderer/store/notificationStore.ts

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CodeSyncNotification, NotificationType } from '../types/notification';

const MAX_NOTIFICATIONS = 100;

interface NotificationState {
  notifications: CodeSyncNotification[];
  isLoading: boolean;
  error: string | null;
}

interface NotificationActions {
  addNotification: (
    title: string,
    message: string,
    type: NotificationType,
    source?: string,
    action?: CodeSyncNotification['action']
  ) => string;
  removeNotification: (id: string) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearNotifications: () => void;
  getUnreadCount: () => number;
  getNotifications: (filter?: { type?: NotificationType | 'all'; search?: string }) => CodeSyncNotification[];
  getRecentNotifications: (limit?: number) => CodeSyncNotification[];
}

type NotificationStore = NotificationState & NotificationActions;

// Helper to generate unique IDs
const generateId = () => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set, get) => ({
      notifications: [],
      isLoading: false,
      error: null,

      addNotification: (title, message, type, source, action) => {
        const notification: CodeSyncNotification = {
          id: generateId(),
          title,
          message,
          type,
          timestamp: Date.now(),
          read: false,
          source,
          action,
        };

        set((state) => {
          // Check for duplicate notifications (same title, message, type within 5 seconds)
          const now = Date.now();
          const existing = state.notifications.find(
            (n) =>
              n.title === title &&
              n.message === message &&
              n.type === type &&
              now - n.timestamp < 5000
          );

          if (existing) {
            // Update timestamp but don't duplicate
            const updated = state.notifications.map((n) =>
              n.id === existing.id ? { ...n, timestamp: now } : n
            );
            return { notifications: updated };
          }

          // Add new notification at the beginning
          const updated = [notification, ...state.notifications];
          // Limit to MAX_NOTIFICATIONS
          return { notifications: updated.slice(0, MAX_NOTIFICATIONS) };
        });

        return notification.id;
      },

      removeNotification: (id) => {
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
        }));
      },

      markAsRead: (id) => {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        }));
      },

      markAllAsRead: () => {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        }));
      },

      clearNotifications: () => {
        set({ notifications: [] });
      },

      getUnreadCount: () => {
        return get().notifications.filter((n) => !n.read).length;
      },

      getNotifications: (filter) => {
        let result = get().notifications;

        if (filter) {
          if (filter.type && filter.type !== 'all') {
            result = result.filter((n) => n.type === filter.type);
          }
          if (filter.search) {
            const search = filter.search.toLowerCase();
            result = result.filter(
              (n) =>
                n.title.toLowerCase().includes(search) ||
                n.message.toLowerCase().includes(search)
            );
          }
        }

        return result;
      },

      getRecentNotifications: (limit = 10) => {
        return get().notifications.slice(0, limit);
      },
    }),
    {
      name: 'codesync-notifications',
      storage: createJSONStorage(() => ({
        getItem: async (name) => {
          // Use electronAPI if available
          if (window.electronAPI?.getStore) {
            return window.electronAPI.getStore(name);
          }
          // Fallback to localStorage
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
        notifications: state.notifications,
      }),
    }
  )
);

// Export convenience hooks
export const useUnreadCount = () => useNotificationStore((state) => state.getUnreadCount());
export const useNotifications = (filter?: { type?: NotificationType | 'all'; search?: string }) =>
  useNotificationStore((state) => state.getNotifications(filter));
export const useRecentNotifications = (limit?: number) =>
  useNotificationStore((state) => state.getRecentNotifications(limit));