import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Box,
  Braces,
  Check,
  CircleHelp,
  Code2,
  FileCode2,
  Filter,
  Focus,
  GitBranch,
  Link2,
  Maximize2,
  Minus,
  Plus,
  Search,
  Type,
  X,
} from 'lucide-react';

export type CodeConnectionType =
  | 'imports'
  | 'used-by'
  | 'functions'
  | 'components'
  | 'props'
  | 'callbacks'
  | 'types';

export interface CodeConnectionFile {
  id: string;
  name: string;
  path: string;
  content: string;
  language: string;
}

type CodeConnectionNodeKind =
  | 'file'
  | 'function'
  | 'component'
  | 'type'
  | 'props'
  | 'callback'
  | 'unknown';

export interface CodeConnectionNode {
  id: string;
  label: string;
  kind: CodeConnectionNodeKind;
  path: string;
  line: number;
  column: number;
  snippet?: string;
  isCenter?: boolean;
}

export interface CodeConnectionEdge {
  id: string;
  source: string;
  target: string;
  type: CodeConnectionType;
  label: string;
  sourceLine: number;
  targetLine: number;
  explanation: string;
  snippet?: string;
}

interface CodeConnectionsPanelProps {
  activeFile: CodeConnectionFile | null;
  files: CodeConnectionFile[];
  onClose: () => void;
  onNavigate: (path: string, line: number, column: number) => void;
}

interface GraphPoint {
  x: number;
  y: number;
  lane: number;
}

const CANVAS = { width: 1000, height: 700 };
const connectionTypes: Array<{ value: CodeConnectionType | 'all'; label: string; color: string }> = [
  { value: 'all', label: 'All connections', color: '#94a3b8' },
  { value: 'imports', label: 'Imports', color: '#60a5fa' },
  { value: 'used-by', label: 'Used by', color: '#34d399' },
  { value: 'functions', label: 'Functions', color: '#c084fc' },
  { value: 'components', label: 'Components', color: '#fbbf24' },
  { value: 'props', label: 'Props', color: '#fb7185' },
  { value: 'callbacks', label: 'Callbacks', color: '#f97316' },
  { value: 'types', label: 'Types', color: '#22d3ee' },
];

const typeMeta = (type: CodeConnectionType) =>
  connectionTypes.find((item) => item.value === type) ?? connectionTypes[0];
const normalizePath = (path: string) => path.replace(/\\/g, '/').toLowerCase();
const fileNameFromPath = (path: string) => path.split(/[/\\]/).pop() || path;
const linesOf = (content: string) => content.split(/\r?\n/);
const lineAt = (content: string, offset: number) => content.slice(0, offset).split(/\r?\n/).length;
const snippetAt = (content: string, line: number) => linesOf(content)[line - 1]?.trim().slice(0, 220);

const resolveImport = (sourcePath: string, importPath: string, files: CodeConnectionFile[]) => {
  if (!importPath.startsWith('.')) return null;
  const parts = sourcePath.replace(/\\/g, '/').split('/');
  parts.pop();
  importPath.split('/').forEach((part) => {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  });
  const base = parts.join('/');
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
  ];
  return files.find((file) => candidates.some((candidate) => normalizePath(candidate) === normalizePath(file.path))) ?? null;
};

const nodeKindForDeclaration = (name: string, declaration: string): CodeConnectionNodeKind => {
  if (/^(interface|type|class|enum)\b/.test(declaration.trim())) return 'type';
  if (/function|=>/.test(declaration)) return /^[A-Z]/.test(name) ? 'component' : 'function';
  return 'function';
};

