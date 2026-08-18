// src/renderer/components/hub/ProjectStatus.tsx

import React, { useState, useEffect } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useNotificationStore } from '../../store/notificationStore';

const ProjectStatus: React.FC = () => {
  const { workspacePath } = useWorkspaceStore();
  const { notifications } = useNotificationStore();

  const [gitStatus, setGitStatus] = useState<'clean' | 'dirty' | 'unknown'>('unknown');
  const [buildStatus, setBuildStatus] = useState<'passing' | 'failing' | 'unknown'>('unknown');
  const [hasTasks, setHasTasks] = useState(false);
  const [hasWarnings, setHasWarnings] = useState(false);

  useEffect(() => {
    // Check for build errors
    const hasBuildErrors = notifications.some(
      (n) => n.title === 'Build Failed' || (n.type === 'error' && n.source === 'Build System')
    );
    setBuildStatus(hasBuildErrors ? 'failing' : 'passing');

    // Check for warnings
    const hasWarningNotifications = notifications.some(
      (n) => n.type === 'warning'
    );
    setHasWarnings(hasWarningNotifications);

    // Check for tasks (simulated for now)
    setHasTasks(false);
  }, [notifications]);

  // Check git status (simulated - can be extended with real git integration)
  useEffect(() => {
    // Try to get git status via electronAPI
    const checkGitStatus = async () => {
      try {
        const api = window.electronAPI;
        if (api && workspacePath) {
          
        }
      } catch {
        setGitStatus('unknown');
      }
    };

    if (workspacePath) {
      checkGitStatus();
    } else {
      setGitStatus('unknown');
    }
  }, [workspacePath]);

  const getStatusIcon = (status: 'clean' | 'dirty' | 'unknown' | 'passing' | 'failing') => {
    switch (status) {
      case 'clean':
      case 'passing':
        return '✓';
      case 'dirty':
      case 'failing':
        return '✗';
      default:
        return '—';
    }
  };

  const getStatusColor = (status: 'clean' | 'dirty' | 'unknown' | 'passing' | 'failing') => {
    switch (status) {
      case 'clean':
      case 'passing':
        return 'text-green-500';
      case 'dirty':
      case 'failing':
        return 'text-red-500';
      default:
        return 'text-secondary/40';
    }
  };

  const getStatusLabel = (status: 'clean' | 'dirty' | 'unknown' | 'passing' | 'failing') => {
    switch (status) {
      case 'clean':
        return 'Clean';
      case 'dirty':
        return 'Dirty';
      case 'passing':
        return 'Passing';
      case 'failing':
        return 'Failing';
      default:
        return 'Not available';
    }
  };

  return (
    <div
      className="rounded-lg p-3"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
        Project Status
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div className="flex items-center gap-2">
          <span className={`${getStatusColor(gitStatus)} font-medium`}>
            {getStatusIcon(gitStatus)}
          </span>
          <span className="text-secondary/70">Git Status</span>
          <span className="text-primary ml-auto">
            {getStatusLabel(gitStatus)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`${getStatusColor(buildStatus)} font-medium`}>
            {getStatusIcon(buildStatus)}
          </span>
          <span className="text-secondary/70">Build Status</span>
          <span className="text-primary ml-auto">
            {getStatusLabel(buildStatus)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={hasTasks ? 'text-yellow-500' : 'text-green-500'}>
            {hasTasks ? '⚠' : '✓'}
          </span>
          <span className="text-secondary/70">Tasks</span>
          <span className="text-primary ml-auto">
            {hasTasks ? 'Pending' : 'Complete'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={hasWarnings ? 'text-yellow-500' : 'text-green-500'}>
            {hasWarnings ? '⚠' : '✓'}
          </span>
          <span className="text-secondary/70">Warnings</span>
          <span className="text-primary ml-auto">
            {hasWarnings ? 'Present' : 'None'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default ProjectStatus;