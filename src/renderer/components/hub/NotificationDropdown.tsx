// src/renderer/components/hub/NotificationDropdown.tsx

import React, { useCallback, useEffect, useRef } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import { CodeSyncNotification } from '../../types/notification';

interface NotificationDropdownProps {
  onClose: () => void;
}

const NotificationDropdown: React.FC<NotificationDropdownProps> = ({ onClose }) => {
  const { notifications, markAsRead, markAllAsRead, getUnreadCount } = useNotificationStore();
  const unreadCount = getUnreadCount();
  const dropdownRef = useRef<HTMLDivElement>(null);

  const getIcon = (type: CodeSyncNotification['type']) => {
    switch (type) {
      case 'error':
        return '🔴';
      case 'warning':
        return '⚠️';
      case 'success':
        return '✅';
      default:
        return 'ℹ️';
    }
  };

  const getTimeAgo = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  const handleNotificationClick = useCallback(
    (notification: CodeSyncNotification) => {
      if (!notification.read) {
        markAsRead(notification.id);
      }

      if (notification.action) {
        // Handle action
        if (notification.action.type === 'NAVIGATE') {
          const payload = notification.action.payload as { target: string };
          console.log('Navigate to:', payload.target);
          // Dispatch navigation event
          const event = new CustomEvent('codesync-navigate', {
            detail: { target: payload.target },
          });
          window.dispatchEvent(event);
        }
      }

      onClose();
    },
    [markAsRead, onClose]
  );

  const handleMarkAllRead = useCallback(() => {
    markAllAsRead();
  }, [markAllAsRead]);

  // Auto-close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const recentNotifications = notifications.slice(0, 10);

  return (
    <div
      ref={dropdownRef}
      className="w-[380px] max-h-[420px] overflow-hidden rounded-lg shadow-2xl"
      style={{
        backgroundColor: 'var(--vsc-sideBar-background)',
        border: '1px solid var(--vsc-side-bar-border)',
        backdropFilter: 'blur(8px)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2"
        style={{
          borderBottom: '1px solid var(--vsc-side-bar-border)',
        }}
      >
        <span className="text-xs font-semibold text-primary">🔔 Notifications</span>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="text-[10px] text-secondary/60 hover:text-primary transition-colors"
          >
            Mark all read
          </button>
        )}
      </div>

      {/* List */}
      <div className="overflow-y-auto max-h-[340px]">
        {recentNotifications.length === 0 ? (
          <div className="text-center py-8 text-secondary/40 text-xs">
            No notifications
          </div>
        ) : (
          recentNotifications.map((notification) => (
            <button
              key={notification.id}
              onClick={() => handleNotificationClick(notification)}
              className={`
                w-full text-left px-4 py-2.5 border-b border-[var(--vsc-side-bar-border)]/50
                transition-colors duration-150 hover:bg-btn-hover/20
                ${!notification.read ? 'bg-btn-hover/10' : ''}
              `}
            >
              <div className="flex items-start gap-2">
                <span className="text-sm flex-shrink-0 mt-0.5">
                  {getIcon(notification.type)}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-primary truncate">
                      {notification.title}
                    </span>
                    <span className="text-[9px] text-secondary/40 flex-shrink-0">
                      {getTimeAgo(notification.timestamp)}
                    </span>
                  </div>
                  <div className="text-[10px] text-secondary/70 truncate mt-0.5">
                    {notification.message}
                  </div>
                  {notification.action && (
                    <span className="text-[9px] text-blue-400 hover:text-blue-300 mt-1 inline-block">
                      {notification.action.label}
                    </span>
                  )}
                </div>
                {!notification.read && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0 mt-1.5" />
                )}
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer */}
      <div
        className="flex items-center justify-between px-4 py-1.5"
        style={{
          borderTop: '1px solid var(--vsc-side-bar-border)',
        }}
      >
        <span className="text-[9px] text-secondary/40">
          {notifications.length} total
        </span>
        <button
          onClick={onClose}
          className="text-[9px] text-secondary/40 hover:text-primary transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default NotificationDropdown;