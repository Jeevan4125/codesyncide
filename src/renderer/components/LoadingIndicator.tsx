import React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export type LoadingIndicatorStatus = 'idle' | 'loading' | 'success' | 'error';

interface LoadingIndicatorProps {
  message: string;
  status: LoadingIndicatorStatus;
  progress?: number | null;
  className?: string;
  compact?: boolean;
}

const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  message,
  status,
  progress,
  className = '',
  compact = false,
}) => {
  const visible = status !== 'idle' && Boolean(message);
  const boundedProgress = progress == null ? null : Math.max(0, Math.min(100, progress));
  const icon = status === 'loading'
    ? <Loader2 aria-hidden="true" className="shrink-0 animate-spin" style={{ color: 'var(--vsc-accent-color,#007acc)' }} size={compact ? 12 : 14} />
    : status === 'success'
      ? <CheckCircle2 aria-hidden="true" className="loading-state-icon shrink-0" style={{ color: 'var(--vsc-terminal-green,#4caf50)' }} size={compact ? 12 : 14} />
      : <AlertCircle aria-hidden="true" className="loading-state-icon shrink-0" style={{ color: 'var(--vsc-terminal-red,#f44336)' }} size={compact ? 12 : 14} />;

  return (
    <div
      role={visible ? 'status' : undefined}
      aria-live="polite"
      aria-busy={status === 'loading'}
      aria-hidden={!visible}
      className={`min-h-7 overflow-hidden transition-opacity duration-200 ease-out ${
        visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      } ${className}`}
    >
      <div className={`flex min-h-7 items-center gap-2 text-[10px] text-[var(--vsc-foreground,var(--vsc-editor-foreground,#cccccc))] ${compact ? 'px-2' : 'px-3 py-1.5'}`}>
        {icon}
        <span className="min-w-0 flex-1 truncate">{message}</span>
      </div>
      {status === 'loading' && boundedProgress !== null && (
        <div
          className="h-0.5 w-full overflow-hidden bg-[var(--vsc-panel-border,#3c3c3c)]"
          role="progressbar"
          aria-label={message}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={boundedProgress}
        >
          <div
            className="h-full transition-[width] duration-200 ease-out"
            style={{ width: `${boundedProgress}%`, backgroundColor: 'var(--vsc-accent-color,#007acc)' }}
          />
        </div>
      )}
      {status === 'loading' && boundedProgress === null && (
        <div className="h-0.5 w-full overflow-hidden bg-[var(--vsc-panel-border,#3c3c3c)]">
          <div className="loading-indeterminate h-full w-1/3" style={{ backgroundColor: 'var(--vsc-accent-color,#007acc)' }} />
        </div>
      )}
    </div>
  );
};

export default LoadingIndicator;
