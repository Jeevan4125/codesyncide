// src/renderer/components/hub/HubSidebar.tsx

import React, { useCallback, useMemo } from 'react';
import { HubTab } from './CodeSyncHub';
import { useTaskStore } from '../../store/taskStore';
import { useSnapshotStore } from '../../store/snapshotStore';

interface HubSidebarProps {
  activeTab: HubTab;
  onTabChange: (tab: HubTab) => void;
}

interface NavItem {
  id: HubTab;
  label: string;
  disabled?: boolean;
  badge?: string;
}

const HubSidebar: React.FC<HubSidebarProps> = ({ activeTab, onTabChange }) => {
  const highPriorityCount = useTaskStore((state) => state.getHighPriorityCount());
  const snapshotCount = useSnapshotStore((state) => state.getSnapshotCount());

  const taskBadge = useMemo(() => {
    return highPriorityCount > 0 ? String(highPriorityCount) : undefined;
  }, [highPriorityCount]);

  const snapshotBadge = useMemo(() => {
    return snapshotCount > 0 ? String(snapshotCount) : undefined;
  }, [snapshotCount]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'activity', label: 'Activities' },
    { id: 'project-map', label: 'Project Map' },
    { id: 'time-machine', label: 'Time Machine' },
    { id: 'tasks', label: 'Tasks', badge: taskBadge },
    { id: 'snapshots', label: 'Snapshots', badge: snapshotBadge },
    { id: 'settings', label: 'Settings' },
  ];

  const handleClick = useCallback(
    (item: NavItem) => {
      if (item.disabled) {
        const event = new CustomEvent('showToast', {
          detail: {
            message: 'This feature will be available in a future phase.',
            type: 'info',
          },
        });
        window.dispatchEvent(event);
        return;
      }
      onTabChange(item.id);
    },
    [onTabChange]
  );

  return (
    <div className="flex flex-col py-1">
      {navItems.map((item) => {
        const isActive = activeTab === item.id && !item.disabled;
        return (
          <button
            key={item.id}
            onClick={() => handleClick(item)}
            disabled={item.disabled}
            className={`
              flex items-center justify-between px-3 py-2 mx-1 rounded
              transition-all duration-150 w-full text-left
              ${isActive
                ? 'bg-[var(--vsc-menu-selection-background)] text-[var(--vsc-menu-selection-foreground)]'
                : item.disabled
                  ? 'text-secondary/30 cursor-not-allowed'
                  : 'text-secondary hover:bg-btn-hover/30 hover:text-primary cursor-pointer'
              }
            `}
          >
            <span 
              className="truncate"
              style={{ 
                fontSize: '13px',
                fontWeight: isActive ? '600' : '400',
                letterSpacing: '0.2px',
                lineHeight: '1.4',
              }}
            >
              {item.label}
            </span>
            {item.badge && (
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded flex-shrink-0 font-semibold
                  ${!item.disabled ? 'bg-red-500 text-white' : 'bg-secondary/10 text-secondary/40'}
                `}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default HubSidebar;