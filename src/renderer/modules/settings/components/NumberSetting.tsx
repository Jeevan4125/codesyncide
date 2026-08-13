import React from "react";

interface NumberSettingProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}

const NumberSetting: React.FC<NumberSettingProps> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
}) => {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const next = e.target.value === "" ? 0 : Number(e.target.value);
        if (Number.isNaN(next)) return;
        let clamped = next;
        if (typeof min === "number") clamped = Math.max(min, clamped);
        if (typeof max === "number") clamped = Math.min(max, clamped);
        onChange(clamped);
      }}
      className="w-24 px-2.5 py-1.5 border rounded-[2px] text-[13px] outline-none transition-colors duration-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      style={{
        backgroundColor: "var(--vsc-input-background)",
        borderColor: "var(--vsc-input-border)",
        color: "var(--vsc-input-foreground)",
      }}
      onFocus={(e) => (e.currentTarget.style.borderColor = "var(--vsc-input-focus-border)")}
      onBlur={(e) => (e.currentTarget.style.borderColor = "var(--vsc-input-border)")}
    />
  );
};

export default NumberSetting;