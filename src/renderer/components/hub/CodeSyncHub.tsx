// src/renderer/components/hub/CodeSyncHub.tsx

import React from 'react';
import HubContent from './HubContent';
import NotificationBell from './NotificationBell';

export type HubTab = 'overview' | 'project-map' | 'time-machine' | 'tasks' | 'analytics' | 'activity' | 'snapshots' | 'settings';

interface CodeSyncHubProps {
  activeTab: HubTab;
}

const CodeSyncHub: React.FC<CodeSyncHubProps> = ({ activeTab }) => {
  return (
    <div
      className="h-full flex flex-col"
      style={{
        backgroundColor: 'var(--vsc-editor-background, #1e1e1e)',
        color: 'var(--vsc-foreground)',
        borderRadius: '12px',
        margin: '4px',
        border: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
        overflow: 'hidden',
        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
      }}
    >
      {/* Header - No icon */}
      <div
        className="flex items-center justify-between px-4 py-2.5 flex-shrink-0"
        style={{
          borderBottom: '1px solid var(--vsc-side-bar-border)',
          backgroundColor: 'var(--vsc-sideBar-background)',
        }}
      >
        <span className="text-base font-semibold text-primary">Developer Hub</span>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <button
            className="p-1.5 rounded transition-colors duration-150 hover:bg-btn-hover/30 text-secondary hover:text-primary"
            title="Settings"
          >
            <span className="text-sm">⚙</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <HubContent tab={activeTab} />
      </div>
    </div>
  );
};

export default CodeSyncHub;