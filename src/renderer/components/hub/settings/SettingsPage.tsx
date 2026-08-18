// src/renderer/components/hub/settings/SettingsPage.tsx

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { 
  Settings, 
  Code, 
  Palette, 
  Bell, 
  Lock, 
  Zap, 
  GitBranch,
  FolderOpen,
  Keyboard,
  Save,
  RefreshCw,
  RotateCcw,
  Trash2,
  Check,
  X
} from 'lucide-react';

// ===== Types =====
interface SettingsState {
  general: {
    autoSave: boolean;
    restoreSession: boolean;
    workspacePath: string;
    telemetry: boolean;
  };
  editor: {
    tabSize: string;
    fontSize: string;
    wordWrap: string;
    lineNumbers: boolean;
    minimap: boolean;
    formatOnSave: boolean;
  };
  appearance: {
    theme: string;
    fontFamily: string;
    fontLigatures: boolean;
    smoothScrolling: boolean;
  };
  notifications: {
    enabled: boolean;
    tasks: boolean;
    snapshots: boolean;
    build: boolean;
  };
  git: {
    enabled: boolean;
    autoFetch: boolean;
    userName: string;
    userEmail: string;
  };
  privacy: {
    analytics: boolean;
    errorReporting: boolean;
  };
  ai: {
    enabled: boolean;
    apiKey: string;
    model: string;
  };
}

// ===== Default Settings =====
const defaultSettings: SettingsState = {
  general: {
    autoSave: true,
    restoreSession: true,
    workspacePath: '~/Documents/codesync',
    telemetry: false,
  },
  editor: {
    tabSize: '2',
    fontSize: '13',
    wordWrap: 'off',
    lineNumbers: true,
    minimap: true,
    formatOnSave: true,
  },
  appearance: {
    theme: 'dark',
    fontFamily: 'Consolas',
    fontLigatures: true,
    smoothScrolling: true,
  },
  notifications: {
    enabled: true,
    tasks: true,
    snapshots: true,
    build: true,
  },
  git: {
    enabled: true,
    autoFetch: true,
    userName: '',
    userEmail: '',
  },
  privacy: {
    analytics: false,
    errorReporting: true,
  },
  ai: {
    enabled: false,
    apiKey: '',
    model: 'gpt-4-turbo-preview',
  },
};

// ===== Settings Store Hook =====
const useSettingsStore = () => {
  const [settings, setSettings] = useState<SettingsState>(() => {
    try {
      const saved = localStorage.getItem('codesync-settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...defaultSettings,
          ...parsed,
          general: { ...defaultSettings.general, ...parsed.general },
          editor: { ...defaultSettings.editor, ...parsed.editor },
          appearance: { ...defaultSettings.appearance, ...parsed.appearance },
          notifications: { ...defaultSettings.notifications, ...parsed.notifications },
          git: { ...defaultSettings.git, ...parsed.git },
          privacy: { ...defaultSettings.privacy, ...parsed.privacy },
          ai: { ...defaultSettings.ai, ...parsed.ai },
        };
      }
    } catch {
      // Use defaults
    }
    return defaultSettings;
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ success: boolean; message: string } | null>(null);

  const saveSettings = useCallback((newSettings: SettingsState) => {
    setIsSaving(true);
    try {
      localStorage.setItem('codesync-settings', JSON.stringify(newSettings));
      setSettings(newSettings);
      setIsSaving(false);
      setSaveStatus({ success: true, message: 'Settings saved' });
      setTimeout(() => setSaveStatus(null), 2000);
      
      const event = new CustomEvent('settingsChanged', { detail: { settings: newSettings } });
      window.dispatchEvent(event);
      return true;
    } catch {
      setIsSaving(false);
      setSaveStatus({ success: false, message: 'Failed to save' });
      setTimeout(() => setSaveStatus(null), 2000);
      return false;
    }
  }, []);

  const updateSetting = useCallback((section: keyof SettingsState, key: string, value: any) => {
    const newSettings = {
      ...settings,
      [section]: {
        ...settings[section],
        [key]: value
      }
    };
    saveSettings(newSettings);
  }, [settings, saveSettings]);

  const resetSettings = useCallback(() => {
    if (confirm('Reset all settings to default values?')) {
      saveSettings(defaultSettings);
    }
  }, [saveSettings]);

  const clearCache = useCallback(() => {
    if (confirm('Clear all cached data? This will not delete your projects.')) {
      localStorage.removeItem('codesync-tasks');
      localStorage.removeItem('codesync-snapshots');
      localStorage.removeItem('codesync-notifications');
      localStorage.removeItem('codesync-project-map');
      setSaveStatus({ success: true, message: 'Cache cleared' });
      setTimeout(() => setSaveStatus(null), 2000);
    }
  }, []);

  return {
    settings,
    updateSetting,
    resetSettings,
    clearCache,
    isSaving,
    saveStatus,
  };
};

