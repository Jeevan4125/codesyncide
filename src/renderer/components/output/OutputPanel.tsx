import React, { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTerminalStore } from "../../store/terminalStore";

const ANSI_ESCAPE_SEQUENCE =
  /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007]*(?:\u0007|\u001b\\)|[@-_])/g;

function formatOutput(value: string): string {
  return value
    .replace(ANSI_ESCAPE_SEQUENCE, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

const OutputPanel: React.FC = () => {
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
    const handleOutputMessage = (event: Event) => {
      const { message } = (event as CustomEvent<{ message: string }>).detail;
      const timestamp = new Date().toLocaleTimeString();
      setOutput((current) =>
        `${current}${current ? '\n' : ''}[${timestamp}] ${message}`.slice(-200000),
      );
    };
    window.addEventListener('codesync:output-message', handleOutputMessage);
    return () => window.removeEventListener('codesync:output-message', handleOutputMessage);
  }, []);

  useEffect(() => {
    outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight });
  }, [output]);

  const formattedOutput = formatOutput(output);

  return (
    <div className="h-full flex flex-col bg-[var(--vsc-panel-background)]">
      <div className="h-7 flex items-center justify-end px-2 border-b border-[var(--vsc-panel-border)]">
        <button onClick={() => setOutput('')} title="Clear output" className="p-1 rounded hover:bg-[var(--vsc-list-hoverBackground)]"><Trash2 size={12} /></button>
      </div>
      <div ref={outputRef} className="flex-1 p-3 font-mono text-xs text-[var(--vsc-foreground)]/80 overflow-y-auto whitespace-pre-wrap">
        {formattedOutput || <span className="opacity-60">No output yet. Run a task or project to see its output here. Use the Terminal tab to enter commands.</span>}
      </div>
    </div>
  );
};

export default OutputPanel;