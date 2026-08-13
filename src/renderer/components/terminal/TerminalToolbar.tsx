import React, { useState, useRef, useEffect } from "react";
import {
  SplitSquareHorizontal,
  Trash2,
  Eraser,
  ChevronDown,
  MoreHorizontal,
  Maximize2,
  Minimize2,
  X,
  Plus,
  RotateCw,
  Copy,
  Settings,
  Terminal,
} from "lucide-react";
import { TerminalProfile } from "../../store/terminalStore";

interface TerminalToolbarProps {
  selectedProfile: TerminalProfile;
  onProfileChange: (profile: TerminalProfile) => void;
  onNew?: () => void;
  onSplit: () => void;
  onKill: () => void;
  onClear: () => void;
  onRestart?: () => void;
  onDuplicate?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
  onRename?: () => void;
  isMaximized?: boolean;
}

const PROFILES: TerminalProfile[] = ["pwsh", "powershell", "cmd", "bash", "zsh"];
const PROFILE_LABELS: Record<TerminalProfile, string> = {
  pwsh: "PowerShell 7",
  powershell: "Windows PowerShell",
  cmd: "Command Prompt",
  bash: "Bash",
  zsh: "Zsh",
};

const PROFILE_SHORT: Record<TerminalProfile, string> = {
  pwsh: "PS7",
  powershell: "PS",
  cmd: "CMD",
  bash: "bash",
  zsh: "zsh",
};

