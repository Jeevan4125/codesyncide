// src/renderer/types/projectMap.ts

export type ProjectMapNodeType =
  | 'project'
  | 'branch'
  | 'folder'
  | 'file'
  | 'component'
  | 'service'
  | 'store'
  | 'api'
  | 'electron'
  | 'config'
  | 'test';

export type ProjectMapEdgeType =
  | 'contains'
  | 'imports'
  | 'exports'
  | 'uses'
  | 'depends_on';

export interface ProjectMapNode {
  id: string;
  type: ProjectMapNodeType;
  label: string;
  path?: string;
  parentId?: string;
  level: number;
  metadata?: {
    lines?: number;
    imports?: number;
    importedBy?: number;
    exports?: number;
    size?: number;
    extension?: string;
    fileCount?: number;
  };
  isExpanded?: boolean;
  isVisible?: boolean;
  children?: string[];
}

export interface ProjectMapEdge {
  id: string;
  source: string;
  target: string;
  type: ProjectMapEdgeType;
  label?: string;
  /** Optional explicit handle ids, set by the dependency resolver when known */
  sourceHandle?: string;
  targetHandle?: string;
}

export interface ImportReference {
  source: string;
  resolvedPath?: string;
  type: 'static' | 'dynamic' | 'require';
  importedNames?: string[];
  isExternal: boolean;
}

export interface ParsedFile {
  path: string;
  imports: ImportReference[];
  exports: string[];
  symbols?: string[];
  language: string;
  lines?: number;
  hasError?: boolean;
  errorMessage?: string;
}

export interface ProjectMapStats {
  totalFiles: number;
  totalFolders: number;
  components: number;
  services: number;
  stores: number;
  apis: number;
  electronFiles: number;
  configFiles: number;
  testFiles: number;
  totalDependencies: number;
  circularDependencies: number;
  /** Breakdown of edge counts by type, for debugging/legend counts */
  edgesByType?: Partial<Record<ProjectMapEdgeType, number>>;
}

export interface ProjectMapState {
  nodes: ProjectMapNode[];
  edges: ProjectMapEdge[];
  stats: ProjectMapStats | null;
  selectedNodeId: string | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  lastUpdated: number | null;
  layout: 'hierarchy' | 'force' | 'mindmap';
  viewMode: 'overview' | 'files' | 'dependencies';
}

export interface ProjectMapFilter {
  types?: ProjectMapNodeType[];
  showImports?: boolean;
  showContains?: boolean;
  showUses?: boolean;
  showExports?: boolean;
  showDependsOn?: boolean;
  search?: string;
}

export interface ProjectMapNodeData {
  label: string;
  type: ProjectMapNodeType;
  metadata?: ProjectMapNode['metadata'];
  path?: string;
  isProject?: boolean;
  isBranch?: boolean;
  isSelected?: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

/** Result of the node-connection lookup used for highlighting */
export interface NodeConnections {
  incoming: string[];
  outgoing: string[];
}