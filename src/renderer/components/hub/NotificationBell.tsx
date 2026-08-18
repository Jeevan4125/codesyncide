// src/renderer/components/hub/NotificationBell.tsx

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import NotificationDropdown from './NotificationDropdown';

const NotificationBell: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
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

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={toggleDropdown}
        className={`
          relative p-1.5 rounded transition-colors duration-150
          hover:bg-btn-hover/30 text-secondary hover:text-primary
          ${isOpen ? 'bg-btn-hover/30 text-primary' : ''}
        `}
        title="Notifications"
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
        <div ref={dropdownRef} className="absolute right-0 top-full mt-1 z-50">
          <NotificationDropdown onClose={closeDropdown} />
        </div>
      )}
    </div>
  );
};

export default NotificationBell;