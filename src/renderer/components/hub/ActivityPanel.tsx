// src/renderer/components/hub/ActivityPanel.tsx

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import { notificationService } from '../../services/notificationService';
import { CodeSyncNotification, NotificationType } from '../../types/notification';

type FilterType = 'all' | NotificationType;

const PAGE_SIZE = 30;
const SOUND_KEY = 'codesync.notifications.sound';

const ActivityPanel: React.FC = () => {
  const notifications = useNotificationStore((s) => s.notifications);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const clearNotifications = useNotificationStore((s) => s.clearNotifications);

  const [filter, setFilter] = useState<FilterType>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem(SOUND_KEY) !== 'off'
  );
  const searchRef = useRef<HTMLInputElement>(null);

  // Live updates: the zustand store already updates `notifications` reactively
  // whenever notificationService.notify(...) is called anywhere in the app
  // (build errors, git conflicts, file saves, etc). We just play a chime
  // on new arrivals by listening to the service's own event emitter.
  useEffect(() => {
    const handleNew = () => {
      if (!soundEnabled) return;
      try {
        const audio = new Audio('/sounds/notify.mp3');
        audio.volume = 0.4;
        void audio.play();
      } catch {
        // Non-fatal — sound is a nice-to-have.
      }
    };
    notificationService.on('notification', handleNew);
    return () => notificationService.off('notification', handleNew);
  }, [soundEnabled]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
      return next;
    });
  }, []);

  const filteredNotifications = useMemo(() => {
    let list = notifications;
    if (filter !== 'all') {
      list = list.filter((n) => n.type === filter);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.message.toLowerCase().includes(q) ||
          (n.source ? n.source.toLowerCase().includes(q) : false)
      );
    }
    return list;
  }, [notifications, filter, query]);

  const pagedNotifications = useMemo(
    () => filteredNotifications.slice(0, visibleCount),
    [filteredNotifications, visibleCount]
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, query]);

  const groupedNotifications = useMemo(() => {
    const groups: { [key: string]: CodeSyncNotification[] } = {};
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    pagedNotifications.forEach((n) => {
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
  }, [pagedNotifications]);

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

  const unreadCount = notifications.filter((n) => !n.read).length;
  const hasUnread = unreadCount > 0;
  const hasMore = filteredNotifications.length > pagedNotifications.length;

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">🔔 Activity</span>
          {hasUnread && (
            <span className="text-[9px] font-semibold bg-blue-500/20 text-blue-400 rounded-full px-1.5 py-0.5 min-w-[16px] text-center">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Mute notification sound' : 'Unmute notification sound'}
            className="text-[10px] text-secondary/60 hover:text-primary transition-colors"
          >
            {soundEnabled ? '🔊' : '🔇'}
          </button>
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

      {/* Search */}
      <div className="mb-3">
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search activity..."
          className="w-full px-2.5 py-1.5 rounded text-xs bg-btn-hover/10 border border-transparent focus:border-blue-400/40 outline-none placeholder:text-secondary/40"
        />
      </div>

      {/* Filters */}
      <div className="flex gap-1 mb-4 flex-wrap">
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
          {query.trim() ? 'No matching activity' : 'No activity to show'}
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
                        <div className="flex items-center gap-2 mt-1">
                          {notification.source && (
                            <span className="text-[9px] text-secondary/40">
                              {notification.source}
                            </span>
                          )}
                          {notification.action && (
                            <span className="text-[9px] text-blue-400 hover:text-blue-300 inline-block">
                              {notification.action.label}
                            </span>
                          )}
                        </div>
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

          {hasMore && (
            <button
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="w-full text-center py-2 text-[10px] text-secondary/50 hover:text-primary transition-colors"
            >
              Load more ({filteredNotifications.length - pagedNotifications.length} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ActivityPanel;