const buildConnections = (activeFile: CodeConnectionFile, files: CodeConnectionFile[]) => {
  const center: CodeConnectionNode = {
    id: 'center',
    label: activeFile.name,
    kind: 'file',
    path: activeFile.path,
    line: 1,
    column: 1,
    isCenter: true,
  };
  const nodes: CodeConnectionNode[] = [center];
  const edges: CodeConnectionEdge[] = [];
  const fileNodes = new Map<string, CodeConnectionNode>([[normalizePath(activeFile.path), center]]);
  const ensureFileNode = (file: CodeConnectionFile | null, unresolvedPath = '') => {
    const path = file?.path ?? unresolvedPath;
    const key = normalizePath(path);
    const existing = fileNodes.get(key);
    if (existing) return existing;
    const node: CodeConnectionNode = {
      id: `file:${key}`,
      label: file?.name ?? fileNameFromPath(path),
      kind: file ? 'file' : 'unknown',
      path,
      line: 1,
      column: 1,
    };
    fileNodes.set(key, node);
    nodes.push(node);
    return node;
  };
  const addEdge = (edge: Omit<CodeConnectionEdge, 'id'>) => {
    if (edges.some((item) => item.source === edge.source && item.target === edge.target && item.type === edge.type && item.sourceLine === edge.sourceLine)) return;
    edges.push({ ...edge, id: `${edge.type}:${edge.source}:${edge.target}:${edge.sourceLine}` });
  };

  const importPattern = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|require\s*\()\s*['"]([^'"]+)['"]/g;
  let importMatch: RegExpExecArray | null;
  while ((importMatch = importPattern.exec(activeFile.content))) {
    const target = ensureFileNode(resolveImport(activeFile.path, importMatch[1], files), importMatch[1]);
    const line = lineAt(activeFile.content, importMatch.index);
    addEdge({
      source: 'center',
      target: target.id,
      type: 'imports',
      label: 'Imports from',
      sourceLine: line,
      targetLine: 1,
      explanation: `This file imports from ${importMatch[1]}.`,
      snippet: snippetAt(activeFile.content, line),
    });
  }

  const declarations = [...activeFile.content.matchAll(/(?:export\s+)?(?:default\s+)?(function|class|interface|type|enum|const|let|var)\s+([A-Za-z_$][\w$]*)/g)];
  declarations.forEach((match) => {
    const name = match[2];
    const line = lineAt(activeFile.content, match.index);
    const kind = nodeKindForDeclaration(name, match[0]);
    const node: CodeConnectionNode = {
      id: `symbol:${name}:${line}`,
      label: name,
      kind,
      path: activeFile.path,
      line,
      column: match.index - activeFile.content.lastIndexOf('\n', match.index) + 1,
      snippet: snippetAt(activeFile.content, line),
    };
    nodes.push(node);
    addEdge({
      source: 'center',
      target: node.id,
      type: kind === 'component' ? 'components' : kind === 'type' ? 'types' : 'functions',
      label: 'Defines',
      sourceLine: line,
      targetLine: line,
      explanation: `${activeFile.name} defines ${name}.`,
      snippet: node.snippet,
    });
  });

  const activeBase = activeFile.name.replace(/\.(tsx?|jsx?)$/, '');
  files.filter((file) => normalizePath(file.path) !== normalizePath(activeFile.path)).forEach((file) => {
    const imported = new RegExp(`(?:from\\s+|import\\s*)['"][^'"]*${activeBase}[^'"]*['"]|import\\s+[^;\\n]*\\b${activeBase}\\b`, 'i').exec(file.content);
    const rendered = new RegExp(`<${activeBase}\\b`, 'i').exec(file.content);
    if (imported || rendered) {
      const source = ensureFileNode(file);
      const line = lineAt(file.content, (imported ?? rendered)!.index);
      addEdge({
        source: source.id,
        target: 'center',
        type: rendered ? 'components' : 'used-by',
        label: rendered ? 'Component usage' : 'Used by',
        sourceLine: line,
        targetLine: 1,
        explanation: `${file.name} ${rendered ? 'renders' : 'imports'} ${activeFile.name}.`,
        snippet: snippetAt(file.content, line),
      });
    }
    declarations.slice(0, 24).forEach((match) => {
      const name = match[2];
      const usage = new RegExp(`\\b${name}\\b`).exec(file.content);
      if (!usage) return;
      const source = ensureFileNode(file);
      const line = lineAt(file.content, usage.index);
      addEdge({
        source: source.id,
        target: 'center',
        type: /^(on[A-Z]|handle[A-Z])/.test(name) ? 'callbacks' : 'functions',
        label: 'Symbol reference',
        sourceLine: line,
        targetLine: lineAt(activeFile.content, match.index),
        explanation: `${file.name} references ${name} from ${activeFile.name}.`,
        snippet: snippetAt(file.content, line),
      });
    });
  });
  return { nodes, edges };
};

