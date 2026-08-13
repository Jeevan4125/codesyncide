import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Terminal } from 'lucide-react';
import { TerminalProfile, useTerminalStore } from '../../store/terminalStore';

interface TerminalProfileSelectorProps {
  onSelect: (profile: TerminalProfile) => void;
}

const AVAILABLE_PROFILES: { id: TerminalProfile; label: string; icon?: React.ReactNode }[] = [
  { id: 'pwsh', label: 'PowerShell 7' },
  { id: 'powershell', label: 'Windows PowerShell' },
  { id: 'cmd', label: 'Command Prompt' },
  { id: 'bash', label: 'Bash' },
  { id: 'zsh', label: 'Zsh' },
];

const TerminalProfileSelector: React.FC<TerminalProfileSelectorProps> = ({ onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { selectedProfile, setSelectedProfile } = useTerminalStore();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentProfile = AVAILABLE_PROFILES.find(p => p.id === selectedProfile) || AVAILABLE_PROFILES[0];

  const handleSelect = (profile: TerminalProfile) => {
    setSelectedProfile(profile);
    onSelect(profile);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-1 rounded text-[11px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
        style={{ color: "var(--vsc-foreground)" }}
      >
        <Terminal size={12} />
        <span>{currentProfile.label}</span>
        <ChevronDown size={10} />
      </button>

      {isOpen && (
        <div
          className="absolute top-full left-0 mt-0.5 py-1 w-48 rounded shadow-lg z-50"
          style={{
            backgroundColor: "var(--vsc-menu-background)",
            border: "1px solid var(--vsc-menu-border)",
          }}
        >
          {AVAILABLE_PROFILES.map((profile) => (
            <button
              key={profile.id}
              onClick={() => handleSelect(profile.id)}
              className={`w-full px-3 py-1.5 text-left text-[11px] transition-colors duration-100 hover:bg-[var(--vsc-menu-selection-background)] ${
                selectedProfile === profile.id ? 'bg-[var(--vsc-menu-selection-background)]' : ''
              }`}
              style={{
                color: selectedProfile === profile.id
                  ? "var(--vsc-menu-selection-foreground)"
                  : "var(--vsc-menu-foreground)",
              }}
            >
              {profile.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default TerminalProfileSelector;