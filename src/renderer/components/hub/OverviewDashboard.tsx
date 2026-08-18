// src/renderer/components/hub/OverviewDashboard.tsx

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useTaskStore } from '../../store/taskStore';
import { useSnapshotStore } from '../../store/snapshotStore';
import ProjectStatus from './ProjectStatus';
import NeedsAttention from './NeedsAttention';
import QuickActions from './QuickActions';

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

  const projectName = workspacePath
    ? workspacePath.split(/[/\\]/).pop() || 'CodeSync Project'
    : 'CodeSync Project';

  const criticalNotifications = notifications.filter(
    (n) => (n.type === 'error' || n.type === 'warning') && !n.read
  );

  // Task statistics
  const tasks = getTasks();
  const totalTasks = tasks.length;
  const pendingTasks = getPendingTasksCount();
  const overdueTasks = getOverdueCount();
  const highPriorityTasks = getHighPriorityCount();

  const todoTasks = tasks.filter(t => t.status === 'todo').length;
  const inProgressTasks = tasks.filter(t => t.status === 'in-progress').length;
  const doneTasks = tasks.filter(t => t.status === 'done').length;

  // Snapshot statistics
  const snapshotCount = getSnapshotCount();
  const latestSnapshot = getLatestSnapshot();

  // Navigate to tasks
  const handleViewTasks = useCallback(() => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: { tab: 'tasks' }
    });
    window.dispatchEvent(event);
  }, []);

  // Navigate to snapshots
  const handleViewSnapshots = useCallback(() => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: { tab: 'snapshots' }
    });
    window.dispatchEvent(event);
  }, []);

  // Navigate to time machine
  const handleViewTimeMachine = useCallback(() => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: { tab: 'time-machine' }
    });
    window.dispatchEvent(event);
  }, []);

  // Create snapshot
  const handleCreateSnapshot = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: { tab: 'snapshots', action: 'create' }
    });
    window.dispatchEvent(event);
  }, []);

  return (
    <div className="p-4 space-y-4">
      {/* Header */}
      <div>
        <div className="text-sm font-medium text-primary">
          {greeting} 👋
        </div>
        <div className="text-xs text-secondary/60">
          Welcome to CodeSync Hub
        </div>
        <div className="text-xs font-medium text-primary/80 mt-0.5">
          {projectName}
        </div>
      </div>

      {/* Project Status */}
      <ProjectStatus />

      {/* Task Statistics */}
      {totalTasks > 0 && (
        <div
          className="rounded-lg p-3 cursor-pointer hover:bg-btn-hover/10 transition-colors"
          style={{
            backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
            border: '1px solid var(--vsc-side-bar-border)',
          }}
          onClick={handleViewTasks}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
              📋 Tasks
            </span>
            {overdueTasks > 0 && (
              <span className="text-[9px] text-red-500">⚠ {overdueTasks} overdue</span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2 text-xs">
            <div>
              <div className="text-primary font-medium">{totalTasks}</div>
              <div className="text-secondary/40 text-[9px]">Total</div>
            </div>
            <div>
              <div className="text-yellow-500 font-medium">{todoTasks}</div>
              <div className="text-secondary/40 text-[9px]">Todo</div>
            </div>
            <div>
              <div className="text-blue-400 font-medium">{inProgressTasks}</div>
              <div className="text-secondary/40 text-[9px]">In Progress</div>
            </div>
            <div>
              <div className="text-green-500 font-medium">{doneTasks}</div>
              <div className="text-secondary/40 text-[9px]">Done</div>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Statistics */}
      {snapshotCount > 0 && (
        <div
          className="rounded-lg p-3 cursor-pointer hover:bg-btn-hover/10 transition-colors"
          style={{
            backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
            border: '1px solid var(--vsc-side-bar-border)',
          }}
          onClick={handleViewSnapshots}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
              📸 Snapshots
            </span>
            <button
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
                <div className="text-[9px] text-secondary/40">
                  Last: {latestSnapshot.name}
                </div>
              )}
            </div>
            <button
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