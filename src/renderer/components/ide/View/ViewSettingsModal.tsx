// src/renderer/ide/View/ViewSettingsModal.tsx

import React, { useState, useEffect } from 'react';
import {
  X,
  AlignLeft,
  Eye,
  Check,
  Layout,
  Columns,
  Minus,
  Grid,
  PanelLeft,
  PanelBottom,
} from 'lucide-react';

interface ViewSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleSetting: (setting: string, value: boolean) => void;
  settings: {
    minimap: boolean;
    breadcrumbs: boolean;
    statusBar: boolean;
    editorTabs: boolean;
  };
}

const ViewSettingsModal: React.FC<ViewSettingsModalProps> = ({
  isOpen,
  onClose,
  onToggleSetting,
  settings,
}) => {
  const [localSettings, setLocalSettings] = useState(settings);

  // Sync local settings when props change
  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  if (!isOpen) return null;

  const toggleOptions = [
    {
      id: 'minimap',
      label: 'Minimap',
      icon: <Layout size={18} />,
      description: 'Show code overview on the right',
      group: 'Editor',
    },
    {
      id: 'breadcrumbs',
      label: 'Breadcrumbs',
      icon: <AlignLeft size={18} />,
      description: 'Show navigation path at the top',
      group: 'Navigation',
    },
    {
      id: 'editorTabs',
      label: 'Editor Tabs',
      icon: <Columns size={18} />,
      description: 'Show tabs for open editors',
      group: 'Editor',
    },
    {
      id: 'statusBar',
      label: 'Status Bar',
      icon: <PanelBottom size={18} />,
      description: 'Show status information at the bottom',
      group: 'UI',
    },
  ];

  // Group settings by category
  const groupedOptions = toggleOptions.reduce(
    (acc, option) => {
      if (!acc[option.group]) {
        acc[option.group] = [];
      }
      acc[option.group].push(option);
      return acc;
    },
    {} as Record<string, typeof toggleOptions>
  );

  const handleToggle = (settingId: string) => {
    const newValue = !localSettings[settingId as keyof typeof localSettings];
    setLocalSettings((prev) => ({ ...prev, [settingId]: newValue }));
    onToggleSetting(settingId, newValue);
  };

  const handleReset = () => {
    const resetSettings = {
      minimap: true,
      breadcrumbs: true,
      statusBar: true,
      editorTabs: true,
    };
    setLocalSettings(resetSettings);
    Object.entries(resetSettings).forEach(([key, value]) => {
      onToggleSetting(key, value);
    });
  };

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full mx-4 overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-topbar/80">
          <div>
            <h2 className="text-sm font-semibold text-primary">View Settings</h2>
            <p className="text-xs text-secondary/70">Toggle visibility of UI elements</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-btn-hover transition-colors duration-150"
            aria-label="Close"
          >
            <X size={18} className="text-secondary hover:text-primary" />
          </button>
        </div>

        {/* Settings */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {Object.entries(groupedOptions).map(([group, options]) => (
            <div key={group} className="mb-4 last:mb-0">
              <div className="flex items-center gap-2 mb-2">
                <Minus size={12} className="text-secondary/30" />
                <span className="text-[10px] font-medium text-secondary/50 uppercase tracking-wider">
                  {group}
                </span>
                <div className="flex-1 border-t border-border/30" />
              </div>

              <div className="space-y-2">
                {options.map((option) => {
                  const isEnabled = localSettings[option.id as keyof typeof localSettings];
                  return (
                    <button
                      key={option.id}
                      onClick={() => handleToggle(option.id)}
                      className={`
                        w-full flex items-center gap-4 p-3 rounded-lg border transition-all duration-200 group
                        ${
                          isEnabled
                            ? 'border-primary/30 bg-primary/5 hover:bg-primary/10'
                            : 'border-border hover:border-primary/20 hover:bg-btn-hover'
                        }
                      `}
                    >
                      <div
                        className={`
                        p-2 rounded-lg transition-all duration-200
                        ${isEnabled ? 'bg-primary/20 text-primary' : 'bg-btn/50 text-secondary group-hover:text-primary'}
                      `}
                      >
                        {option.icon}
                      </div>

                      <div className="flex-1 text-left">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm ${isEnabled ? 'text-primary font-medium' : 'text-secondary'}`}
                          >
                            {option.label}
                          </span>
                          <span
                            className={`text-[8px] px-1.5 py-0.5 rounded-full ${isEnabled ? 'bg-primary/20 text-primary' : 'bg-btn/50 text-secondary/50'}`}
                          >
                            {isEnabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                        <p className="text-[10px] text-secondary/50">{option.description}</p>
                      </div>

                      <div
                        className={`
                        w-6 h-6 rounded-full flex items-center justify-center transition-all duration-200 flex-shrink-0
                        ${
                          isEnabled
                            ? 'bg-primary shadow-lg shadow-primary/20'
                            : 'bg-btn/50 border border-border'
                        }
                      `}
                      >
                        {isEnabled && <Check size={14} className="text-white" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="mt-4 p-3 bg-btn/30 rounded-lg border border-border/50">
            <p className="text-[10px] text-secondary/50 text-center">
              💡 Changes apply instantly to your workspace
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border flex justify-between items-center bg-topbar/50">
          <button
            onClick={handleReset}
            className="text-xs text-secondary/60 hover:text-primary transition-colors duration-150 flex items-center gap-1"
          >
            <Layout size={14} />
            Reset to Default
          </button>
          <button
            onClick={onClose}
            className="px-5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 transition-all duration-150 shadow-lg shadow-primary/20"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ViewSettingsModal;
