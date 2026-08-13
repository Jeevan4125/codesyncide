import React, { useState } from "react";
import { X, Palette } from "lucide-react";
import { ThemeService } from "../services/ThemeService";
import type { CustomThemeInput } from "../types";

interface CustomThemeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULTS: CustomThemeInput = {
  name: "",
  primaryColor: "#d4d4d4",
  accentColor: "#007acc",
  background: "#3c3c3c",
  foreground: "#d4d4d4",
  sidebarColor: "#252526",
  editorBackground: "#1e1e1e",
  statusBarColor: "#007acc",
  activityBarColor: "#333333",
  buttonColor: "#0e639c",
};

const FIELDS: { key: keyof CustomThemeInput; label: string; type: "text" | "color" }[] = [
  { key: "name", label: "Theme Name", type: "text" },
  { key: "primaryColor", label: "Primary Color", type: "color" },
  { key: "accentColor", label: "Accent Color", type: "color" },
  { key: "background", label: "Background", type: "color" },
  { key: "foreground", label: "Foreground", type: "color" },
  { key: "sidebarColor", label: "Sidebar Color", type: "color" },
  { key: "editorBackground", label: "Editor Background", type: "color" },
  { key: "statusBarColor", label: "Status Bar", type: "color" },
  { key: "activityBarColor", label: "Activity Bar", type: "color" },
  { key: "buttonColor", label: "Button Color", type: "color" },
];

const CustomThemeModal: React.FC<CustomThemeModalProps> = ({ isOpen, onClose }) => {
  const [values, setValues] = useState<CustomThemeInput>(DEFAULTS);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const update = (key: keyof CustomThemeInput, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!values.name.trim()) {
      setError("Give your theme a name before saving.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await ThemeService.createCustomTheme(values);
      setValues(DEFAULTS);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2100] flex items-center justify-center bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-[420px] max-w-[92vw] rounded-md shadow-2xl overflow-hidden flex flex-col border"
        style={{
          background: "var(--vsc-quick-input-background)",
          borderColor: "var(--vsc-quick-input-border)",
          color: "var(--vsc-quick-input-foreground)",
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-3 border-b"
          style={{ borderColor: "var(--vsc-quick-input-border)" }}
        >
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <Palette size={15} />
            Create Custom Theme
          </div>
          <button onClick={onClose} className="opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>

        <div className="px-4 py-3 flex flex-col gap-2.5 max-h-[60vh] overflow-y-auto">
          {FIELDS.map((field) => (
            <label key={field.key} className="flex items-center justify-between gap-3 text-[12px]">
              <span className="opacity-80">{field.label}</span>
              {field.type === "color" ? (
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    value={values[field.key]}
                    onChange={(e) => update(field.key, e.target.value)}
                    className="w-8 h-6 rounded border cursor-pointer bg-transparent"
                    style={{ borderColor: "var(--vsc-quick-input-border)" }}
                  />
                  <input
                    type="text"
                    value={values[field.key]}
                    onChange={(e) => update(field.key, e.target.value)}
                    className="w-[84px] text-[11px] px-1.5 py-1 rounded border bg-transparent outline-none"
                    style={{ borderColor: "var(--vsc-quick-input-border)" }}
                  />
                </span>
              ) : (
                <input
                  type="text"
                  value={values[field.key]}
                  onChange={(e) => update(field.key, e.target.value)}
                  placeholder="My Custom Theme"
                  className="w-[180px] text-[12px] px-2 py-1 rounded border bg-transparent outline-none"
                  style={{ borderColor: "var(--vsc-quick-input-border)" }}
                />
              )}
            </label>
          ))}
        </div>

        {error && <div className="px-4 pb-1 text-[12px] text-[var(--vsc-error-foreground,#f14c4c)]">{error}</div>}

        <div
          className="flex items-center justify-end gap-2 px-4 py-3 border-t"
          style={{ borderColor: "var(--vsc-quick-input-border)" }}
        >
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-[12px] rounded"
            style={{
              background: "var(--vsc-button-secondary-background)",
              color: "var(--vsc-button-secondary-foreground)",
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-3 py-1.5 text-[12px] rounded disabled:opacity-60"
            style={{
              background: "var(--vsc-button-background)",
              color: "var(--vsc-button-foreground)",
            }}
          >
            {saving ? "Saving..." : "Save as Custom Theme"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CustomThemeModal;