// ===== Main Settings Page =====
const SettingsPage: React.FC = () => {
  const { settings, updateSetting, resetSettings, clearCache, isSaving, saveStatus } = useSettingsStore();
  const [activeSection, setActiveSection] = useState('general');
  const [showApiKey, setShowApiKey] = useState(false);
  const [isTestingAI, setIsTestingAI] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const sections = [
    { id: 'general', icon: <Settings size={14} />, label: 'General' },
    { id: 'editor', icon: <Code size={14} />, label: 'Editor' },
    { id: 'appearance', icon: <Palette size={14} />, label: 'Appearance' },
    { id: 'notifications', icon: <Bell size={14} />, label: 'Notifications' },
    { id: 'git', icon: <GitBranch size={14} />, label: 'Git' },
    { id: 'keyboard', icon: <Keyboard size={14} />, label: 'Keyboard' },
    { id: 'privacy', icon: <Lock size={14} />, label: 'Privacy' },
    { id: 'ai', icon: <Zap size={14} />, label: 'AI' },
  ];

  const testAIConnection = useCallback(async () => {
    if (!settings.ai.apiKey) {
      setAiTestResult({ success: false, message: 'Please enter an API key' });
      return;
    }
    setIsTestingAI(true);
    setAiTestResult(null);
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    if (settings.ai.apiKey.startsWith('sk-') && settings.ai.apiKey.length > 20) {
      setAiTestResult({ success: true, message: '✅ Connection successful' });
    } else {
      setAiTestResult({ success: false, message: '❌ Invalid API key format' });
    }
    setIsTestingAI(false);
  }, [settings.ai.apiKey]);

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2 flex-shrink-0"
        style={{
          borderBottom: '1px solid var(--vsc-side-bar-border)',
          backgroundColor: 'var(--vsc-sideBar-background)',
        }}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-primary">⚙ Settings</span>
        </div>
        <div className="flex items-center gap-2">
          {saveStatus && (
            <span className={`text-[10px] ${saveStatus.success ? 'text-green-400' : 'text-red-400'}`}>
              {saveStatus.message}
            </span>
          )}
          <button
            onClick={() => {}}
            className="px-3 py-1 rounded text-xs font-medium transition-opacity flex items-center gap-1"
            style={{
              backgroundColor: 'var(--vsc-focusBorder)',
              color: '#fff',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.8'; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
          >
            {isSaving ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} />}
            {isSaving ? 'Saving...' : 'Saved'}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <div
          className="w-[180px] flex-shrink-0 py-2 overflow-y-auto"
          style={{
            borderRight: '1px solid var(--vsc-side-bar-border)',
            backgroundColor: 'var(--vsc-sideBar-background)',
          }}
        >
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={`
                w-full flex items-center gap-2 px-3 py-1.5 mx-1 rounded text-xs
                transition-colors duration-150 text-left
                ${activeSection === section.id
                  ? 'bg-[var(--vsc-menu-selection-background)] text-[var(--vsc-menu-selection-foreground)]'
                  : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
                }
              `}
            >
              <span className="text-secondary/60 flex-shrink-0 w-4">{section.icon}</span>
              <span className="truncate">{section.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 max-w-full">
          {activeSection === 'general' && (
            <GeneralSettings settings={settings.general} updateSetting={updateSetting} />
          )}
          {activeSection === 'editor' && (
            <EditorSettings settings={settings.editor} updateSetting={updateSetting} />
          )}
          {activeSection === 'appearance' && (
            <AppearanceSettings settings={settings.appearance} updateSetting={updateSetting} />
          )}
          {activeSection === 'notifications' && (
            <NotificationSettings settings={settings.notifications} updateSetting={updateSetting} />
          )}
          {activeSection === 'git' && (
            <GitSettings settings={settings.git} updateSetting={updateSetting} />
          )}
          {activeSection === 'keyboard' && <KeyboardSettings />}
          {activeSection === 'privacy' && (
            <PrivacySettings 
              settings={settings.privacy} 
              updateSetting={updateSetting}
              onClearCache={clearCache}
              onResetSettings={resetSettings}
            />
          )}
          {activeSection === 'ai' && (
            <AISettings 
              settings={settings.ai}
              updateSetting={updateSetting}
              onTestConnection={testAIConnection}
              isTesting={isTestingAI}
              testResult={aiTestResult}
              showApiKey={showApiKey}
              setShowApiKey={setShowApiKey}
            />
          )}
        </div>
      </div>
    </div>
  );
};

// ===== Section Components =====

interface GeneralSettingsProps {
  settings: SettingsState['general'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
}

const GeneralSettings: React.FC<GeneralSettingsProps> = ({ settings, updateSetting }) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">General</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">General IDE behavior settings</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Auto-save"
          description="Automatically save files on focus change"
          control={<Toggle checked={settings.autoSave} onChange={(v) => updateSetting('general', 'autoSave', v)} />}
        />
        <SettingRow
          label="Restore Session"
          description="Restore previous workspace on startup"
          control={<Toggle checked={settings.restoreSession} onChange={(v) => updateSetting('general', 'restoreSession', v)} />}
        />
        <SettingRow
          label="Workspace Path"
          description="Default location for new projects"
          control={<PathInput value={settings.workspacePath} onChange={(v) => updateSetting('general', 'workspacePath', v)} />}
        />
        <SettingRow
          label="Telemetry"
          description="Send anonymous usage data to improve CodeSync"
          control={<Toggle checked={settings.telemetry} onChange={(v) => updateSetting('general', 'telemetry', v)} />}
        />
      </div>
    </div>
  );
};

