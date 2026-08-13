import React from "react";
import { RotateCcw } from "lucide-react";
import { SettingDefinition } from "../schema/settingsSchema";
import { SettingsStore, SettingValue } from "../store/SettingsStore";
import { useSettingValue } from "../store/useSettingsStore";
import ToggleSetting from "./ToggleSetting";
import DropdownSetting from "./DropdownSetting";
import NumberSetting from "./NumberSetting";
import TextSetting from "./TextSetting";

interface SettingItemProps {
  definition: SettingDefinition;
  highlightQuery?: string;
}

function highlight(text: string, query?: string) {
  if (!query || !query.trim()) return text;
  const idx = text.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + query.trim().length);
  const after = text.slice(idx + query.trim().length);
  return (
    <>
      {before}
      <mark
        className="rounded-sm px-0.5"
        style={{ backgroundColor: "var(--vsc-accent-color)", color: "var(--vsc-button-foreground)", opacity: 0.85 }}
      >
        {match}
      </mark>
      {after}
    </>
  );
}

const SettingItem: React.FC<SettingItemProps> = ({
  definition,
  highlightQuery,
}) => {
  const value = useSettingValue(definition.id) as SettingValue;
  const modified = SettingsStore.isModified(definition.id);

  const handleChange = (next: SettingValue) => {
    SettingsStore.set(definition.id, next, "user");
  };

  const handleReset = () => {
    SettingsStore.reset(definition.id);
  };

  return (
    <div
      id={`setting-${definition.id}`}
      className="group relative px-4 py-3 rounded-[3px] transition-colors duration-100 border-t"
      style={{ borderColor: "var(--vsc-side-bar-border)" }}
      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)")}
      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
    >
      {modified && (
        <span
          className="absolute left-[6px] top-4 bottom-4 w-[2px] rounded-full"
          style={{ backgroundColor: "var(--vsc-accent-color)" }}
          title="Modified"
        />
      )}

      <div className="flex items-start justify-between gap-4 mb-1.5">
        <div className="flex items-center gap-2">
          <h4 className="text-[13px] font-semibold" style={{ color: "var(--vsc-foreground)" }}>
            {highlight(definition.label, highlightQuery)}
          </h4>
          {modified && (
            <button
              onClick={handleReset}
              title="Reset Setting"
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded transition-all duration-100"
              style={{ color: "var(--vsc-description-foreground)" }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)";
                e.currentTarget.style.color = "var(--vsc-foreground)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
                e.currentTarget.style.color = "var(--vsc-description-foreground)";
              }}
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
        <span
          className="text-[11px] flex-shrink-0 font-mono"
          style={{ color: "var(--vsc-description-foreground)" }}
        >
          {definition.id}
        </span>
      </div>

      <p
        className="text-[12.5px] leading-relaxed mb-2.5 max-w-2xl"
        style={{ color: "var(--vsc-description-foreground)" }}
      >
        {highlight(definition.description, highlightQuery)}
      </p>

      <div>
        {definition.type === "boolean" && (
          <ToggleSetting
            checked={Boolean(value)}
            onChange={(v) => handleChange(v)}
            label={value ? "Enabled" : "Disabled"}
            id={`setting-input-${definition.id}`}
          />
        )}

        {definition.type === "enum" && (
          <DropdownSetting
            value={String(value)}
            options={definition.options ?? []}
            onChange={(v) => handleChange(v)}
          />
        )}

        {definition.type === "number" && (
          <NumberSetting
            value={Number(value)}
            min={definition.min}
            max={definition.max}
            step={definition.step}
            onChange={(v) => handleChange(v)}
          />
        )}

        {definition.type === "string" && (
          <TextSetting value={String(value)} onChange={(v) => handleChange(v)} />
        )}
      </div>
    </div>
  );
};

export default SettingItem;