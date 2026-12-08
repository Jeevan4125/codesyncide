import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useTerminalStore } from '../../store/terminalStore';

const DebugPanel: React.FC = () => {
  const activeTerminalId = useTerminalStore((state) => state.activeTerminalId);
  const [output, setOutput] = useState('');
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOutput('');
    const remove = window.electronAPI?.terminal?.onData((terminalId, data) => {
      if (terminalId === activeTerminalId) setOutput((current) => (current + data).slice(-200000));
    });
    return () => remove?.();
  }, [activeTerminalId]);

  useEffect(() => {
    const handleExtensionOutput = (event: Event) => {
      const { extensionId, message } = (event as CustomEvent<{
        extensionId: string;
        message: string;
      }>).detail;
      setOutput((current) =>
        `${current}${current ? '\n' : ''}[${extensionId}] ${message}`.slice(-200000),
      );
    };
    window.addEventListener('c2x-extension-debug-output', handleExtensionOutput);
    return () => window.removeEventListener('c2x-extension-debug-output', handleExtensionOutput);
  }, []);

  useEffect(() => {
    outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight });
  }, [output]);

  return (
    <div className="h-full flex flex-col bg-[var(--vsc-panel-background)]">
      <div className="h-7 flex items-center justify-end px-2 border-b border-[var(--vsc-panel-border)]">
        <button onClick={() => setOutput('')} title="Clear debug console" className="p-1 rounded hover:bg-[var(--vsc-list-hoverBackground)]"><Trash2 size={12} /></button>
      </div>
      <div ref={outputRef} className="flex-1 p-3 font-mono text-xs text-[var(--vsc-foreground)]/80 overflow-y-auto whitespace-pre-wrap">
        {output || <span className="opacity-60">Debug Console is ready. Start a run or attach a debugger.</span>}
      </div>
    </div>
  );
};

export default DebugPanel;