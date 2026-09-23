import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Loader2, Network, RefreshCw, Square, X } from "lucide-react";

interface ListeningPort {
  address: string;
  port: number;
  pid: number;
  process: string;
  url: string;
}

const PortsPanel: React.FC = () => {
  const [ports, setPorts] = useState<ListeningPort[]>([]);
  const [filter, setFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyPid, setBusyPid] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    const api = window.electronAPI;
    if (!api?.terminal?.listPorts) {
      setError('Port discovery is unavailable in this session.');
      setIsLoading(false);
      return;
    }

    try {
      const result = await api.terminal.listPorts();
      if (!result.success) throw new Error(result.error || 'Unable to inspect listening ports.');
      setPorts(result.ports);
      setError(null);
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'Unable to inspect listening ports.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const visiblePorts = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return ports;
    return ports.filter((item) =>
      `${item.port} ${item.pid} ${item.process} ${item.address}`.toLowerCase().includes(query)
    );
  }, [filter, ports]);

  const openPort = (url: string) => {
    void window.electronAPI?.openExternal(url);
  };

  const copyPort = async (url: string) => {
    await navigator.clipboard.writeText(url);
  };

  const killProcess = async (pid: number) => {
    if (!window.electronAPI?.terminal?.killPortProcess) return;
    setBusyPid(pid);
    try {
      const result = await window.electronAPI.terminal.killPortProcess(pid);
      if (!result.success) setError(result.error || `Could not terminate process ${pid}.`);
      else window.setTimeout(() => void refresh(), 250);
    } finally {
      setBusyPid(null);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--vsc-panel-background)] text-[var(--vsc-foreground)] text-[11px]">
      <div className="flex items-center gap-2 px-2 py-1 border-b border-[var(--vsc-panel-border)]">
        <Network size={13} className="opacity-70" />
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter ports"
          className="flex-1 min-w-0 bg-[var(--vsc-input-background,#3c3c3c)] border border-[var(--vsc-input-border,#3c3c3c)] rounded px-2 py-1 outline-none focus:border-[var(--vsc-focus-border)]"
        />
        <button onClick={() => void refresh()} title="Refresh ports" className="p-1 rounded hover:bg-[var(--vsc-list-hoverBackground)]">
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-2 py-1.5 text-[var(--vsc-error-foreground,#f48771)] border-b border-[var(--vsc-panel-border)]">
          <X size={13} />
          <span className="truncate">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-[minmax(72px,1fr)_minmax(130px,2fr)_70px_88px] gap-2 px-2 py-1 text-[10px] opacity-60 border-b border-[var(--vsc-panel-border)]">
        <span>PORT</span><span>PROCESS</span><span>PID</span><span>ADDRESS</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {isLoading && ports.length === 0 ? (
          <div className="h-full flex items-center justify-center gap-2 opacity-60"><Loader2 size={14} className="animate-spin" />Scanning listening ports...</div>
        ) : visiblePorts.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-1 opacity-60">
            <Network size={20} />
            <div>{filter ? 'No matching ports' : 'No listening ports detected'}</div>
            <div className="text-[10px]">Ports appear here when a local service starts.</div>
          </div>
        ) : (
          visiblePorts.map((item) => (
            <div key={`${item.port}-${item.pid}-${item.address}`} className="group grid grid-cols-[minmax(72px,1fr)_minmax(130px,2fr)_70px_88px] items-center gap-2 px-2 py-1.5 hover:bg-[var(--vsc-list-hoverBackground)] border-b border-[var(--vsc-panel-border)]/40">
              <button onClick={() => openPort(item.url)} className="text-left text-[var(--vsc-textLink-foreground,#3794ff)] hover:underline truncate" title={`Open ${item.url}`}>{item.port}</button>
              <span className="truncate" title={item.process}>{item.process}</span>
              <span className="opacity-70">{item.pid}</span>
              <div className="flex justify-end gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                <button onClick={() => openPort(item.url)} title="Open in browser" className="p-1 rounded hover:bg-[var(--vsc-menu-selection-background)]"><ExternalLink size={12} /></button>
                <button onClick={() => void copyPort(item.url)} title="Copy local address" className="p-1 rounded hover:bg-[var(--vsc-menu-selection-background)]"><Copy size={12} /></button>
                <button onClick={() => void killProcess(item.pid)} title="Terminate process" disabled={busyPid === item.pid} className="p-1 rounded hover:bg-[var(--vsc-menu-selection-background)] disabled:opacity-40"><Square size={11} /></button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default PortsPanel;