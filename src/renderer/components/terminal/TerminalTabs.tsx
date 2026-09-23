import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Plus, Terminal, ChevronDown, Pin, MoreHorizontal } from 'lucide-react';
import { TerminalSession, TerminalStatus, TerminalProfile, useTerminalStore } from '../../store/terminalStore';

interface TerminalTabsProps {
  terminals: TerminalSession[];
  activeTerminalId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: (profile?: string) => void;
  onRename: (id: string, title: string) => void;
  onContextMenu: (e: React.MouseEvent, terminal: TerminalSession) => void;
}

const STATUS_COLORS: Record<TerminalStatus, string> = {
  running: 'var(--vsc-terminal-green, #4caf50)',
  exited: 'var(--vsc-terminal-red, #f44336)',
  starting: 'var(--vsc-terminal-yellow, #ff9800)',
  stopping: 'var(--vsc-terminal-yellow, #ff9800)',
  error: 'var(--vsc-terminal-red, #f44336)',
};

const TerminalTabs: React.FC<TerminalTabsProps> = ({
  terminals,
  activeTerminalId,
  onSelect,
  onClose,
  onNew,
  onRename,
  onContextMenu,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [showNewMenu, setShowNewMenu] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const newMenuRef = useRef<HTMLDivElement>(null);

  const { selectedProfile, setSelectedProfile } = useTerminalStore();
  const [availableProfiles, setAvailableProfiles] = useState<Array<{ id: TerminalProfile; label: string }>>([
    { id: 'pwsh', label: 'PowerShell 7' },
    { id: 'powershell', label: 'Windows PowerShell' },
    { id: 'cmd', label: 'Command Prompt' },
    { id: 'bash', label: 'Git Bash' },
    { id: 'zsh', label: 'Zsh' },
  ]);

  useEffect(() => {
    if (renamingId && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [renamingId]);

  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.terminal?.listShells) return;

    api.terminal.listShells().then((result: any) => {
      if (!result?.success || !Array.isArray(result.shells)) return;
      const normalized = result.shells.map((shell: any) => {
        const profile = String(shell.profile || 'cmd');
        const labelMap: Record<string, string> = {
          pwsh: 'PowerShell 7',
          powershell: 'Windows PowerShell',
          cmd: 'Command Prompt',
          bash: 'Git Bash',
          zsh: 'Zsh',
        };
        return { id: profile as TerminalProfile, label: labelMap[profile] || profile };
      });
      if (normalized.length > 0) {
        setAvailableProfiles(normalized);
      }
    }).catch(() => {
      // keep the built-in fallback list when shell detection is unavailable
    });
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setShowNewMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const startRename = useCallback((terminal: TerminalSession) => {
    setRenamingId(terminal.id);
    setDraftTitle(terminal.title);
  }, []);

  const commitRename = useCallback(() => {
    if (renamingId) {
      onRename(renamingId, draftTitle);
    }
    setRenamingId(null);
  }, [renamingId, draftTitle, onRename]);

  const cancelRename = useCallback(() => {
    setRenamingId(null);
  }, []);

  const getStatusColor = (status: TerminalStatus) => STATUS_COLORS[status] || 'var(--vsc-description-foreground)';

  return (
    <div 
      ref={tabsContainerRef}
      className="flex items-center h-[32px] bg-[var(--vsc-panel-background)] select-none flex-1 overflow-hidden"
    >
      <div className="flex items-center h-full overflow-x-auto scrollbar-none flex-1">
        {terminals.map((terminal) => {
          const isActive = terminal.id === activeTerminalId;
          const isRenaming = renamingId === terminal.id;
          const statusColor = getStatusColor(terminal.status);
          
          return (
            <div
              key={terminal.id}
              onClick={() => onSelect(terminal.id)}
              onDoubleClick={() => startRename(terminal)}
              onContextMenu={(e) => onContextMenu(e, terminal)}
              className={`
                group relative flex items-center h-full px-2.5 text-[11px] cursor-pointer
                transition-colors duration-100 whitespace-nowrap gap-1.5
                ${isActive 
                  ? "text-[var(--vsc-foreground)] bg-[var(--vsc-menu-selection-background)]" 
                  : "text-[var(--vsc-description-foreground)] hover:text-[var(--vsc-foreground)] hover:bg-[var(--vsc-menu-background)]"
                }
                ${terminal.status === 'exited' ? 'opacity-50' : ''}
              `}
              style={{
                borderBottom: isActive ? "1px solid var(--vsc-accent-color)" : "1px solid transparent"
              }}
            >
              {/* Status indicator */}
              <span 
                className="flex-shrink-0 w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: statusColor }}
              />
              
              {/* Terminal icon */}
              <Terminal size={12} className="flex-shrink-0" />
              
              {isRenaming ? (
                <input
                  ref={inputRef}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") cancelRename();
                  }}
                  className="bg-[var(--vsc-input-background)] border border-[var(--vsc-accent-color)] rounded px-1 text-[11px] text-[var(--vsc-foreground)] outline-none"
                />
              ) : (
                <span className="truncate max-w-[150px]">{terminal.title}</span>
              )}
              
              {!isRenaming && (
                <>
                  {/* CWD indicator */}
                  {terminal.currentPath && (
                    <span className="text-[9px] opacity-50 truncate max-w-[80px]">
                      {terminal.currentPath.split(/[\\/]/).pop()}
                    </span>
                  )}
                  
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose(terminal.id);
                    }}
                    className={`
                      p-0.5 rounded-sm transition-opacity duration-100
                      ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}
                      hover:bg-[var(--vsc-menu-selection-background)]
                    `}
                  >
                    <X size={10} className="text-[var(--vsc-description-foreground)] hover:text-[var(--vsc-foreground)]" />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
      
      {/* New Terminal button with dropdown */}
      <div className="flex items-center h-full flex-shrink-0 relative" ref={newMenuRef}>
        <button
          onClick={() => onNew()}
          className="flex items-center justify-center h-full px-2 hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          title="New Terminal"
        >
          <Plus size={14} className="text-[var(--vsc-description-foreground)] hover:text-[var(--vsc-foreground)]" />
        </button>
        <button
          onClick={() => setShowNewMenu(!showNewMenu)}
          className="flex items-center justify-center h-full px-1 hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
        >
          <ChevronDown size={10} className="text-[var(--vsc-description-foreground)]" />
        </button>
        
        {showNewMenu && (
          <div 
            className="absolute right-0 top-full mt-0.5 py-1 w-48 rounded shadow-lg z-50"
            style={{
              backgroundColor: "var(--vsc-menu-background)",
              border: "1px solid var(--vsc-menu-border)",
            }}
          >
            {availableProfiles.map((profile) => (
              <button
                key={profile.id}
                onClick={() => {
                  setSelectedProfile(profile.id as any);
                  onNew(profile.id);
                  setShowNewMenu(false);
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] transition-colors duration-100 hover:bg-[var(--vsc-menu-selection-background)]"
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
    </div>
  );
};

export default TerminalTabs;