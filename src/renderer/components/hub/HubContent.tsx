// src/renderer/components/hub/HubContent.tsx

import React from 'react';
import { HubTab } from './CodeSyncHub';
import OverviewDashboard from './OverviewDashboard';
import ActivityPanel from './ActivityPanel';
import TaskBoard from './tasks/TaskBoard';
import SnapshotPage from './snapshots/SnapshotPage';
import TimeMachinePage from './timemachine/TimeMachinePage';
import ProjectMapPage from './project-map/ProjectMapPage';
import AnalyticsPage from './analytics/AnalyticsPage';
import SettingsPage from './settings/SettingsPage';

interface HubContentProps {
  tab: HubTab;
}

const HubContent: React.FC<HubContentProps> = ({ tab }) => {
  switch (tab) {
    case 'overview':
      return <OverviewDashboard />;
    case 'activity':
      return <ActivityPanel />;
    case 'tasks':
      return <TaskBoard />;
    case 'snapshots':
      return <SnapshotPage />;
    case 'time-machine':
      return <TimeMachinePage />;
    case 'project-map':
      return <ProjectMapPage />;
    case 'analytics':
      return <AnalyticsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return (
        <div className="flex items-center justify-center h-full text-secondary/60">
          <div className="text-center">
            <div className="text-2xl mb-2">🚧</div>
            <div className="text-sm font-medium">Coming Soon</div>
            <div className="text-xs mt-1 text-secondary/40">
              This Developer Hub feature will be available in a future phase.
            </div>
          </div>
        </div>
      );
  }
};

export default HubContent;