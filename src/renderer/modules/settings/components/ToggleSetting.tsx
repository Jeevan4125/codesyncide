import React from "react";
import { Check } from "lucide-react";

interface ToggleSettingProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  id?: string;
}

const ToggleSetting: React.FC<ToggleSettingProps> = ({
  checked,
  onChange,
  label,
  id,
}) => {
  return (
    <label
      htmlFor={id}
      className="inline-flex items-center gap-2 cursor-pointer select-none group"
    >
      <span
        role="checkbox"
        aria-checked={checked}
        id={id}
        tabIndex={0}
        onClick={() => onChange(!checked)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            onChange(!checked);
          }
        }}
        className="flex items-center justify-center w-4 h-4 rounded-[3px] border transition-colors duration-100 flex-shrink-0"
        style={{
          backgroundColor: checked ? "var(--vsc-accent-color)" : "var(--vsc-input-background)",
          borderColor: checked ? "var(--vsc-accent-color)" : "var(--vsc-input-border)",
        }}
      >
        {checked && (
          <Check size={12} strokeWidth={3} style={{ color: "var(--vsc-editor-background)" }} />
        )}
      </span>
      {label && (
        <span className="text-[13px]" style={{ color: "var(--vsc-foreground)" }}>
          {label}
        </span>
      )}
    </label>
  );
};

export default ToggleSetting;