// src/renderer/components/hub/NotificationBell.tsx

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import { notificationService } from '../../services/notificationService';
import NotificationDropdown from './NotificationDropdown';

const NotificationBell: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [justPulsed, setJustPulsed] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const unreadCount = useNotificationStore((state) => state.getUnreadCount());

  const toggleDropdown = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        closeDropdown();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, closeDropdown]);

  // Brief bell-shake + chime whenever a new notification arrives, regardless
  // of which Hub tab is currently open (this component is always mounted).
  useEffect(() => {
    const handleNew = () => {
      setJustPulsed(true);
      window.setTimeout(() => setJustPulsed(false), 600);

      const soundEnabled = localStorage.getItem('codesync.notifications.sound') !== 'off';
      if (soundEnabled) {
        try {
          const audio = new Audio('/sounds/notify.mp3');
          audio.volume = 0.4;
          void audio.play();
        } catch {
          // Non-fatal — sound is a nice-to-have.
        }
      }
    };
    notificationService.on('notification', handleNew);
    return () => notificationService.off('notification', handleNew);
  }, []);

  // Alt+N toggles the dropdown from anywhere in the app
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        toggleDropdown();
      }
    };
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [toggleDropdown]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={toggleDropdown}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        className={`
          relative p-1.5 rounded transition-colors duration-150
          hover:bg-btn-hover/30 text-secondary hover:text-primary
          ${isOpen ? 'bg-btn-hover/30 text-primary' : ''}
          ${justPulsed ? 'animate-bounce' : ''}
        `}
        title="Notifications (Alt+N)"
      >
        <span className="text-sm">🔔</span>
        {unreadCount > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 text-[8px] font-bold
                       bg-red-500 text-white rounded-full flex items-center justify-center
                       shadow-sm animate-in zoom-in-50 duration-200"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
            onClick={closeDropdown}
          />
          <div ref={dropdownRef} className="absolute right-0 top-full mt-1 z-50">
            <NotificationDropdown onClose={closeDropdown} />
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationBell;