// src/renderer/components/hub/NeedsAttention.tsx

import React, { useCallback, useMemo } from 'react';
import { CodeSyncNotification } from '../../types/notification';
import { useNotificationStore } from '../../store/notificationStore';
import { useTaskStore } from '../../store/taskStore';

interface NeedsAttentionProps {
  notifications: CodeSyncNotification[];
}

// Map notification type to attention item type
type AttentionType = 'error' | 'warning' | 'info';

interface AttentionItem {
  id: string;
  type: AttentionType;
  title: string;
  message: string;
  timestamp: number;
  action?: { label: string; type: string; payload?: { target: string; taskId?: string } };
}

const NeedsAttention: React.FC<NeedsAttentionProps> = ({ notifications }) => {
  const { markAsRead } = useNotificationStore();
  const { getOverdueTasks, getHighPriorityTasks } = useTaskStore();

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

  // Get tasks that need attention
  const overdueTasks = getOverdueTasks();
  const highPriorityTasks = getHighPriorityTasks();

  // Convert notification type to attention type
  const mapNotificationType = (type: string): AttentionType => {
    if (type === 'error') return 'error';
    if (type === 'warning') return 'warning';
    return 'info'; // success and info both map to 'info'
  };

  // Combine notifications and tasks that need attention
  const attentionItems = useMemo((): AttentionItem[] => {
    const items: AttentionItem[] = [];

    // Add notifications
    notifications.forEach(n => {
      const action = n.action ? {
        label: n.action.label,
        type: n.action.type,
        payload: n.action.payload as { target: string; taskId?: string } | undefined,
      } : undefined;
      
      items.push({
        id: n.id,
        type: mapNotificationType(n.type),
        title: n.title,
        message: n.message,
        timestamp: n.timestamp,
        action,
      });
    });

    // Add overdue tasks
    overdueTasks.forEach(task => {
      const daysOverdue = Math.floor((Date.now() - (task.dueDate || Date.now())) / (24 * 60 * 60 * 1000));
      items.push({
        id: `task-${task.id}`,
        type: 'error',
        title: `📋 Task Overdue: ${task.title}`,
        message: `Overdue by ${daysOverdue} day${daysOverdue > 1 ? 's' : ''}`,
        timestamp: task.updatedAt,
        action: {
          label: 'View Task',
          type: 'NAVIGATE',
          payload: { target: 'tasks', taskId: task.id },
        },
      });
    });

    // Add high priority tasks (not already shown as overdue)
    highPriorityTasks.forEach(task => {
      if (overdueTasks.some(t => t.id === task.id)) return;
      const priorityLabel = task.priority === 'critical' ? 'Critical' : 'High';
      items.push({
        id: `task-${task.id}-priority`,
        type: 'warning',
        title: `🚨 ${priorityLabel} Priority: ${task.title}`,
        message: task.description || 'Requires immediate attention',
        timestamp: task.updatedAt,
        action: {
          label: 'View Task',
          type: 'NAVIGATE',
          payload: { target: 'tasks', taskId: task.id },
        },
      });
    });

    // Sort by timestamp descending
    items.sort((a, b) => b.timestamp - a.timestamp);

    // Limit to top 5
    return items.slice(0, 5);
  }, [notifications, overdueTasks, highPriorityTasks]);

  const getIcon = (type: AttentionType): string => {
    switch (type) {
      case 'error': return '🔴';
      case 'warning': return '⚠️';
      default: return 'ℹ️';
    }
  };

  const getTimeAgo = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    return `${hours}h ago`;
  };

  const handleViewTasks = useCallback(() => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: { tab: 'tasks' }
    });
    window.dispatchEvent(event);
  }, []);

  const handleItemClick = useCallback((item: AttentionItem) => {
    if (item.action) {
      const event = new CustomEvent('codesync-navigate', {
        detail: { target: item.action.payload?.target || 'tasks' },
      });
      window.dispatchEvent(event);
    }
  }, []);

  if (attentionItems.length === 0) {
    return (
      <div
        className="rounded-lg p-3"
        style={{
          backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
          border: '1px solid var(--vsc-side-bar-border)',
        }}
      >
        <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-1">
          🔴 Needs Attention
        </div>
        <div className="text-xs text-green-500">✓ Everything looks good</div>
        <div className="text-xs text-secondary/40">No critical issues right now.</div>
      </div>
    );
  }

  return (
    <div
      className="rounded-lg p-3"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          🔴 Needs Attention
        </span>
        <button
          onClick={handleViewTasks}
          className="text-[9px] text-blue-400 hover:text-blue-300 transition-colors"
        >
          View Tasks →
        </button>
      </div>
      <div className="space-y-1.5">
        {attentionItems.map((item) => (
          <button
            key={item.id}
            onClick={() => handleItemClick(item)}
            className="w-full text-left p-2 rounded transition-colors duration-150 hover:bg-btn-hover/20"
            style={{
              backgroundColor: item.type === 'error'
                ? 'rgba(255, 0, 0, 0.05)'
                : 'rgba(255, 200, 0, 0.05)',
            }}
          >
            <div className="flex items-start gap-2">
              <span className="text-sm flex-shrink-0 mt-0.5">
                {getIcon(item.type)}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-primary truncate">
                    {item.title}
                  </span>
                  <span className="text-[9px] text-secondary/40 flex-shrink-0">
                    {getTimeAgo(item.timestamp)}
                  </span>
                </div>
                <div className="text-[10px] text-secondary/70 truncate mt-0.5">
                  {item.message}
                </div>
                {item.action && (
                  <span className="text-[9px] text-blue-400 hover:text-blue-300 mt-1 inline-block">
                    {item.action.label}
                  </span>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default NeedsAttention;