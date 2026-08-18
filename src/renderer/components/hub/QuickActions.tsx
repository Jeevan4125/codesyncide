// src/renderer/components/hub/QuickActions.tsx

import React, { useCallback } from 'react';

const QuickActions: React.FC = () => {
  const showComingSoon = useCallback(() => {
    // Show a toast or modal
    const event = new CustomEvent('showToast', {
      detail: {
        message: 'This feature will be available in a future phase.',
        type: 'info',
      },
    });
    window.dispatchEvent(event);
  }, []);

  const handleAction = useCallback((action: string) => {
    // For Phase 1, only Overview and Activity are functional
    // Overview is already the default view
    if (action === 'activity') {
      // Navigate to Activity tab
      const event = new CustomEvent('codesync-navigate', {
        detail: { target: 'activity' },
      });
      window.dispatchEvent(event);
    } else {
      showComingSoon();
    }
  }, [showComingSoon]);

  const actions = [
    { id: 'project-map', icon: '🗺', label: 'Project Map' },
    { id: 'time-machine', icon: '⏪', label: 'Time Machine' },
    { id: 'tasks', icon: '📋', label: 'Task Board' },
    { id: 'analytics', icon: '📊', label: 'Analytics' },
    { id: 'snapshots', icon: '📸', label: 'Snapshots' },
  ];

  return (
    <div
      className="rounded-lg p-3"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
        Quick Actions
      </div>
      <div className="flex flex-wrap gap-1.5">
        {actions.map((action) => (
          <button
            key={action.id}
            onClick={() => handleAction(action.id)}
            className="px-2.5 py-1 rounded text-[10px] font-medium transition-colors duration-150
                       hover:bg-btn-hover/30"
            style={{
              backgroundColor: 'var(--vsc-btn-background, rgba(255,255,255,0.05))',
              border: '1px solid var(--vsc-side-bar-border)',
              color: 'var(--vsc-foreground)',
            }}
          >
            {action.icon} {action.label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default QuickActions;