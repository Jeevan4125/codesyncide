import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import { SettingOption } from "../schema/settingsSchema";

interface DropdownSettingProps {
  value: string;
  options: SettingOption[];
  onChange: (value: string) => void;
}

const DropdownSetting: React.FC<DropdownSettingProps> = ({
  value,
  options,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block min-w-[220px]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 border rounded-[2px] text-[13px] focus:outline-none transition-colors duration-100"
        style={{
          backgroundColor: "var(--vsc-input-background)",
          borderColor: "var(--vsc-input-border)",
          color: "var(--vsc-input-foreground)",
        }}
        onFocus={(e) => (e.currentTarget.style.borderColor = "var(--vsc-input-focus-border)")}
        onBlur={(e) => (e.currentTarget.style.borderColor = "var(--vsc-input-border)")}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown size={14} className="flex-shrink-0" style={{ color: "var(--vsc-description-foreground)" }} />
      </button>

      {open && (
        <div
          className="absolute z-50 mt-1 w-full max-h-64 overflow-y-auto border rounded-[2px] shadow-2xl scrollbar-thin"
          style={{ backgroundColor: "var(--vsc-menu-background)", borderColor: "var(--vsc-menu-border)" }}
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[13px] text-left transition-colors duration-75"
              style={{
                color: opt.value === value ? "var(--vsc-menu-selection-foreground)" : "var(--vsc-menu-foreground)",
                backgroundColor: opt.value === value ? "var(--vsc-menu-selection-background)" : "transparent",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)")}
              onMouseLeave={(e) => {
                if (opt.value !== value) e.currentTarget.style.backgroundColor = "transparent";
              }}
            >
              <span className="w-3.5 flex-shrink-0">
                {opt.value === value && <Check size={12} />}
              </span>
              <span className="truncate">{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default DropdownSetting;