import React from 'react';
import TerminalView from './TerminalView';
import { TerminalSession } from '../../store/terminalStore';

interface TerminalPaneProps {
  session: TerminalSession;
  isActive: boolean;
  onSelect: () => void;
  onRename: () => void;
  onKill: () => void;
  onSplit: () => void;
  onRestart: () => void;
  onDuplicate: () => void;
}

const TerminalPane: React.FC<TerminalPaneProps> = ({
  session,
  isActive,
  onSelect,
  onRename,
  onKill,
  onSplit,
  onRestart,
  onDuplicate,
}) => {
  return (
    <div
      className={`flex-1 min-h-0 min-w-0 ${
        isActive ? 'ring-1 ring-[var(--vsc-accent-color)]' : ''
      }`}
      onClick={onSelect}
    >
      <TerminalView
        session={session}
        onRename={onRename}
        onKill={onKill}
        onSplit={onSplit}
        onRestart={onRestart}
        onDuplicate={onDuplicate}
      />
    </div>
  );
};

export default TerminalPane;