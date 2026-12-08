import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Settings } from 'lucide-react';
import { useTerminalStore } from '../../store/terminalStore';

interface TerminalSettingsProps {
  onClose: () => void;
}

const TerminalSettings: React.FC<TerminalSettingsProps> = ({ onClose }) => {
  const { settings, updateSettings } = useTerminalStore();
  const [localSettings, setLocalSettings] = useState(settings);

  const handleChange = <K extends keyof typeof settings>(
    key: K,
    value: typeof settings[K]
  ) => {
    setLocalSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    updateSettings(localSettings);
    onClose();
  };

  const fontFamilies = [
    '"Cascadia Mono", "Cascadia Code", Consolas, monospace',
    '"Cascadia Mono", monospace',
    '"Cascadia Code", monospace',
    'Consolas, "Courier New", monospace',
    'Fira Code, "Fira Code Retina", monospace',
    'JetBrains Mono, monospace',
    'Source Code Pro, monospace',
    'Menlo, monospace',
    'Monaco, monospace',
  ];

  const themes = [
    'CodeSync Dark',
    'VS Code Dark+',
    'One Dark',
    'Dracula',
    'Monokai',
    'GitHub Dark',
    'Light',
  ];

  const scrollbackOptions = [1000, 5000, 10000, 20000, 50000];

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="terminal-settings-title"
        className="flex w-[min(500px,calc(100vw-32px))] max-h-[calc(100dvh-32px)] min-h-0 flex-col overflow-hidden rounded-lg shadow-xl"
        style={{
          backgroundColor: "var(--vsc-panel-background)",
          border: "1px solid var(--vsc-panel-border)",
        }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--vsc-panel-border)" }}
        >
          <div className="flex items-center gap-2">
            <Settings size={16} style={{ color: "var(--vsc-foreground)" }} />
            <span id="terminal-settings-title" style={{ color: "var(--vsc-foreground)" }} className="text-sm font-medium">
              Terminal Settings
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          >
            <X size={16} style={{ color: "var(--vsc-description-foreground)" }} />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {/* Font Family */}
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--vsc-foreground)" }}>
                Font Family
              </label>
              <select
                value={localSettings.fontFamily}
                onChange={(e) => handleChange('fontFamily', e.target.value)}
                className="w-full px-2 py-1.5 rounded text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  color: "var(--vsc-input-foreground)",
                  border: "1px solid var(--vsc-input-border)",
                }}
              >
                {fontFamilies.map((font) => (
                  <option key={font} value={font}>{font}</option>
                ))}
              </select>
            </div>

            {/* Font Size */}
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--vsc-foreground)" }}>
                Font Size
              </label>
              <input
                type="number"
                value={localSettings.fontSize}
                onChange={(e) => handleChange('fontSize', Math.max(8, Math.min(24, parseInt(e.target.value) || 13)))}
                className="w-20 px-2 py-1.5 rounded text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  color: "var(--vsc-input-foreground)",
                  border: "1px solid var(--vsc-input-border)",
                }}
                min={8}
                max={24}
              />
            </div>

            {/* Line Height */}
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--vsc-foreground)" }}>
                Line Height
              </label>
              <input
                type="number"
                value={localSettings.lineHeight}
                onChange={(e) => handleChange('lineHeight', Math.max(1, Math.min(2.5, parseFloat(e.target.value) || 1.5)))}
                className="w-20 px-2 py-1.5 rounded text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  color: "var(--vsc-input-foreground)",
                  border: "1px solid var(--vsc-input-border)",
                }}
                min={1}
                max={2.5}
                step={0.1}
              />
            </div>

            <div
              className="rounded px-2 py-1.5 text-[11px]"
              style={{
                backgroundColor: "var(--vsc-input-background)",
                color: "var(--vsc-input-foreground)",
                border: "1px solid var(--vsc-input-border)",
              }}
            >
              <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--vsc-foreground)" }}>
                Cursor
              </label>
              <span>Steady vertical bar (non-blinking)</span>
            </div>

            {/* Scrollback */}
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--vsc-foreground)" }}>
                Scrollback
              </label>
              <select
                value={localSettings.scrollback}
                onChange={(e) => handleChange('scrollback', parseInt(e.target.value))}
                className="w-full px-2 py-1.5 rounded text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  color: "var(--vsc-input-foreground)",
                  border: "1px solid var(--vsc-input-border)",
                }}
              >
                {scrollbackOptions.map((value) => (
                  <option key={value} value={value}>{value.toLocaleString()} lines</option>
                ))}
              </select>
            </div>

            {/* Theme */}
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--vsc-foreground)" }}>
                Theme
              </label>
              <select
                value={localSettings.theme}
                onChange={(e) => handleChange('theme', e.target.value)}
                className="w-full px-2 py-1.5 rounded text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  color: "var(--vsc-input-foreground)",
                  border: "1px solid var(--vsc-input-border)",
                }}
              >
                {themes.map((theme) => (
                  <option key={theme} value={theme}>{theme}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t" style={{ borderColor: "var(--vsc-panel-border)" }}>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded text-[11px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
              style={{ color: "var(--vsc-description-foreground)" }}
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-1.5 rounded text-[11px] font-medium transition-colors duration-100"
              style={{
                backgroundColor: "var(--vsc-accent-color)",
                color: "#ffffff",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.opacity = "0.85";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.opacity = "1";
              }}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default TerminalSettings;