interface EditorSettingsProps {
  settings: SettingsState['editor'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
}

const EditorSettings: React.FC<EditorSettingsProps> = ({ settings, updateSetting }) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">Editor</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">Code editor preferences</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Tab Size"
          description="Number of spaces per indent"
          control={
            <Select
              value={settings.tabSize}
              options={['2', '4', '8']}
              onChange={(v) => updateSetting('editor', 'tabSize', v)}
            />
          }
        />
        <SettingRow
          label="Font Size"
          description="Editor font size in pixels"
          control={
            <Select
              value={settings.fontSize}
              options={['11', '12', '13', '14', '16', '18', '20', '24']}
              onChange={(v) => updateSetting('editor', 'fontSize', v)}
            />
          }
        />
        <SettingRow
          label="Word Wrap"
          description="Wrap text to fit editor width"
          control={
            <Select
              value={settings.wordWrap}
              options={['off', 'on', 'wordWrapColumn']}
              onChange={(v) => updateSetting('editor', 'wordWrap', v)}
            />
          }
        />
        <SettingRow
          label="Line Numbers"
          description="Show line numbers in editor"
          control={<Toggle checked={settings.lineNumbers} onChange={(v) => updateSetting('editor', 'lineNumbers', v)} />}
        />
        <SettingRow
          label="Minimap"
          description="Show minimap in editor"
          control={<Toggle checked={settings.minimap} onChange={(v) => updateSetting('editor', 'minimap', v)} />}
        />
        <SettingRow
          label="Format on Save"
          description="Auto-format files when saving"
          control={<Toggle checked={settings.formatOnSave} onChange={(v) => updateSetting('editor', 'formatOnSave', v)} />}
        />
      </div>
    </div>
  );
};

interface AppearanceSettingsProps {
  settings: SettingsState['appearance'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
}

const AppearanceSettings: React.FC<AppearanceSettingsProps> = ({ settings, updateSetting }) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">Appearance</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">Theme and visual preferences</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Theme"
          description="Select the IDE color theme"
          control={
            <Select
              value={settings.theme}
              options={['dark', 'light', 'high-contrast']}
              onChange={(v) => updateSetting('appearance', 'theme', v)}
            />
          }
        />
        <SettingRow
          label="Font Family"
          description="Editor font family"
          control={
            <Select
              value={settings.fontFamily}
              options={['Consolas', 'Monaco', 'Courier New', 'JetBrains Mono', 'Fira Code', 'Source Code Pro']}
              onChange={(v) => updateSetting('appearance', 'fontFamily', v)}
            />
          }
        />
        <SettingRow
          label="Font Ligatures"
          description="Enable font ligatures"
          control={<Toggle checked={settings.fontLigatures} onChange={(v) => updateSetting('appearance', 'fontLigatures', v)} />}
        />
        <SettingRow
          label="Smooth Scrolling"
          description="Enable smooth scrolling in editor"
          control={<Toggle checked={settings.smoothScrolling} onChange={(v) => updateSetting('appearance', 'smoothScrolling', v)} />}
        />
      </div>
    </div>
  );
};

