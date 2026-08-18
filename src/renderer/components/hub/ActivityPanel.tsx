// src/renderer/components/hub/ActivityPanel.tsx

import React, { useState, useCallback, useMemo } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import { CodeSyncNotification, NotificationType } from '../../types/notification';

type FilterType = 'all' | NotificationType;

const ActivityPanel: React.FC = () => {
  const { notifications, markAsRead, markAllAsRead, clearNotifications } = useNotificationStore();
  const [filter, setFilter] = useState<FilterType>('all');

  const filteredNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => n.type === filter);
  }, [notifications, filter]);

  const groupedNotifications = useMemo(() => {
    const groups: { [key: string]: CodeSyncNotification[] } = {};
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    filteredNotifications.forEach((n) => {
      const date = new Date(n.timestamp);
      let key = '';
      if (date >= today) {
        key = 'Today';
      } else if (date >= yesterday) {
        key = 'Yesterday';
      } else {
        key = date.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      }
      if (!groups[key]) groups[key] = [];
      groups[key].push(n);
    });

    return groups;
  }, [filteredNotifications]);

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case 'error':
        return '🔴';
      case 'warning':
        return '⚠️';
      case 'success':
        return '✓';
      default:
        return 'ℹ️';
    }
  };

  const getTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleNotificationClick = useCallback(
    (notification: CodeSyncNotification) => {
      if (!notification.read) {
        markAsRead(notification.id);
      }

      if (notification.action) {
        if (notification.action.type === 'NAVIGATE') {
          const payload = notification.action.payload as { target: string };
          const event = new CustomEvent('codesync-navigate', {
            detail: { target: payload.target },
          });
          window.dispatchEvent(event);
        }
      }
    },
    [markAsRead]
  );

  const filters: { id: FilterType; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'error', label: 'Errors' },
    { id: 'warning', label: 'Warnings' },
    { id: 'info', label: 'Info' },
    { id: 'success', label: 'Success' },
  ];

  const hasUnread = notifications.some((n) => !n.read);

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">🔔 Activity</span>
        </div>
        <div className="flex items-center gap-2">
          {hasUnread && (
            <button
              onClick={markAllAsRead}
              className="text-[10px] text-secondary/60 hover:text-primary transition-colors"
            >
              Mark all as read
            </button>
          )}
          {notifications.length > 0 && (
            <button
              onClick={clearNotifications}
              className="text-[10px] text-secondary/40 hover:text-red-400 transition-colors"
            >
              Clear history
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-1 mb-4">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`
              px-2.5 py-1 rounded text-[10px] font-medium transition-all duration-150
              ${filter === f.id
                ? 'bg-[var(--vsc-menu-selection-background)] text-[var(--vsc-menu-selection-foreground)]'
                : 'text-secondary/60 hover:text-primary hover:bg-btn-hover/30'
              }
            `}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Activity List */}
      {Object.keys(groupedNotifications).length === 0 ? (
        <div className="text-center py-8 text-secondary/40 text-xs">
          No activity to show
        </div>
      ) : (
        <div className="space-y-3">
          {Object.entries(groupedNotifications).map(([group, items]) => (
            <div key={group}>
              <div className="text-[10px] font-semibold text-secondary/40 uppercase tracking-wider mb-1">
                {group}
              </div>
              <div className="space-y-0.5">
                {items.map((notification) => (
                  <button
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={`
                      w-full text-left px-3 py-2 rounded transition-colors duration-150
                      hover:bg-btn-hover/20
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
                            {getTime(notification.timestamp)}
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
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0 mt-1" />
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActivityPanel;