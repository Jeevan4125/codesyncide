// src/renderer/components/hub/NotificationDropdown.tsx

import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import { CodeSyncNotification, NotificationType } from '../../types/notification';

interface NotificationDropdownProps {
  onClose: () => void;
}

type FilterType = 'all' | NotificationType;

const PAGE_SIZE = 10;

const NotificationDropdown: React.FC<NotificationDropdownProps> = ({ onClose }) => {
  const notifications = useNotificationStore((s) => s.notifications);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const removeNotification = useNotificationStore((s) => s.removeNotification);
  const getUnreadCount = useNotificationStore((s) => s.getUnreadCount);
  const unreadCount = getUnreadCount();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [activeIndex, setActiveIndex] = useState(-1);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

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

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setActiveIndex(-1);
  }, [query, filter]);

  const visibleNotifications = filteredNotifications.slice(0, visibleCount);
  const hasMore = filteredNotifications.length > visibleNotifications.length;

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

      onClose();
    },
    [markAsRead, onClose]
  );

  const handleDismiss = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      removeNotification(id);
    },
    [removeNotification]
  );

  const handleMarkAllRead = useCallback(() => {
    markAllAsRead();
  }, [markAllAsRead]);

  // Keyboard nav: Escape closes, ArrowUp/Down move, Enter activates
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => Math.min(prev + 1, visibleNotifications.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(prev - 1, 0));
        return;
      }
      if (e.key === 'Enter' && activeIndex >= 0 && visibleNotifications[activeIndex]) {
        e.preventDefault();
        handleNotificationClick(visibleNotifications[activeIndex]);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, activeIndex, visibleNotifications, handleNotificationClick]);

  useEffect(() => {
    if (activeIndex >= 0) {
      itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const filters: { id: FilterType; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'error', label: 'Errors' },
    { id: 'warning', label: 'Warnings' },
    { id: 'info', label: 'Info' },
    { id: 'success', label: 'Success' },
  ];

  return (
    <div
      ref={dropdownRef}
      className="w-[380px] max-h-[480px] overflow-hidden rounded-lg shadow-2xl flex flex-col"
      style={{
        backgroundColor: 'var(--vsc-sideBar-background)',
        border: '1px solid var(--vsc-side-bar-border)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2"
        style={{ borderBottom: '1px solid var(--vsc-side-bar-border)' }}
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

      {/* Search */}
      <div className="px-3 pt-2 pb-1">
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search notifications..."
          className="w-full px-2.5 py-1.5 rounded text-[11px] text-primary bg-btn-hover/10 border border-transparent focus:border-blue-400/40 outline-none placeholder:text-secondary/60"
        />
      </div>

      {/* Filter chips */}
      <div className="flex gap-1 px-3 pb-2 flex-wrap">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`
              px-2 py-0.5 rounded text-[9px] font-medium transition-all duration-150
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

      {/* List */}
      <div className="overflow-y-auto flex-1">
        {visibleNotifications.length === 0 ? (
          <div className="text-center py-8 text-secondary/40 text-xs">
            {query.trim() ? 'No matching notifications' : 'No notifications'}
          </div>
        ) : (
          <>
            {visibleNotifications.map((notification, i) => (
              <div
                key={notification.id}
                onMouseEnter={() => setActiveIndex(i)}
                className={`
                  group relative w-full border-b border-[var(--vsc-side-bar-border)]/50
                  transition-colors duration-150 hover:bg-btn-hover/20
                  ${!notification.read ? 'bg-btn-hover/10' : ''}
                  ${activeIndex === i ? 'bg-btn-hover/25' : ''}
                `}
              >
                <button
                  ref={(el) => (itemRefs.current[i] = el)}
                  onClick={() => handleNotificationClick(notification)}
                  className="w-full text-left pl-4 pr-8 py-2.5"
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
                        <span className="text-[9px] text-secondary/60 flex-shrink-0">
                          {getTimeAgo(notification.timestamp)}
                        </span>
                      </div>
                      <div className="text-[10px] text-secondary/80 truncate mt-0.5">
                        {notification.message}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        {notification.source && (
                          <span className="text-[9px] text-secondary/60">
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
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0 mt-1.5" />
                    )}
                  </div>
                </button>

                <button
                  onClick={(e) => handleDismiss(e, notification.id)}
                  title="Dismiss"
                  aria-label="Dismiss notification"
                  className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded
                             text-secondary/70 hover:text-red-400 hover:bg-btn-hover/40
                             opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                >
                  ✕
                </button>
              </div>
            ))}

            {hasMore && (
              <button
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="w-full text-center py-2 text-[10px] text-secondary/50 hover:text-primary transition-colors"
              >
                Load more ({filteredNotifications.length - visibleNotifications.length} remaining)
              </button>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div
        className="flex items-center justify-between px-4 py-1.5"
        style={{ borderTop: '1px solid var(--vsc-side-bar-border)' }}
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