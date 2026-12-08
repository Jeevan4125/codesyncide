import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Code2,
  FileCode2,
  Info,
  Loader2,
  RefreshCw,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react';

export interface CodeRadarDiagnostic {
  filePath: string;
  fileName: string;
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  source?: string;
}

interface CodeRadarFile {
  name: string;
  path: string;
  language: string;
  content: string;
  lineCount: number;
  lineHeight: number;
  scrollHeight: number;
  contentHeight: number;
  scrollTop: number;
}

interface CodeRadarPanelProps {
  file: CodeRadarFile | null;
  diagnostics: CodeRadarDiagnostic[];
  onClose: () => void;
  onRescan: () => void;
  onIssueClick: (diagnostic: CodeRadarDiagnostic) => void;
}

const SCAN_DURATION = 4200;

const statusForProgress = (progress: number) => {
  if (progress < 8) return 'Initializing scanner...';
  if (progress < 48) return 'Analyzing code...';
  if (progress < 72) return 'Checking errors...';
  if (progress < 92) return 'Checking potential issues...';
  return 'Finalizing scan...';
};

const severityIcon = {
  error: AlertCircle,
  warning: CircleAlert,
  info: Info,
} as const;

const severityLabel = {
  error: 'Errors',
  warning: 'Warnings',
  info: 'Suggestions',
} as const;

