import React from 'react';
import { TerminalStatus as StatusType } from '../../store/terminalStore';

interface TerminalStatusProps {
  status: StatusType;
  pid?: number;
  cwd?: string;
}

const STATUS_LABELS: Record<StatusType, string> = {
  running: 'Running',
  exited: 'Exited',
  starting: 'Starting',
  stopping: 'Stopping',
  error: 'Error',
};

const STATUS_COLORS: Record<StatusType, string> = {
  running: 'var(--vsc-terminal-green, #4caf50)',
  exited: 'var(--vsc-terminal-red, #f44336)',
  starting: 'var(--vsc-terminal-yellow, #ff9800)',
  stopping: 'var(--vsc-terminal-yellow, #ff9800)',
  error: 'var(--vsc-terminal-red, #f44336)',
};

const TerminalStatus: React.FC<TerminalStatusProps> = ({ status, pid, cwd }) => {
  const color = STATUS_COLORS[status] || 'var(--vsc-description-foreground)';
  const label = STATUS_LABELS[status] || status;

  return (
    <div className="flex items-center gap-3 text-[10px] px-2 py-1 rounded bg-[var(--vsc-menu-background)]/50">
      <div className="flex items-center gap-1.5">
        <span 
          className="w-1.5 h-1.5 rounded-full animate-pulse"
          style={{ backgroundColor: color }}
        />
        <span style={{ color: "var(--vsc-description-foreground)" }}>
          {label}
        </span>
      </div>
      {pid && (
        <span style={{ color: "var(--vsc-description-foreground)" }}>
          PID: {pid}
        </span>
      )}
      {cwd && (
        <span 
          className="max-w-[150px] truncate"
          style={{ color: "var(--vsc-description-foreground)" }}
          title={cwd}
        >
          {cwd}
        </span>
      )}
    </div>
  );
};

export default TerminalStatus;