import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, Search, X, Play, Radio, FileCode2 } from 'lucide-react';
import type { ApiTrafficEntry, ApiTrafficScan } from '../../electron.d';

type Props = { workspacePath: string | null; onClose: () => void };

export default function ApiTraffic({ workspacePath, onClose }: Props) {
  const [scan, setScan] = useState<ApiTrafficScan | null>(null);
  const [history, setHistory] = useState<unknown[]>([]);
  const [selected, setSelected] = useState<ApiTrafficEntry | null>(null);
  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('ALL');
  const [visibleCount, setVisibleCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [replay, setReplay] = useState<{ status?: number; body?: string; duration?: number } | null>(null);
  const scanInFlight = useRef(false);
  const withTimeout = <T,>(promise: Promise<T>, message: string) => Promise.race([
    promise,
    new Promise<T>((_, reject) => window.setTimeout(() => reject(new Error(message)), 10000)),
  ]);

  const scanProject = async () => {
    if (!workspacePath || !window.electronAPI?.apiTraffic || scanInFlight.current) return;
    scanInFlight.current = true;
    setBusy(true); setError('');
    try {
      const result = await withTimeout(window.electronAPI.apiTraffic.scanProject(workspacePath), 'Project scan timed out. Narrow the project or try again.');
      if (result.success && result.result) { setScan(result.result); setSelected(result.result.apis[0] || null); }
      else setError(result.error || 'Unable to scan the project.');
    } catch (error) {
      setError(error instanceof Error && error.message.includes('No handler registered')
        ? 'The running Electron process has not loaded the API Traffic handlers. Restart C2X completely, then reopen API Traffic.'
        : error instanceof Error ? error.message : 'Unable to scan the project.');
    }
    setBusy(false);
    scanInFlight.current = false;
  };
  useEffect(() => {
    setScan(null);
    setSelected(null);
    setHistory([]);
    setError('');
    if (!workspacePath) return;
    const timer = window.setTimeout(() => {
      void scanProject();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [workspacePath]);
  const entries = useMemo(() => (scan?.apis || []).filter((item) =>
    (method === 'ALL' || item.method === method) &&
    `${item.method} ${item.url} ${item.filePath}`.toLowerCase().includes(query.toLowerCase())), [scan, query, method]);
  const visibleEntries = entries.slice(0, visibleCount);
  useEffect(() => { setVisibleCount(10); }, [query, method, workspacePath]);
  const replaySelected = async () => {
    if (!workspacePath || !selected || selected.kind === 'route') return;
    if (!/^https?:\/\//i.test(selected.url)) { setError('Replay requires an absolute http(s) URL and an explicit environment. Relative project URLs are discovery-only.'); return; }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(selected.method) && !window.confirm(`Replay ${selected.method} ${selected.url}? This request may change server state.`)) return;
    setBusy(true); setReplay(null); setError('');
    const apiTraffic = window.electronAPI?.apiTraffic;
    if (!apiTraffic) { setError('API Traffic bridge is unavailable. Restart C2X to load the updated main process.'); setBusy(false); return; }
    try {
      const result = await apiTraffic.replay(workspacePath, { method: selected.method, url: selected.url });
      if (result.success && result.result) setReplay(result.result);
      else setError(result.error || 'Unable to replay the request.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to replay the request.');
    }
    setBusy(false);
  };
  return <div className="flex h-full min-h-0 flex-col bg-background text-primary">
    <header className="flex items-center justify-between border-b border-border px-4 py-2">
      <div><h1 className="text-sm font-semibold">API Traffic</h1><p className="text-[11px] text-secondary">Project-wide API discovery and safe request replay</p></div>
      <div className="flex items-center gap-1">
        <button type="button" onClick={scanProject} disabled={busy || !workspacePath} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:bg-btn-hover disabled:opacity-50"><RefreshCw size={12} className={busy ? 'animate-spin' : ''} />Scan project</button>
        <button type="button" onClick={onClose} className="rounded p-1.5 text-secondary hover:bg-btn-hover" title="Close API Traffic"><X size={15} /></button>
      </div>
    </header>
    {!workspacePath ? <div className="m-4 rounded border border-border p-4 text-sm text-secondary">Open a project to inspect API traffic.</div> :
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <div className="flex items-center gap-1 text-[11px] text-secondary"><Radio size={12} />{scan ? `${scan.scannedFiles} files scanned` : 'Scan not started'}</div>
          <div className="ml-auto flex items-center gap-2"><select value={method} onChange={(event) => setMethod(event.target.value)} className="rounded border border-border bg-[var(--vsc-input-background)] px-2 py-1 text-[11px] text-[var(--vsc-input-foreground)] outline-none"><option value="ALL">All methods</option>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'GRAPHQL'].map((item) => <option key={item}>{item}</option>)}</select><div className="flex items-center gap-1 rounded border border-border px-2 py-1"><Search size={12} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search APIs" className="w-40 bg-transparent text-[11px] text-primary outline-none placeholder:text-secondary" /></div></div>
        </div>
        {error && <div className="mx-4 mt-3 flex items-center gap-2 rounded border border-[var(--vsc-error-foreground)]/30 bg-[var(--vsc-error-foreground)]/10 px-3 py-2 text-xs text-[var(--vsc-error-foreground)]"><AlertCircle size={14} />{error}</div>}
        <div className="flex min-h-0 flex-1">
          <aside className="w-[36%] min-w-[260px] overflow-auto border-r border-border p-2">
            <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wide text-secondary">Discovered APIs ({entries.length})</div>
            {visibleEntries.map((item) => <button key={item.id} type="button" onClick={() => setSelected(item)} className={`mb-1 w-full rounded border px-2 py-2 text-left ${selected?.id === item.id ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-btn-hover'}`}><div className="flex items-center gap-2"><span className="rounded bg-btn px-1 text-[9px] font-semibold">{item.method}</span><span className="truncate text-xs">{item.url}</span></div><div className="mt-1 flex items-center gap-1 text-[10px] text-secondary"><FileCode2 size={11} />{item.filePath}:{item.line}</div></button>)}
            {!entries.length && <div className="p-3 text-xs text-secondary">No API references found in the project.</div>}
            {visibleCount < entries.length && <button type="button" onClick={() => setVisibleCount((count) => count + 10)} className="mt-2 w-full rounded border border-border px-2 py-1.5 text-[11px] text-secondary hover:bg-btn-hover hover:text-primary">Load more ({Math.min(10, entries.length - visibleCount)} more)</button>}
          </aside>
          <main className="min-w-0 flex-1 overflow-auto p-4">
            {selected ? <><div className="flex items-start justify-between"><div><div className="flex items-center gap-2"><span className="rounded bg-btn px-1.5 py-0.5 text-[10px] font-semibold">{selected.method}</span><h2 className="text-sm font-medium">{selected.url}</h2></div><p className="mt-1 text-xs text-secondary">{selected.source === 'static' ? 'Statically discovered' : 'Runtime observed'} · {selected.kind} · {selected.filePath}:{selected.line}:{selected.column}</p></div><button type="button" onClick={replaySelected} disabled={busy || selected.kind === 'route'} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:bg-btn-hover disabled:opacity-50"><Play size={12} />Replay</button></div><section className="mt-5 rounded border border-border p-3"><h3 className="text-xs font-semibold">Evidence</h3><pre className="mt-2 whitespace-pre-wrap break-words text-[11px] text-secondary">{selected.evidence}</pre></section>{replay && <section className="mt-3 rounded border border-border p-3"><h3 className="text-xs font-semibold">Replay response · {replay.status} · {replay.duration}ms</h3><pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words text-[11px] text-secondary">{replay.body}</pre></section>}<section className="mt-3 rounded border border-border p-3"><h3 className="text-xs font-semibold">Fallback and error analysis</h3><p className="mt-2 text-xs text-secondary">{selected.fallback ? 'Fallback or catch handling was found in this source file.' : 'No fallback handler was established from the available source.'}</p></section></> : <div className="text-sm text-secondary">Select an API to inspect its source evidence.</div>}
            <section className="mt-4 rounded border border-border p-3"><h3 className="text-xs font-semibold">Recorded traffic</h3><p className="mt-2 text-xs text-secondary">{history.length ? `${history.length} persisted replay record(s)` : 'No runtime traffic has been recorded yet. Replay is explicit and never starts automatically.'}</p></section>
          </main>
        </div>
      </div>}
  </div>;
}
