import React from "react";

interface TextSettingProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const TextSetting: React.FC<TextSettingProps> = ({
  value,
  onChange,
  placeholder,
}) => {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full max-w-md px-2.5 py-1.5 border rounded-[2px] text-[13px] outline-none transition-colors duration-100"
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

export default TextSetting;