const iconForNode = (kind: CodeConnectionNodeKind) => {
  if (kind === 'component') return <Box size={16} />;
  if (kind === 'function') return <Code2 size={16} />;
  if (kind === 'type') return <Type size={16} />;
  if (kind === 'props') return <Braces size={16} />;
  if (kind === 'callback') return <ArrowUpRight size={16} />;
  if (kind === 'unknown') return <CircleHelp size={16} />;
  return <FileCode2 size={16} />;
};

const nodeKindLabel = (kind: CodeConnectionNodeKind) => kind[0].toUpperCase() + kind.slice(1);

const CodeConnectionsPanel: React.FC<CodeConnectionsPanelProps> = ({ activeFile, files, onClose, onNavigate }) => {
  const [filter, setFilter] = useState<CodeConnectionType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('center');
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const graphRef = useRef<HTMLDivElement>(null);

  const analysis = useMemo(() => activeFile ? buildConnections(activeFile, files) : { nodes: [], edges: [] }, [activeFile, files]);
  const visibleEdges = useMemo(() => analysis.edges.filter((edge) => filter === 'all' || edge.type === filter).filter((edge) => {
    if (!search.trim()) return true;
    const query = search.toLowerCase();
    const source = analysis.nodes.find((node) => node.id === edge.source);
    const target = analysis.nodes.find((node) => node.id === edge.target);
    return `${source?.label} ${source?.path} ${target?.label} ${target?.path} ${edge.label}`.toLowerCase().includes(query);
  }).slice(0, 60), [analysis, filter, search]);
  const visibleIds = new Set(['center', ...visibleEdges.flatMap((edge) => [edge.source, edge.target])]);
  const visibleNodes = analysis.nodes.filter((node) => visibleIds.has(node.id));
  const selectedNode = analysis.nodes.find((node) => node.id === selectedId) ?? analysis.nodes[0];
  const selectedEdge = analysis.edges.find((edge) => edge.id === selectedEdgeId) ?? null;
  const relatedIds = selectedNode ? new Set(analysis.edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id).flatMap((edge) => [edge.source, edge.target])) : new Set<string>();

  const positions = useMemo(() => {
    const result = new Map<string, GraphPoint>();
    result.set('center', { x: CANVAS.width / 2, y: CANVAS.height / 2, lane: 0 });
    const groups = new Map<CodeConnectionType, CodeConnectionNode[]>();
    visibleNodes.filter((node) => !node.isCenter).forEach((node) => {
      const edge = visibleEdges.find((item) => item.source === node.id || item.target === node.id);
      const group = edge?.type ?? 'functions';
      const current = groups.get(group) ?? [];
      current.push(node);
      groups.set(group, current);
    });
    const groupList = [...groups.entries()];
    groupList.forEach(([, group], groupIndex) => {
      const angle = -Math.PI / 2 + (groupIndex / Math.max(1, groupList.length)) * Math.PI * 2;
      const centerX = CANVAS.width / 2 + Math.cos(angle) * 235;
      const centerY = CANVAS.height / 2 + Math.sin(angle) * 185;
      group.forEach((node, index) => {
        const offset = (index - (group.length - 1) / 2) * 76;
        const tangentX = Math.cos(angle + Math.PI / 2) * offset;
        const tangentY = Math.sin(angle + Math.PI / 2) * offset;
        result.set(node.id, { x: centerX + tangentX, y: centerY + tangentY, lane: groupIndex + 1 });
      });
    });
    return result;
  }, [visibleEdges, visibleNodes]);

  const fileStats = selectedNode?.kind === 'file' ? (() => {
    const file = files.find((item) => normalizePath(item.path) === normalizePath(selectedNode.path));
    const content = file?.content ?? '';
    return {
      lines: linesOf(content).length,
      functions: (content.match(/\bfunction\s+\w+|\b\w+\s*=\s*\([^)]*\)\s*=>/g) ?? []).length,
      components: (content.match(/\b(?:function|const)\s+[A-Z]\w*/g) ?? []).length,
      imports: (content.match(/\bimport\b|\brequire\s*\(/g) ?? []).length,
      exports: (content.match(/\bexport\b/g) ?? []).length,
    };
  })() : null;

  const relatedEdges = selectedNode ? analysis.edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id) : [];

  const fitGraph = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  if (!activeFile) return null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/75 p-3 backdrop-blur-sm">
      <section className="flex h-[min(860px,calc(100%-1rem))] w-[min(1440px,100%)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl" role="dialog" aria-modal="true">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-topbar/90 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 p-2 text-cyan-300"><GitBranch size={18} /></div>
            <div><h2 className="text-sm font-semibold text-primary">Code Connections</h2><p className="text-[11px] text-secondary">{activeFile.name} · source relationships</p></div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded border border-border bg-background/50 px-2.5"><Search size={14} className="text-secondary" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search files or symbols" className="w-56 bg-transparent py-2 text-xs text-primary outline-none placeholder:text-secondary/50" /></div>
            <button type="button" onClick={onClose} className="rounded p-2 text-secondary hover:bg-btn-hover hover:text-primary" title="Close Code Connections"><X size={17} /></button>
          </div>
        </header>
        <div className="flex min-h-0 flex-1">
          <aside className="w-52 shrink-0 overflow-y-auto border-r border-border p-3">
            <div className="mb-2 flex items-center gap-2 px-1 text-[11px] font-medium uppercase tracking-wide text-secondary"><Filter size={13} /> Filters</div>
            <div className="space-y-0.5">{connectionTypes.map((item) => <button key={item.value} type="button" onClick={() => setFilter(item.value)} className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${filter === item.value ? 'bg-primary/10 text-primary' : 'text-secondary hover:bg-btn-hover hover:text-primary'}`}><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</button>)}</div>
            <div className="mt-5 border-t border-border pt-4 text-xs text-secondary"><div className="mb-2 font-medium uppercase tracking-wide text-secondary/70">Indexed source</div><div>{files.length} open source file{files.length === 1 ? '' : 's'}</div><div className="mt-1 text-[11px] text-secondary/70">Unresolved paths stay marked and are never inferred.</div></div>
          </aside>
          <main ref={graphRef} className="relative min-w-0 flex-1 overflow-hidden bg-[#09111d]">
            <div className="absolute right-4 top-4 z-20 flex items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-lg">
              <button type="button" onClick={() => setZoom((value) => Math.min(1.6, value + 0.1))} className="rounded p-1.5 text-secondary hover:bg-btn-hover hover:text-primary" title="Zoom in"><Plus size={14} /></button>
              <span className="min-w-10 text-center text-[10px] text-secondary">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((value) => Math.max(0.65, value - 0.1))} className="rounded p-1.5 text-secondary hover:bg-btn-hover hover:text-primary" title="Zoom out"><Minus size={14} /></button>
              <button type="button" onClick={fitGraph} className="rounded p-1.5 text-secondary hover:bg-btn-hover hover:text-primary" title="Fit graph"><Maximize2 size={14} /></button>
            </div>
            <div className="flex h-full w-full items-center justify-center overflow-hidden">
              {visibleNodes.length <= 1 ? <div className="text-center text-secondary"><Link2 size={30} className="mx-auto mb-2 text-secondary/50" /><p className="text-sm text-primary">No confirmed connections found</p><p className="mt-1 text-xs">Only relationships found in indexed source files are shown.</p></div> : <svg viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`} className="h-full w-full cursor-grab" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center' }} onMouseDown={(event) => { const start = { x: event.clientX, y: event.clientY }; const initial = pan; const move = (moveEvent: MouseEvent) => setPan({ x: initial.x + moveEvent.clientX - start.x, y: initial.y + moveEvent.clientY - start.y }); const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); }; window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); }}>
                <defs><marker id="connections-arrow" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L9,4 z" fill="#94a3b8" /></marker></defs>
                {visibleEdges.map((edge) => {
                  const source = positions.get(edge.source);
                  const target = positions.get(edge.target);
                  if (!source || !target) return null;
                  const active = selectedEdgeId === edge.id || (selectedNode && (edge.source === selectedNode.id || edge.target === selectedNode.id));
                  const color = typeMeta(edge.type).color;
                  const curve = Math.max(35, Math.abs(target.x - source.x) * 0.2);
                  return <path key={edge.id} d={`M ${source.x} ${source.y} C ${source.x + curve} ${source.y}, ${target.x - curve} ${target.y}, ${target.x} ${target.y}`} fill="none" stroke={selectedEdgeId === edge.id ? '#fff' : color} strokeWidth={selectedEdgeId === edge.id ? 3 : 1.5} opacity={active ? 0.9 : selectedNode ? 0.16 : 0.7} markerEnd="url(#connections-arrow)" onClick={(event) => { event.stopPropagation(); setSelectedEdgeId(edge.id); }} />
                })}
                {visibleNodes.map((node) => {
                  const point = positions.get(node.id);
                  if (!point) return null;
                  const selected = selectedId === node.id;
                  const highlighted = relatedIds.has(node.id);
                  const stroke = node.isCenter ? '#22d3ee' : node.kind === 'unknown' ? '#f59e0b' : selected ? '#fff' : '#475569';
                  return <g key={node.id} transform={`translate(${point.x},${point.y})`} className="cursor-pointer" opacity={selectedNode && !highlighted && !selected ? 0.55 : 1} onClick={(event) => { event.stopPropagation(); setSelectedId(node.id); setSelectedEdgeId(null); }}>
                    <rect x={node.isCenter ? -90 : -78} y="-30" width={node.isCenter ? 180 : 156} height="60" rx="12" fill={node.isCenter ? '#12304a' : node.kind === 'unknown' ? '#30251b' : '#172333'} stroke={stroke} strokeWidth={selected || node.isCenter ? 2 : 1.2} />
                    <foreignObject x={node.isCenter ? -82 : -70} y="-22" width={node.isCenter ? 164 : 140} height="44">
                      <div title={`${node.label}\n${node.path}\nLine ${node.line}:${node.column}`} className="flex h-full items-center justify-center gap-2 px-1 text-center text-[11px] leading-4 text-slate-200">
                        <span className="shrink-0">{iconForNode(node.kind)}</span><span className="line-clamp-2 break-words">{node.label}</span>
                      </div>
                    </foreignObject>
                    <text y="47" textAnchor="middle" fill="#94a3b8" fontSize="9">{nodeKindLabel(node.kind)}</text>
                  </g>;
                })}
              </svg>}
            </div>
            <div className="absolute bottom-4 left-4 flex max-w-[85%] flex-wrap gap-x-3 gap-y-1 rounded-lg border border-border bg-card/95 px-3 py-2">{connectionTypes.slice(1).map((item) => <span key={item.value} className="flex items-center gap-1.5 text-[10px] text-secondary"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span>)}</div>
          </main>
          <aside className="flex w-[min(350px,30%)] shrink-0 flex-col overflow-y-auto border-l border-border bg-card p-4">
            <div className="mb-4 flex items-center gap-2 text-sm font-medium text-primary"><Focus size={16} className="text-cyan-300" /> Connection details</div>
            {selectedEdge ? <EdgeDetails edge={selectedEdge} nodes={analysis.nodes} onNavigate={onNavigate} /> : selectedNode ? <NodeDetails node={selectedNode} stats={fileStats} relatedEdges={relatedEdges} files={files} onNavigate={onNavigate} /> : <EmptyDetails />}
          </aside>
        </div>
      </section>
    </div>
  );
};

const DetailSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border-t border-border py-3 first:border-t-0 first:pt-0"><h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-secondary/70">{title}</h3>{children}</section>
);

const EdgeDetails: React.FC<{ edge: CodeConnectionEdge; nodes: CodeConnectionNode[]; onNavigate: (path: string, line: number, column: number) => void }> = ({ edge, nodes, onNavigate }) => {
  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  return <div className="space-y-1 text-xs"><DetailSection title="Overview"><div className="font-medium" style={{ color: typeMeta(edge.type).color }}>{edge.label}</div><p className="mt-2 leading-5 text-secondary">{edge.explanation}</p></DetailSection><DetailSection title="Definition"><div className="space-y-1 text-secondary"><div>Source: <button type="button" onClick={() => source && onNavigate(source.path, edge.sourceLine, 1)} className="text-primary hover:underline">{source?.label ?? 'Unresolved'}</button></div><div>Destination: <button type="button" onClick={() => target && onNavigate(target.path, edge.targetLine, 1)} className="text-primary hover:underline">{target?.label ?? 'Unresolved'}</button></div><div>Lines: {edge.sourceLine} → {edge.targetLine}</div></div></DetailSection><DetailSection title="Source code">{edge.snippet ? <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-[#0b111b] p-3 text-[11px] leading-5 text-slate-300">{edge.snippet}</pre> : <p className="text-secondary">Not available.</p>}</DetailSection><div className="grid gap-2 pt-2"><button type="button" onClick={() => source && onNavigate(source.path, edge.sourceLine, 1)} className="rounded-lg border border-border px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover hover:text-primary"><ArrowUpRight size={13} className="mr-2 inline" />Go to source</button><button type="button" onClick={() => target && onNavigate(target.path, edge.targetLine, 1)} className="rounded-lg border border-border px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover hover:text-primary"><ArrowDownRight size={13} className="mr-2 inline" />Go to destination</button></div></div>;
};

const NodeDetails: React.FC<{ node: CodeConnectionNode; stats: { lines: number; functions: number; components: number; imports: number; exports: number } | null; relatedEdges: CodeConnectionEdge[]; files: CodeConnectionFile[]; onNavigate: (path: string, line: number, column: number) => void }> = ({ node, stats, relatedEdges, files, onNavigate }) => {
  const file = files.find((item) => normalizePath(item.path) === normalizePath(node.path));
  const usedBy = relatedEdges.filter((edge) => edge.target === node.id);
  const dependencies = relatedEdges.filter((edge) => edge.source === node.id);
  return <div className="space-y-1 text-xs"><DetailSection title="Overview"><div className="flex items-center gap-2 text-sm font-medium text-primary">{iconForNode(node.kind)}{node.label}</div><p className="mt-2 break-all leading-5 text-secondary">{node.path || 'Unresolved path'}</p><p className="mt-1 text-secondary">Type: <span className="text-primary">{nodeKindLabel(node.kind)}</span></p></DetailSection><DetailSection title="Definition"><button type="button" onClick={() => onNavigate(node.path, node.line, node.column)} className="text-left text-primary hover:underline">Line {node.line}, column {node.column}</button><p className="mt-1 text-secondary">{file ? file.language : 'Unknown file type'}</p></DetailSection>{stats && <DetailSection title="Inputs & outputs"><div className="grid grid-cols-2 gap-2 text-secondary"><span>Lines <b className="text-primary">{stats.lines}</b></span><span>Imports <b className="text-primary">{stats.imports}</b></span><span>Functions <b className="text-primary">{stats.functions}</b></span><span>Components <b className="text-primary">{stats.components}</b></span><span>Exports <b className="text-primary">{stats.exports}</b></span><span>Connections <b className="text-primary">{relatedEdges.length}</b></span></div></DetailSection>}<DetailSection title="Used by"><div className="space-y-2">{usedBy.length ? usedBy.map((edge) => <button key={edge.id} type="button" onClick={() => { const source = files.find((item) => normalizePath(item.path) === normalizePath(edge.source)); if (source) onNavigate(source.path, edge.sourceLine, 1); }} className="block w-full truncate text-left text-secondary hover:text-primary">{edge.label} · line {edge.sourceLine}</button>) : <p className="text-secondary">No confirmed references.</p>}</div></DetailSection><DetailSection title="Dependencies"><div className="space-y-2">{dependencies.length ? dependencies.map((edge) => <button key={edge.id} type="button" onClick={() => { const target = files.find((item) => normalizePath(item.path) === normalizePath(edge.target)); if (target) onNavigate(target.path, edge.targetLine, 1); }} className="block w-full truncate text-left text-secondary hover:text-primary">{edge.label} · line {edge.targetLine}</button>) : <p className="text-secondary">No confirmed dependencies.</p>}</div></DetailSection><DetailSection title="Related connections"><div className="space-y-2">{relatedEdges.length ? relatedEdges.map((edge) => <div key={edge.id} className="flex items-center justify-between gap-2 text-secondary"><span className="truncate">{edge.type}</span><span className="shrink-0 text-[10px]">line {edge.sourceLine}</span></div>) : <p className="text-secondary">Not available.</p>}</div></DetailSection><DetailSection title="Source code">{node.snippet ? <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-[#0b111b] p-3 text-[11px] leading-5 text-slate-300">{node.snippet}</pre> : <p className="text-secondary">Not available.</p>}</DetailSection><div className="grid gap-2 pt-2"><button type="button" onClick={() => onNavigate(node.path, node.line, node.column)} className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-background hover:bg-primary/85">Go to definition</button><button type="button" onClick={() => usedBy[0] && onNavigate(node.path, node.line, node.column)} className="rounded-lg border border-border px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover hover:text-primary"><Search size={13} className="mr-2 inline" />Find all references</button></div></div>;
};

const EmptyDetails = () => <div className="rounded-lg border border-border bg-background/40 p-4 text-xs text-secondary">Select a node or connection to inspect its source relationship.</div>;

export default CodeConnectionsPanel;