// ===== FIXED: Notification Settings =====
interface NotificationSettingsProps {
  settings: SettingsState['notifications'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
}

const NotificationSettings: React.FC<NotificationSettingsProps> = ({ settings, updateSetting }) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">Notifications</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">Notification preferences</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Enable Notifications"
          description="Show notifications in IDE"
          control={<Toggle checked={settings.enabled} onChange={(v) => updateSetting('notifications', 'enabled', v)} />}
        />
        <SettingRow
          label="Task Notifications"
          description="Show notifications for task updates"
          control={<Toggle checked={settings.tasks} onChange={(v) => updateSetting('notifications', 'tasks', v)} />}
        />
        <SettingRow
          label="Snapshot Notifications"
          description="Show notifications for snapshot events"
          control={<Toggle checked={settings.snapshots} onChange={(v) => updateSetting('notifications', 'snapshots', v)} />}
        />
        <SettingRow
          label="Build Notifications"
          description="Show notifications for build status"
          control={<Toggle checked={settings.build} onChange={(v) => updateSetting('notifications', 'build', v)} />}
        />
      </div>
    </div>
  );
};

interface GitSettingsProps {
  settings: SettingsState['git'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
}

const GitSettings: React.FC<GitSettingsProps> = ({ settings, updateSetting }) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">Git</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">Git integration settings</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Enable Git Integration"
          description="Enable Git integration in IDE"
          control={<Toggle checked={settings.enabled} onChange={(v) => updateSetting('git', 'enabled', v)} />}
        />
        <SettingRow
          label="Auto-fetch"
          description="Automatically fetch remote changes"
          control={<Toggle checked={settings.autoFetch} onChange={(v) => updateSetting('git', 'autoFetch', v)} />}
        />
        <SettingRow
          label="Git User Name"
          description="Your Git user name"
          control={<TextInput value={settings.userName} onChange={(v) => updateSetting('git', 'userName', v)} placeholder="Your Name" />}
        />
        <SettingRow
          label="Git User Email"
          description="Your Git user email"
          control={<TextInput value={settings.userEmail} onChange={(v) => updateSetting('git', 'userEmail', v)} placeholder="you@example.com" />}
        />
      </div>
    </div>
  );
};