const TerminalToolbar: React.FC<TerminalToolbarProps> = ({
  selectedProfile,
  onProfileChange,
  onNew,
  onSplit,
  onKill,
  onClear,
  onRestart,
  onDuplicate,
  onMaximize,
  onClose,
  onRename,
  isMaximized,
}) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isOverflowOpen, setIsOverflowOpen] = useState(false);
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const profileRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);

  const [shouldOpenUp, setShouldOpenUp] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setIsOverflowOpen(false);
      }
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setIsPlusMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const checkSpaceAndOpen = (
    setter: React.Dispatch<React.SetStateAction<boolean>>,
    ref: React.RefObject<HTMLDivElement>
  ) => {
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const windowHeight = window.innerHeight;
      const approxMenuHeight = 280;
      setShouldOpenUp(rect.bottom + approxMenuHeight > windowHeight);
    }
    setter(true);
  };

  const iconBtnStyle: React.CSSProperties = {
    color: "var(--vsc-description-foreground, #888888)",
  };

  const handleIconEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background, #2d2d2d)";
    e.currentTarget.style.color = "var(--vsc-foreground, #ffffff)";
  };
  const handleIconLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.backgroundColor = "transparent";
    e.currentTarget.style.color = "var(--vsc-description-foreground, #888888)";
  };

  const btnClass =
    "flex items-center justify-center p-1 rounded-sm transition-colors duration-100 leading-none disabled:opacity-40 disabled:cursor-not-allowed";

  const dropdownStyle: React.CSSProperties = {
    backgroundColor: "var(--vsc-menu-background, #252526)",
    border: "1px solid var(--vsc-menu-border, #2d2d2d)",
  };

  const menuItemStyle = (active?: boolean): React.CSSProperties => ({
    color: active
      ? "var(--vsc-menu-selection-foreground, #ffffff)"
      : "var(--vsc-menu-foreground, #cccccc)",
    backgroundColor: active ? "var(--vsc-menu-selection-background, #2d2d2d)" : "transparent",
  });

  return (
    <div
      className="flex items-center gap-0.5 px-1.5 h-[28px] flex-shrink-0 leading-none box-border overflow-visible relative z-10"
      style={{ backgroundColor: "var(--vsc-panel-background, #1e1e1e)" }}
    >
      {/* Profile Dropdown */}
      <div className="relative flex items-center h-full" ref={profileRef}>
        <button
          onClick={() => {
            if (!isProfileOpen) checkSpaceAndOpen(setIsProfileOpen, profileRef);
            else setIsProfileOpen(false);
          }}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[11px] font-mono leading-none bg-transparent transition-colors duration-100"
          style={iconBtnStyle}
          onMouseEnter={handleIconEnter}
          onMouseLeave={handleIconLeave}
        >
          <Terminal size={11} className="shrink-0" />
          <span className="font-semibold leading-none" style={{ color: "var(--vsc-accent-color, #007acc)" }}>
            {PROFILE_SHORT[selectedProfile]}
          </span>
          <span className="mx-0.5 leading-none" style={{ color: "var(--vsc-description-foreground, #808080)" }}>
            |
          </span>
          <ChevronDown size={11} className="shrink-0" style={{ color: "var(--vsc-description-foreground, #808080)" }} />
        </button>

        {isProfileOpen && (
          <div
            className={`absolute right-0 py-1 w-44 rounded shadow-lg z-50 ${shouldOpenUp ? "bottom-full mb-1" : "top-full mt-1"}`}
            style={dropdownStyle}
          >
            {PROFILES.map((profile) => (
              <button
                key={profile}
                onClick={() => {
                  onProfileChange(profile);
                  setIsProfileOpen(false);
                  setToast(`Default profile set to ${PROFILE_LABELS[profile]}`);
                }}
                className="w-full px-3 py-1 text-left text-[11px] transition-colors duration-100"
                style={menuItemStyle(selectedProfile === profile)}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background, #2d2d2d)")}
                onMouseLeave={(e) => {
                  if (selectedProfile !== profile) e.currentTarget.style.backgroundColor = "transparent";
                }}
              >
                {PROFILE_LABELS[profile]}
              </button>
            ))}
          </div>
        )}
      </div>

      <Divider />

      {/* Action Buttons */}
      <button onClick={onSplit} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title="Split Terminal (Ctrl+Shift+5)">
        <SplitSquareHorizontal size={13} className="shrink-0" />
      </button>

      {onRestart && (
        <button onClick={onRestart} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title="Restart Terminal">
          <RotateCw size={12} className="shrink-0" />
        </button>
      )}

      {onDuplicate && (
        <button onClick={onDuplicate} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title="Duplicate Terminal">
          <Copy size={12} className="shrink-0" />
        </button>
      )}

      <button onClick={onKill} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title="Kill Terminal (Del)">
        <Trash2 size={12} className="shrink-0" />
      </button>

      <button onClick={onClear} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title="Clear Terminal (Ctrl+L)">
        <Eraser size={12} className="shrink-0" />
      </button>

      <Divider />

      {/* PLUS BUTTON */}
      <div className="relative flex items-center h-full" ref={plusMenuRef}>
        <div className="flex items-center">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNew?.();
            }}
            className={btnClass}
            style={{ ...iconBtnStyle, borderRight: "1px solid var(--vsc-panel-border, #2d2d2d)" }}
            onMouseEnter={handleIconEnter}
            onMouseLeave={handleIconLeave}
            title="New Terminal (Ctrl+Shift+`)"
          >
            <Plus size={13} className="shrink-0" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (!isPlusMenuOpen) checkSpaceAndOpen(setIsPlusMenuOpen, plusMenuRef);
              else setIsPlusMenuOpen(false);
            }}
            className={`${btnClass} px-0.5`}
            style={iconBtnStyle}
            onMouseEnter={handleIconEnter}
            onMouseLeave={handleIconLeave}
          >
            <ChevronDown size={10} className="shrink-0" />
          </button>
        </div>

        {isPlusMenuOpen && (
          <div
            className={`absolute right-0 py-1 w-[280px] rounded shadow-lg z-50 ${shouldOpenUp ? "bottom-full mb-1" : "top-full mt-1"}`}
            style={{ ...dropdownStyle, boxShadow: "0 4px 12px rgba(0,0,0,0.5)" }}
          >
            <PlusItem
              label="New Terminal"
              shortcut="Ctrl+Shift+`"
              onClick={() => {
                onNew?.();
                setIsPlusMenuOpen(false);
              }}
            />
            <PlusItem
              label="Split Terminal"
              shortcut="Ctrl+Shift+5"
              onClick={() => {
                onSplit();
                setIsPlusMenuOpen(false);
              }}
            />

            <Sep />

            {PROFILES.map((profile) => (
              <PlusItem
                key={profile}
                label={PROFILE_LABELS[profile]}
                onClick={() => {
                  onProfileChange(profile);
                  onNew?.();
                  setIsPlusMenuOpen(false);
                }}
              />
            ))}

            <Sep />

            <PlusItem
              label="Configure Terminal Settings"
              onClick={() => {
                setIsPlusMenuOpen(false);
                setToast("Opening terminal settings...");
              }}
            />
            <PlusItem
              label="Select Default Profile"
              onClick={() => {
                setIsPlusMenuOpen(false);
                setIsProfileOpen(true);
              }}
            />
          </div>
        )}
      </div>

      <Divider />

      {/* Overflow Menu */}
      <div className="relative flex items-center h-full" ref={overflowRef}>
        <button
          onClick={() => {
            if (!isOverflowOpen) checkSpaceAndOpen(setIsOverflowOpen, overflowRef);
            else setIsOverflowOpen(false);
          }}
          className={btnClass}
          style={iconBtnStyle}
          onMouseEnter={handleIconEnter}
          onMouseLeave={handleIconLeave}
          title="More Actions"
        >
          <MoreHorizontal size={13} className="shrink-0" />
        </button>

        {isOverflowOpen && (
          <div
            className={`absolute right-0 py-1 w-44 rounded shadow-lg z-50 ${shouldOpenUp ? "bottom-full mb-1" : "top-full mt-1"}`}
            style={dropdownStyle}
          >
            <PlusItem label="Clear Terminal" onClick={() => { onClear(); setIsOverflowOpen(false); }} small />
            <PlusItem label="Kill Terminal" onClick={() => { onKill(); setIsOverflowOpen(false); }} small />
            <PlusItem label="Split Terminal" onClick={() => { onSplit(); setIsOverflowOpen(false); }} small />
            {onRestart && (
              <PlusItem label="Restart Terminal" onClick={() => { onRestart(); setIsOverflowOpen(false); }} small />
            )}
            {onDuplicate && (
              <PlusItem label="Duplicate Terminal" onClick={() => { onDuplicate(); setIsOverflowOpen(false); }} small />
            )}
            <Sep />
            <PlusItem label="Rename..." onClick={() => { onRename?.(); setIsOverflowOpen(false); }} small />
          </div>
        )}
      </div>

      <Divider />

      {/* Panel Controls */}
      {onMaximize && (
        <button onClick={onMaximize} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title={isMaximized ? "Restore Panel" : "Maximize Panel"}>
          {isMaximized ? <Minimize2 size={12} className="shrink-0" /> : <Maximize2 size={12} className="shrink-0" />}
        </button>
      )}

      {onClose && (
        <button onClick={onClose} className={btnClass} style={iconBtnStyle} onMouseEnter={handleIconEnter} onMouseLeave={handleIconLeave} title="Close Panel">
          <X size={12} className="shrink-0" />
        </button>
      )}

      {toast && (
        <div
          className="absolute top-[32px] right-2 px-3 py-1.5 rounded shadow-lg text-[11px] z-50"
          style={{
            backgroundColor: "var(--vsc-menu-background, #252526)",
            border: "1px solid var(--vsc-menu-border, #2d2d2d)",
            color: "var(--vsc-menu-foreground, #cccccc)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const Divider: React.FC = () => (
  <div className="w-px h-4 shrink-0" style={{ backgroundColor: "var(--vsc-panel-border, #2d2d2d)" }} />
);

const Sep: React.FC = () => (
  <div className="my-1" style={{ borderTop: "1px solid var(--vsc-menu-separator-background, #2d2d2d)" }} />
);

const PlusItem: React.FC<{ label: string; shortcut?: string; onClick: () => void; small?: boolean }> = ({
  label,
  shortcut,
  onClick,
  small,
}) => (
  <button
    onClick={onClick}
    className={`w-full text-left flex items-center justify-between transition-colors ${
      small ? "px-3 py-1 text-[11px]" : "px-4 py-1.5 text-[13px]"
    }`}
    style={{ color: "var(--vsc-menu-foreground, #cccccc)" }}
    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background, #2d2d2d)")}
    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
  >
    <span>{label}</span>
    {shortcut && (
      <span className="text-[11px]" style={{ color: "var(--vsc-description-foreground, #808080)" }}>
        {shortcut}
      </span>
    )}
  </button>
);

export default TerminalToolbar;