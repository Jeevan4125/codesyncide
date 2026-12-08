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
  playSound?: boolean;
  recipientKey?: string;
  collaborationChat?: {
    roomId: string;
    roomName: string;
    messageId: string;
    senderId: number | null;
    senderGuestId: string | null;
    senderAvatarUrl?: string | null;
  };
  action?: {
    label: string;
    type: string;
    payload?: unknown;
  };
}

export interface CollaborationChatNotificationInput {
  roomId: string;
  roomName: string;
  messageId: string;
  senderId: number | null;
  senderGuestId: string | null;
  senderName: string;
  senderAvatarUrl?: string | null;
  message: string;
  createdAt: string | number | Date;
  recipientKey: string;
}

export interface NotificationFilter {
  type?: NotificationType | 'all';
  search?: string;
}

export const getNotificationRecipientKey = (
  user: { id: string | number; isGuest?: boolean } | null,
  guestId: string | null,
): string | null => {
  if (user && "id" in user) {
    return `${user.isGuest ? "guest" : "user"}:${user.id}`;
  }
  return guestId ? `guest:${guestId}` : null;
};

export type NotificationSort = 'newest' | 'oldest';