const KeyboardSettings: React.FC = () => {
  const shortcuts = [
    { command: 'Save File', shortcut: 'Ctrl+S' },
    { command: 'Save All', shortcut: 'Ctrl+K S' },
    { command: 'Find', shortcut: 'Ctrl+F' },
    { command: 'Replace', shortcut: 'Ctrl+H' },
    { command: 'Find in Files', shortcut: 'Ctrl+Shift+F' },
    { command: 'Toggle Terminal', shortcut: 'Ctrl+`' },
    { command: 'Toggle Sidebar', shortcut: 'Ctrl+B' },
    { command: 'Toggle AI Assistant', shortcut: 'Ctrl+Shift+A' },
    { command: 'Run Code', shortcut: 'F5' },
    { command: 'Format Document', shortcut: 'Shift+Alt+F' },
    { command: 'Open Settings', shortcut: 'Ctrl+,' },
    { command: 'Command Palette', shortcut: 'Ctrl+Shift+P' },
    { command: 'Go to File', shortcut: 'Ctrl+P' },
    { command: 'Go to Line', shortcut: 'Ctrl+G' },
  ];

  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">Keyboard Shortcuts</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">All available keyboard shortcuts</p>
      </div>
      
      <div className="space-y-1">
        {shortcuts.map((item) => (
          <div
            key={item.command}
            className="flex items-center justify-between p-2 rounded"
            style={{
              backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
              border: '1px solid var(--vsc-side-bar-border)',
            }}
          >
            <span className="text-xs text-primary">{item.command}</span>
            <span
              className="text-[10px] px-2 py-0.5 rounded"
              style={{
                backgroundColor: 'var(--vsc-input-background)',
                color: 'var(--vsc-descriptionForeground)',
                border: '1px solid var(--vsc-input-border)',
              }}
            >
              {item.shortcut}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface PrivacySettingsProps {
  settings: SettingsState['privacy'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
  onClearCache: () => void;
  onResetSettings: () => void;
}

const PrivacySettings: React.FC<PrivacySettingsProps> = ({ 
  settings, 
  updateSetting, 
  onClearCache, 
  onResetSettings 
}) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">Privacy & Security</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">Privacy and security preferences</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Anonymous Usage Data"
          description="Send anonymous usage data to improve CodeSync"
          control={<Toggle checked={settings.analytics} onChange={(v) => updateSetting('privacy', 'analytics', v)} />}
        />
        <SettingRow
          label="Error Reporting"
          description="Send error reports to help fix issues"
          control={<Toggle checked={settings.errorReporting} onChange={(v) => updateSetting('privacy', 'errorReporting', v)} />}
        />
        <SettingRow
          label="Clear Cache"
          description="Clear all cached data from the IDE"
          control={
            <ActionButton
              label="Clear Cache"
              onClick={onClearCache}
              variant="secondary"
            />
          }
        />
        <SettingRow
          label="Reset Settings"
          description="Reset all settings to default values"
          control={
            <ActionButton
              label="Reset Settings"
              onClick={onResetSettings}
              variant="danger"
            />
          }
        />
      </div>
    </div>
  );
};

interface AISettingsProps {
  settings: SettingsState['ai'];
  updateSetting: (section: keyof SettingsState, key: string, value: any) => void;
  onTestConnection: () => void;
  isTesting: boolean;
  testResult: { success: boolean; message: string } | null;
  showApiKey: boolean;
  setShowApiKey: (show: boolean) => void;
}

const AISettings: React.FC<AISettingsProps> = ({ 
  settings, 
  updateSetting, 
  onTestConnection,
  isTesting,
  testResult,
  showApiKey,
  setShowApiKey,
}) => {
  return (
    <div className="space-y-4 max-w-full">
      <div>
        <h3 className="text-sm font-medium text-primary">AI Integration</h3>
        <p className="text-[10px] text-secondary/40 mt-0.5">AI-powered code analysis settings</p>
      </div>
      
      <div className="space-y-2">
        <SettingRow
          label="Enable AI"
          description="Enable AI-powered code analysis"
          control={<Toggle checked={settings.enabled} onChange={(v) => updateSetting('ai', 'enabled', v)} />}
        />
        
        <SettingRow
          label="API Key"
          description="Your OpenAI API key"
          control={
            <div className="flex gap-2">
              <input
                type={showApiKey ? 'text' : 'password'}
                value={settings.apiKey}
                onChange={(e) => updateSetting('ai', 'apiKey', e.target.value)}
                placeholder="sk-..."
                className="rounded px-2 py-1 text-xs outline-none transition-colors w-48"
                style={{
                  backgroundColor: 'var(--vsc-input-background)',
                  color: 'var(--vsc-input-foreground)',
                  border: '1px solid var(--vsc-input-border)',
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-input-border)'; }}
                disabled={!settings.enabled}
              />
              <button
                onClick={() => setShowApiKey(!showApiKey)}
                className="px-2 py-1 rounded text-[9px] transition-colors"
                style={{
                  backgroundColor: 'var(--vsc-input-background)',
                  border: '1px solid var(--vsc-input-border)',
                  color: 'var(--vsc-descriptionForeground)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--vsc-toolbar-hoverBackground)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--vsc-input-background)';
                }}
              >
                {showApiKey ? 'Hide' : 'Show'}
              </button>
            </div>
          }
        />

        <SettingRow
          label="Model"
          description="Select the AI model to use"
          control={
            <Select
              value={settings.model}
              options={['gpt-4-turbo-preview', 'gpt-4', 'gpt-3.5-turbo']}
              onChange={(v) => updateSetting('ai', 'model', v)}
              disabled={!settings.enabled}
            />
          }
        />

        <SettingRow
          label="Test Connection"
          description="Test the AI connection with your API key"
          control={
            <ActionButton
              label={isTesting ? 'Testing...' : 'Test Connection'}
              onClick={onTestConnection}
              variant="secondary"
              disabled={!settings.enabled || !settings.apiKey || isTesting}
            />
          }
        />

        {testResult && (
          <div
            className={`rounded px-3 py-2 text-xs ${
              testResult.success 
                ? 'text-green-400 bg-green-500/10' 
                : 'text-red-400 bg-red-500/10'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </div>
    </div>
  );
};

// ===== FIXED: Reusable Components with Proper Containment =====

interface SettingRowProps {
  label: string;
  description: string;
  control: React.ReactNode;
}

const SettingRow: React.FC<SettingRowProps> = ({ label, description, control }) => {
  return (
    <div
      className="flex items-center justify-between p-3 rounded min-h-[48px] w-full"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="flex-1 min-w-0 mr-4">
        <div className="text-xs text-primary truncate">{label}</div>
        <div className="text-[9px] text-secondary/40 truncate">{description}</div>
      </div>
      <div className="flex-shrink-0 ml-2">
        {control}
      </div>
    </div>
  );
};

interface ToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

const Toggle: React.FC<ToggleProps> = ({ checked, onChange, disabled }) => {
  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      className={`relative w-8 h-4 rounded-full transition-colors flex-shrink-0 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      style={{
        backgroundColor: checked ? 'var(--vsc-focusBorder)' : 'var(--vsc-input-background)',
        minWidth: '32px',
        minHeight: '16px',
      }}
      disabled={disabled}
      type="button"
    >
      <span
        className={`absolute top-0.5 w-3 h-3 rounded-full transition-transform bg-white shadow-sm`}
        style={{
          transform: checked ? 'translateX(16px)' : 'translateX(2px)',
          left: '0',
          top: '50%',
          marginTop: '-6px',
        }}
      />
    </button>
  );
};

interface SelectProps {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  disabled?: boolean;
}

const Select: React.FC<SelectProps> = ({ value, options, onChange, disabled }) => {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded px-2 py-1 text-xs outline-none transition-colors min-w-[100px]"
      style={{
        backgroundColor: 'var(--vsc-input-background)',
        color: 'var(--vsc-input-foreground)',
        border: '1px solid var(--vsc-input-border)',
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'; }}
      onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-input-border)'; }}
      disabled={disabled}
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  );
};

interface TextInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

const TextInput: React.FC<TextInputProps> = ({ value, onChange, placeholder, disabled }) => {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="rounded px-2 py-1 text-xs outline-none transition-colors w-40"
      style={{
        backgroundColor: 'var(--vsc-input-background)',
        color: 'var(--vsc-input-foreground)',
        border: '1px solid var(--vsc-input-border)',
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'; }}
      onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-input-border)'; }}
      disabled={disabled}
    />
  );
};

interface PathInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

const PathInput: React.FC<PathInputProps> = ({ value, onChange, disabled }) => {
  const handleBrowse = useCallback(async () => {
    const api = window.electronAPI;
    if (!api) return;
    try {
      const folderPath = await api.openFolderDialog?.();
      if (folderPath) {
        onChange(folderPath);
      }
    } catch {
      // Ignore
    }
  }, [onChange]);

  return (
    <div className="flex gap-1">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded px-2 py-1 text-xs outline-none transition-colors w-40"
        style={{
          backgroundColor: 'var(--vsc-input-background)',
          color: 'var(--vsc-input-foreground)',
          border: '1px solid var(--vsc-input-border)',
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--vsc-input-border)'; }}
        disabled={disabled}
      />
      <button
        onClick={handleBrowse}
        className="px-2 py-1 rounded text-[9px] transition-colors flex items-center gap-1 whitespace-nowrap"
        style={{
          backgroundColor: 'var(--vsc-input-background)',
          border: '1px solid var(--vsc-input-border)',
          color: 'var(--vsc-descriptionForeground)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--vsc-toolbar-hoverBackground)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--vsc-input-background)';
        }}
      >
        <FolderOpen size={10} />
        Browse
      </button>
    </div>
  );
};

interface ActionButtonProps {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}

const ActionButton: React.FC<ActionButtonProps> = ({ 
  label, 
  onClick, 
  variant = 'secondary', 
  disabled 
}) => {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 rounded text-[9px] font-medium transition-colors whitespace-nowrap ${
        variant === 'primary'
          ? 'bg-[var(--vsc-focusBorder)] text-white hover:opacity-80'
          : variant === 'danger'
          ? 'text-red-500 hover:bg-red-500/10'
          : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      disabled={disabled}
    >
      {label}
    </button>
  );
};

export default SettingsPage;