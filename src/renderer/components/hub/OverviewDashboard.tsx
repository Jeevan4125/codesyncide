// src/renderer/components/hub/OverviewDashboard.tsx

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useTaskStore } from '../../store/taskStore';
import { useSnapshotStore } from '../../store/snapshotStore';
import ProjectStatus from './ProjectStatus';
import NeedsAttention from './NeedsAttention';
import QuickActions from './QuickActions';

type HubTab = 'tasks' | 'snapshots' | 'time-machine';

const OverviewDashboard: React.FC = () => {
  const { workspacePath } = useWorkspaceStore();
  const { notifications } = useNotificationStore();
  const { getTasks, getPendingTasksCount, getOverdueCount, getHighPriorityCount } = useTaskStore();
  const { getSnapshotCount, getLatestSnapshot } = useSnapshotStore();
  const [greeting, setGreeting] = useState('Good Evening');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good Morning');
    else if (hour < 17) setGreeting('Good Afternoon');
    else if (hour < 21) setGreeting('Good Evening');
    else setGreeting('Good Night');
  }, []);

  const projectName = useMemo(
    () => (workspacePath ? workspacePath.split(/[/\\]/).pop() || 'CodeSync Project' : 'CodeSync Project'),
    [workspacePath]
  );

  // Single helper for the tab-navigate CustomEvent, instead of re-declaring
  // window.dispatchEvent(...) three times with slightly different payloads.
  const navigateToTab = useCallback((tab: HubTab, action?: string) => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: action ? { tab, action } : { tab },
    });
    window.dispatchEvent(event);
  }, []);

  const handleViewTasks = useCallback(() => navigateToTab('tasks'), [navigateToTab]);
  const handleViewSnapshots = useCallback(() => navigateToTab('snapshots'), [navigateToTab]);
  const handleViewTimeMachine = useCallback(() => navigateToTab('time-machine'), [navigateToTab]);
  const handleCreateSnapshot = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      navigateToTab('snapshots', 'create');
    },
    [navigateToTab]
  );

  // Lets a div behave like a real interactive element for keyboard/screen-reader users.
  const handleCardKeyDown = useCallback(
    (onActivate: () => void) => (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      }
    },
    []
  );

  const criticalNotifications = useMemo(
    () => notifications.filter((n) => (n.type === 'error' || n.type === 'warning') && !n.read),
    [notifications]
  );

  // Task statistics — computed once per tasks change, not once per render.
  const taskStats = useMemo(() => {
    const tasks = getTasks();
    return {
      total: tasks.length,
      todo: tasks.filter((t) => t.status === 'todo').length,
      inProgress: tasks.filter((t) => t.status === 'in-progress').length,
      done: tasks.filter((t) => t.status === 'done').length,
      pending: getPendingTasksCount(),
      overdue: getOverdueCount(),
      highPriority: getHighPriorityCount(),
    };
  }, [getTasks, getPendingTasksCount, getOverdueCount, getHighPriorityCount]);

  // Snapshot statistics
  const snapshotCount = getSnapshotCount();
  const latestSnapshot = getLatestSnapshot();

  return (
    <div className="p-4 space-y-4">
      {/* Header */}
      <div>
        <div className="text-sm font-medium text-primary">{greeting} 👋</div>
        <div className="text-xs text-secondary/60">Welcome to Developer Hub</div>
        <div className="text-xs font-medium text-primary/80 mt-0.5">{projectName}</div>
      </div>

      {/* Project Status */}
      <ProjectStatus />

      {/* Task Statistics */}
      {taskStats.total > 0 && (
        <div
          role="button"
          tabIndex={0}
          aria-label={`View tasks: ${taskStats.total} total, ${taskStats.overdue} overdue`}
          className="rounded-lg p-3 cursor-pointer hover:bg-btn-hover/10 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400"
          style={{
            backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
            border: '1px solid var(--vsc-side-bar-border)',
          }}
          onClick={handleViewTasks}
          onKeyDown={handleCardKeyDown(handleViewTasks)}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
              📋 Tasks
            </span>
            <div className="flex items-center gap-2">
              {taskStats.highPriority > 0 && (
                <span className="text-[9px] text-orange-400">
                  🔥 {taskStats.highPriority} high priority
                </span>
              )}
              {taskStats.overdue > 0 && (
                <span className="text-[9px] text-red-500">⚠ {taskStats.overdue} overdue</span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 text-xs">
            <div>
              <div className="text-primary font-medium">{taskStats.total}</div>
              <div className="text-secondary/40 text-[9px]">Total</div>
            </div>
            <div>
              <div className="text-yellow-500 font-medium">{taskStats.todo}</div>
              <div className="text-secondary/40 text-[9px]">Todo</div>
            </div>
            <div>
              <div className="text-blue-400 font-medium">{taskStats.inProgress}</div>
              <div className="text-secondary/40 text-[9px]">In Progress</div>
            </div>
            <div>
              <div className="text-green-500 font-medium">{taskStats.done}</div>
              <div className="text-secondary/40 text-[9px]">Done</div>
            </div>
          </div>
          {taskStats.pending > 0 && (
            <div className="text-[9px] text-secondary/40 mt-1">
              {taskStats.pending} pending action
            </div>
          )}
        </div>
      )}

      {/* Snapshot Statistics */}
      {snapshotCount > 0 && (
        <div
          role="button"
          tabIndex={0}
          aria-label={`View snapshots: ${snapshotCount} total`}
          className="rounded-lg p-3 cursor-pointer hover:bg-btn-hover/10 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400"
          style={{
            backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
            border: '1px solid var(--vsc-side-bar-border)',
          }}
          onClick={handleViewSnapshots}
          onKeyDown={handleCardKeyDown(handleViewSnapshots)}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
              📸 Snapshots
            </span>
            <button
              type="button"
              onClick={handleCreateSnapshot}
              className="text-[9px] text-blue-400 hover:text-blue-300 transition-colors"
            >
              + Create
            </button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-primary font-medium">{snapshotCount} snapshots</div>
              {latestSnapshot && (
                <div className="text-[9px] text-secondary/40">Last: {latestSnapshot.name}</div>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleViewTimeMachine();
              }}
              className="text-[9px] text-secondary/40 hover:text-primary transition-colors"
            >
              View History →
            </button>
          </div>
        </div>
      )}

      {/* Needs Attention */}
      <NeedsAttention notifications={criticalNotifications} />

      {/* Quick Actions */}
      <QuickActions />
    </div>
  );
};

export default OverviewDashboard;