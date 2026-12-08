// src/renderer/components/hub/NotificationDropdown.tsx

import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { AlertTriangle, Bell, Check, Info, X, XCircle } from 'lucide-react';
import { useNotificationStore } from '../../store/notificationStore';
import { CodeSyncNotification, NotificationType } from '../../types/notification';
import { getNotificationRecipientKey } from '../../types/notification';
import { useAuth } from '../AuthContext';

interface NotificationDropdownProps {
  onClose: () => void;
  isClosing?: boolean;
}

type FilterType = 'all' | NotificationType;

const PAGE_SIZE = 10;

const NotificationDropdown: React.FC<NotificationDropdownProps> = ({
  onClose,
  isClosing = false,
}) => {
  const { user, guestId } = useAuth();
  const recipientKey = getNotificationRecipientKey(
    user && 'id' in user ? user : null,
    guestId,
  );
  const notifications = useNotificationStore((s) => s.notifications);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const removeNotification = useNotificationStore((s) => s.removeNotification);
  const clearNotifications = useNotificationStore((s) => s.clearNotifications);
  const unreadCount = useNotificationStore((s) =>
    s.getUnreadCount(recipientKey),
  );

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
        return <XCircle size={14} className="text-white" />;
      case 'warning':
        return <AlertTriangle size={14} className="text-white" />;
      case 'success':
        return <Check size={14} strokeWidth={3} className="text-white" />;
      default:
        return <Info size={14} className="text-white" />;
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

  const accountNotifications = notifications
      .filter(
        (notification) =>
          !notification.recipientKey ||
          notification.recipientKey === recipientKey,
      );

  const filteredNotifications = useMemo(() => {
    let list = [...accountNotifications].sort(
      (a, b) => b.timestamp - a.timestamp,
    );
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
  }, [accountNotifications, filter, query]);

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
        } else if (notification.action.type === 'COLLABORATION_CHAT') {
          const payload = notification.action.payload;
          if (
            typeof payload === 'object' &&
            payload !== null &&
            'roomId' in payload &&
            typeof payload.roomId === 'string' &&
            'messageId' in payload &&
            typeof payload.messageId === 'string'
          ) {
            window.dispatchEvent(
              new CustomEvent('codesync-open-collaboration-chat', {
                detail: {
                  roomId: payload.roomId,
                  messageId: payload.messageId,
                },
              }),
            );
          }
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
    markAllAsRead(recipientKey);
  }, [markAllAsRead, recipientKey]);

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
      className={`flex max-h-[min(480px,calc(100vh-40px))] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-[10px] ${
        isClosing ? 'animate-slideDown' : 'animate-slideUp'
      }`}
      style={{
        backgroundColor: '#0d1117',
        border: '1px solid #29313a',
        boxShadow: '0 12px 36px rgba(0, 0, 0, 0.48)',
      }}
    >
      {/* Header */}
      <div
        className="flex min-h-[40px] items-center justify-between border-b border-[#252c34] px-4 py-2"
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold text-[#d9e0e8]">
          <Bell size={13} className="fill-amber-400 text-amber-400" />
          Notifications
        </span>
        <div className="flex items-center gap-3">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="text-[10px] text-[#9ba5b1] transition-colors hover:text-white"
            >
              Mark all read
            </button>
          )}
          {accountNotifications.length > 0 && (
            <button
              onClick={() => clearNotifications(recipientKey)}
              className="text-[10px] text-[#aeb7c2] transition-colors hover:text-red-300"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="px-3 pt-2 pb-1">
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search notifications..."
          className="h-[31px] w-full rounded-[5px] border border-[#d6dbe2] bg-white px-2.5 text-[11px] text-[#252a31] outline-none placeholder:text-[#8993a0] focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
        />
      </div>

      {/* Filter chips */}
      <div className="flex gap-1 px-3 pb-2">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`
              rounded px-2 py-0.5 text-[9px] font-medium transition-all duration-150
              ${filter === f.id
                ? 'bg-[#252c34] text-[#e2e8f0]'
                : 'text-[#9ba5b1] hover:bg-white/5 hover:text-white'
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
                  group relative w-full border-b border-[#454b52]
                  transition-colors duration-150 hover:bg-white/[0.04]
                  ${!notification.read ? 'bg-white/[0.015]' : ''}
                  ${activeIndex === i ? 'bg-white/[0.045]' : ''}
                `}
              >
                <button
                  ref={(el) => (itemRefs.current[i] = el)}
                  onClick={() => handleNotificationClick(notification)}
                  className="w-full py-3 pl-4 pr-8 text-left"
                >
                  <div className="flex items-start gap-2">
                    {notification.collaborationChat ? (
                      notification.collaborationChat.senderAvatarUrl ? (
                        <img
                          src={notification.collaborationChat.senderAvatarUrl}
                          alt=""
                          className="mt-0.5 h-5 w-5 flex-shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-[8px] font-semibold text-blue-300">
                          {notification.title.slice(0, 2).toUpperCase()}
                        </span>
                      )
                    ) : (
                      <span className={`mt-0.5 flex h-[14px] w-[14px] flex-shrink-0 items-center justify-center rounded-[3px] ${
                        notification.type === 'success'
                          ? 'bg-emerald-500'
                          : notification.type === 'error'
                            ? 'bg-red-500'
                            : notification.type === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-sky-500'
                      }`}>
                        {getIcon(notification.type)}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate text-[12px] font-semibold leading-4 text-[#e0e6ed]">
                          {notification.title}
                        </span>
                        <span className="flex-shrink-0 text-[9px] leading-4 text-[#aeb7c2]">
                          {getTimeAgo(notification.timestamp)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] leading-4 text-[#c0c7d0]">
                        {notification.message}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        {notification.collaborationChat && (
                          <span className="truncate text-[9px] text-blue-300">
                            {notification.collaborationChat.roomName}
                          </span>
                        )}
                        {notification.source && !notification.collaborationChat && (
                          <span className="text-[9px] text-[#aeb7c2]">
                            {notification.source}
                          </span>
                        )}
                        {notification.action && (
                          <span className="inline-block text-[9px] text-blue-300">
                            {notification.action.label}
                          </span>
                        )}
                      </div>
                    </div>
                    {!notification.read && (
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-sky-400" />
                    )}
                  </div>
                </button>

                <button
                  onClick={(e) => handleDismiss(e, notification.id)}
                  title="Dismiss"
                  aria-label="Dismiss notification"
                  className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded
                             text-[#aeb7c2] hover:bg-white/10 hover:text-white
                             opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                >
                  <X size={14} />
                </button>
              </div>
            ))}

            {hasMore && (
              <button
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="w-full py-2 text-center text-[10px] text-[#aeb7c2] transition-colors hover:text-white"
              >
                Load more ({filteredNotifications.length - visibleNotifications.length} remaining)
              </button>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div
        className="flex min-h-[27px] items-center justify-between border-t border-[#252c34] px-4 py-1.5"
      >
        <span className="text-[9px] text-[#aeb7c2]">
          {accountNotifications.length} total
        </span>
        <button
          onClick={onClose}
          className="text-[9px] text-[#aeb7c2] transition-colors hover:text-white"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default NotificationDropdown;