const CodeRadarPanel: React.FC<CodeRadarPanelProps> = ({
  file,
  diagnostics,
  onClose,
  onRescan,
  onIssueClick,
}) => {
  const [progress, setProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(true);
  const frameRef = useRef<number | null>(null);
  const codeViewportRef = useRef<HTMLDivElement>(null);
  const codeTrackRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const startedAtRef = useRef(performance.now());

  useEffect(() => {
    startedAtRef.current = performance.now();
    progressRef.current = 0;
    setProgress(0);
    setIsScanning(true);

    const tick = (now: number) => {
      const nextProgress = Math.min(100, ((now - startedAtRef.current) / SCAN_DURATION) * 100);
      progressRef.current = nextProgress;
      const viewport = codeViewportRef.current;
      const scanLineCount = (file?.content ?? '').split(/\r?\n/).length;
      if (viewport && scanLineCount > 0) {
        const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
        viewport.scrollTop = maxScrollTop * (nextProgress / 100);
      }
      setProgress(nextProgress);
      if (nextProgress < 100) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        if (viewport) {
          viewport.scrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
        }
        setIsScanning(false);
      }
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [file?.path, file?.content]);

  useEffect(() => {
    if (codeViewportRef.current) {
      codeViewportRef.current.scrollTop = Math.max(0, file?.scrollTop ?? 0);
    }
  }, [file?.path, file?.content, file?.scrollTop]);

  const lines = useMemo(() => (file?.content ?? '').split(/\r?\n/), [file?.content]);
  const lineCount = Math.max(0, file?.lineCount || lines.length);
  const lineHeight = Math.max(1, file?.lineHeight || 20);
  // Monaco's scroll height is the content-bound metric. Keep the rendered
  // preview on that same line-based track instead of the modal's height.
  const codeContentHeight = lineCount > 0
    ? Math.max(lineHeight, Math.min(file?.scrollHeight || lineCount * lineHeight, lineCount * lineHeight))
    : lineHeight;
  const scannedLine = lineCount > 0
    ? Math.min(lineCount, Math.max(1, Math.ceil((progress / 100) * lineCount)))
    : 0;

  const groupedDiagnostics = useMemo(
    () => ({
      error: diagnostics.filter((diagnostic) => diagnostic.severity === 'error'),
      warning: diagnostics.filter((diagnostic) => diagnostic.severity === 'warning'),
      info: diagnostics.filter((diagnostic) => diagnostic.severity === 'info'),
    }),
    [diagnostics],
  );

  if (!file) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="code-radar-title"
        className="flex h-[min(760px,calc(100%-1rem))] w-[min(900px,100%)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-border bg-topbar/80 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
              <ScanLine size={17} />
            </div>
            <div className="min-w-0">
              <h2 id="code-radar-title" className="flex items-center gap-2 text-sm font-semibold text-primary">
                Code Radar
                <span className="rounded-full border border-primary/25 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-primary/80">
                  Local diagnostics
                </span>
              </h2>
              <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-secondary">
                <FileCode2 size={12} />
                <span className="truncate" title={file.path}>{file.name}</span>
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1.5 text-secondary transition-colors hover:bg-btn-hover hover:text-primary" title="Close Code Radar" aria-label="Close Code Radar">
            <X size={16} />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col p-4">
          {isScanning ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-3 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-2 text-secondary">
                  <Loader2 size={13} className="animate-spin text-primary" />
                  {statusForProgress(progress)}
                </span>
                <span className="font-mono text-primary">{Math.round(progress)}%</span>
              </div>
              <div ref={codeViewportRef} className="h-[min(520px,calc(100vh-250px))] min-h-[220px] shrink-0 overflow-y-auto overflow-x-hidden rounded-lg border border-border bg-[#0b111b] font-mono text-[11px]">
                <div ref={codeTrackRef} className="relative p-3" style={{ height: `${Math.max(codeContentHeight, lines.length * lineHeight) + 24}px` }}>
                  <div
                    className="pointer-events-none absolute inset-x-0 top-3 h-20 bg-gradient-to-b from-primary/10 to-transparent"
                    style={{
                      transform: `translateY(${Math.max(0, progress * 0.01 * codeContentHeight - 80)}px)`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-x-0 z-10 h-px bg-primary shadow-[0_0_12px_2px_rgba(96,165,250,0.65)]"
                    style={{
                      top: `${12 + Math.min(codeContentHeight - lineHeight, (progress / 100) * Math.max(0, codeContentHeight - lineHeight))}px`,
                    }}
                  />
                  {lines.length === 0 ? (
                    <div className="flex items-center justify-center text-secondary/60" style={{ height: `${lineHeight}px` }}>Empty file — nothing to scan.</div>
                  ) : (
                    lines.map((line, index) => {
                      const lineNumber = index + 1;
                      const illuminated = lineNumber <= scannedLine;
                      if (lineNumber > lineCount) return null;
                      return (
                        <div key={lineNumber} style={{ height: `${lineHeight}px`, lineHeight: `${lineHeight}px` }} className={`flex min-w-max gap-4 transition-colors duration-300 ${illuminated ? 'text-slate-200' : 'text-slate-600'}`}>
                          <span className="w-8 select-none text-right text-slate-600">{lineNumber}</span>
                          <span className="whitespace-pre">{line || ' '}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-border">
                <div className="h-full rounded-full bg-primary transition-[width] duration-100" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 text-[10px] text-secondary/60">Animation progress is separate from confirmed language-server diagnostics.</p>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-primary">
                    <CheckCircle2 size={16} className="text-emerald-400" />
                    Scan complete
                  </div>
                  <p className="mt-1 text-[11px] text-secondary">Confirmed diagnostics reported for this active file.</p>
                </div>
                <div className="flex items-center gap-2">
                  {(['error', 'warning', 'info'] as const).map((severity) => (
                    <span key={severity} className="rounded border border-border px-2 py-1 text-[10px] text-secondary">
                      {groupedDiagnostics[severity].length} {severityLabel[severity]}
                    </span>
                  ))}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-background/40">
                {diagnostics.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-secondary">
                    <Code2 size={24} className="text-emerald-400/80" />
                    <p className="text-sm text-primary">No confirmed diagnostics found.</p>
                    <p className="text-[11px]">This scan does not invent issues or modify your file.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/70">
                    {(['error', 'warning', 'info'] as const).flatMap((severity) =>
                      groupedDiagnostics[severity].map((diagnostic) => {
                        const Icon = severityIcon[severity];
                        return (
                          <button key={`${diagnostic.line}:${diagnostic.column}:${diagnostic.message}`} type="button" onClick={() => onIssueClick(diagnostic)} className="group flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-btn-hover">
                            <Icon size={15} className={severity === 'error' ? 'text-red-400' : severity === 'warning' ? 'text-amber-400' : 'text-blue-400'} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2 text-[11px] text-primary">
                                <span className="font-mono text-secondary">Ln {diagnostic.line}:{diagnostic.column}</span>
                                {diagnostic.source && <span className="text-[10px] text-secondary/60">{diagnostic.source}</span>}
                              </span>
                              <span className="mt-1 block text-xs text-secondary">{diagnostic.message}</span>
                            </span>
                            <ChevronRight size={14} className="mt-0.5 text-secondary/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                          </button>
                        );
                      }),
                    )}
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button type="button" onClick={onRescan} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-[11px] text-secondary transition-colors hover:bg-btn-hover hover:text-primary">
                  <RefreshCw size={13} /> Rescan
                </button>
                <button type="button" onClick={onClose} className="rounded bg-primary px-3 py-1.5 text-[11px] font-medium text-background transition-colors hover:bg-primary/85">Close</button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default CodeRadarPanel;
