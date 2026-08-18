// src/renderer/components/hub/analytics/RecommendationsList.tsx

import React, { useCallback } from 'react';
import { DeveloperRecommendation } from '../../../types/analytics';

interface RecommendationsListProps {
  recommendations: DeveloperRecommendation[];
}

const priorityColors: Record<string, string> = {
  critical: 'bg-red-500/20 text-red-400',
  high: 'bg-orange-500/20 text-orange-400',
  medium: 'bg-yellow-500/20 text-yellow-400',
  low: 'bg-blue-500/20 text-blue-400',
};

const priorityLabels: Record<string, string> = {
  critical: '🔴 Critical',
  high: '🟠 High',
  medium: '🟡 Medium',
  low: '🔵 Low',
};

const actionIcons: Record<string, string> = {
  openFile: '📄',
  viewMap: '🗺',
  viewTasks: '📋',
  viewSnapshots: '📸',
  viewTimeMachine: '⏪',
  createTask: '➕',
  viewDiagnostics: '🔍',
};

const RecommendationsList: React.FC<RecommendationsListProps> = ({ recommendations }) => {
  const handleAction = useCallback((recommendation: DeveloperRecommendation) => {
    const { type, payload } = recommendation.action;

    switch (type) {
      case 'openFile':
        if (payload?.path) {
          const event = new CustomEvent('openFileByPath', {
            detail: { path: payload.path }
          });
          window.dispatchEvent(event);
        }
        break;
      case 'viewMap':
        const mapEvent = new CustomEvent('codesync-hub-navigate', {
          detail: { tab: 'project-map' }
        });
        window.dispatchEvent(mapEvent);
        break;
      case 'viewTasks':
        const tasksEvent = new CustomEvent('codesync-hub-navigate', {
          detail: { tab: 'tasks' }
        });
        window.dispatchEvent(tasksEvent);
        break;
      case 'viewSnapshots':
        const snapshotsEvent = new CustomEvent('codesync-hub-navigate', {
          detail: { tab: 'snapshots' }
        });
        window.dispatchEvent(snapshotsEvent);
        break;
      case 'viewTimeMachine':
        const tmEvent = new CustomEvent('codesync-hub-navigate', {
          detail: { tab: 'time-machine' }
        });
        window.dispatchEvent(tmEvent);
        break;
      case 'viewDiagnostics':
        // Focus problems panel
        const diagnosticsEvent = new CustomEvent('openProblemsPanel');
        window.dispatchEvent(diagnosticsEvent);
        break;
      case 'createTask':
        const createTaskEvent = new CustomEvent('codesync-hub-navigate', {
          detail: {
            tab: 'tasks',
            action: 'create',
            ...payload
          }
        });
        window.dispatchEvent(createTaskEvent);
        break;
    }
  }, []);

  if (recommendations.length === 0) {
    return (
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
          🎯 Recommendations
        </div>
        <div className="text-[9px] text-green-400">✓ Everything looks good</div>
        <div className="text-[7px] text-secondary/30 mt-1">No critical issues detected</div>
      </div>
    );
  }

  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
        🎯 Recommended Actions
      </div>

      <div className="space-y-1.5">
        {recommendations.map((rec) => (
          <div
            key={rec.id}
            className="rounded p-2 cursor-pointer transition-all duration-150 hover:scale-[1.01]"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background)',
              border: '1px solid var(--vsc-side-bar-border)',
            }}
            onClick={() => handleAction(rec)}
          >
            <div className="flex items-start gap-2">
              <span className="text-sm flex-shrink-0">{actionIcons[rec.action.type] || '●'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-medium text-primary truncate">
                    {rec.title}
                  </span>
                  <span className={`text-[7px] px-1.5 py-0.5 rounded ${priorityColors[rec.priority]}`}>
                    {priorityLabels[rec.priority]}
                  </span>
                </div>
                <div className="text-[7px] text-secondary/40 truncate mt-0.5">
                  {rec.description}
                </div>
                <div className="text-[6px] text-secondary/30 mt-0.5">
                  Click to {rec.action.type === 'openFile' ? 'open file' : 
                              rec.action.type === 'viewMap' ? 'open Project Map' :
                              rec.action.type === 'viewTasks' ? 'open Tasks' :
                              rec.action.type === 'viewDiagnostics' ? 'view diagnostics' :
                              'take action'}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RecommendationsList;