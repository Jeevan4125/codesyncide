// src/renderer/store/notificationStore.ts

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  CodeSyncNotification,
  CollaborationChatNotificationInput,
  NotificationType,
} from '../types/notification';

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
    action?: CodeSyncNotification['action'],
    playSound?: boolean
  ) => string;
  addCollaborationChatNotification: (
    input: CollaborationChatNotificationInput
  ) => string | null;
  removeNotification: (id: string) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: (recipientKey?: string | null) => void;
  clearNotifications: (recipientKey?: string | null) => void;
  getUnreadCount: (recipientKey?: string | null) => number;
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

      addNotification: (title, message, type, source, action, playSound) => {
        const notification: CodeSyncNotification = {
          id: generateId(),
          title,
          message,
          type,
          timestamp: Date.now(),
          read: false,
          source,
          playSound,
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

      addCollaborationChatNotification: (input) => {
        const existing = get().notifications.find(
          (notification) =>
            notification.collaborationChat?.messageId === input.messageId &&
            notification.recipientKey === input.recipientKey,
        );
        if (existing) return null;

        const createdAt = new Date(input.createdAt).getTime();
        const notification: CodeSyncNotification = {
          id: generateId(),
          title: input.senderName,
          message: input.message,
          type: 'info',
          timestamp: Number.isFinite(createdAt) ? createdAt : Date.now(),
          read: false,
          source: input.roomName,
          recipientKey: input.recipientKey,
          collaborationChat: {
            roomId: input.roomId,
            roomName: input.roomName,
            messageId: input.messageId,
            senderId: input.senderId,
            senderGuestId: input.senderGuestId,
            senderAvatarUrl: input.senderAvatarUrl ?? null,
          },
          action: {
            label: 'Open chat',
            type: 'COLLABORATION_CHAT',
            payload: { roomId: input.roomId, messageId: input.messageId },
          },
        };
        set((state) => ({
          notifications: [notification, ...state.notifications].slice(
            0,
            MAX_NOTIFICATIONS,
          ),
        }));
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

      markAllAsRead: (recipientKey) => {
        set((state) => ({
          notifications: state.notifications.map((notification) =>
            !notification.recipientKey ||
            recipientKey === undefined ||
            notification.recipientKey === recipientKey
              ? { ...notification, read: true }
              : notification,
          ),
        }));
      },

      clearNotifications: (recipientKey) => {
        set((state) => ({
          notifications:
            recipientKey === undefined
              ? []
              : state.notifications.filter(
                  (notification) =>
                    notification.recipientKey &&
                    notification.recipientKey !== recipientKey,
                ),
        }));
      },

      getUnreadCount: (recipientKey) => {
        return get().notifications.filter(
          (notification) =>
            !notification.read &&
            (!notification.recipientKey ||
              recipientKey === undefined ||
              notification.recipientKey === recipientKey),
        ).length;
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
export const useUnreadCount = (recipientKey?: string | null) =>
  useNotificationStore((state) => state.getUnreadCount(recipientKey));
export const useNotifications = (filter?: { type?: NotificationType | 'all'; search?: string }) =>
  useNotificationStore((state) => state.getNotifications(filter));
export const useRecentNotifications = (limit?: number) =>
  useNotificationStore((state) => state.getRecentNotifications(limit));