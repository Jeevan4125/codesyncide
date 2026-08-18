// src/renderer/services/projectMapService.ts

import { useProjectMapStore } from '../store/projectMapStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import {
  ProjectMapNode,
  ProjectMapEdge,
  ProjectMapStats,
  ParsedFile,
  ImportReference,
  ProjectMapNodeType,
  ProjectMapEdgeType,
} from '../types/projectMap';
import { notificationService } from './notificationService';

// Non-nullable alias for the preload-exposed API. `window.electronAPI` is typed
// as possibly-undefined (it's injected at runtime), but every call site in this
// file only reaches buildGraph() after an explicit `if (!api) throw` guard in
// scanProject(). TS can't carry that narrowing across the function boundary, so
// buildGraph is typed to take the guaranteed-non-null shape instead.
type ElectronApi = NonNullable<typeof window.electronAPI>;

// ============================================================
// CONSTANTS
// ============================================================

const SOURCE_EXTENSIONS = new Set(['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs']);
const NON_SOURCE_TRACKED_EXTENSIONS = new Set(['json', 'html', 'css', 'scss']);
const RESOLVABLE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const INDEX_FILES = ['index.ts', 'index.tsx', 'index.js', 'index.jsx'];
const EXCLUDED_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage', '.cache', '.tmp', '.vscode', 'out', '.next',
]);
const MAX_FILES_TO_PARSE = 1500; // safety cap for very large workspaces

// ============================================================
// PATH UTILITIES
// ============================================================

/** Convert backslashes to forward slashes and drop trailing slashes. */
function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '');
}

/** Lowercased normalized path, used only for lookup-key matching (Windows case-insensitivity). */
function normalizeKey(p: string): string {
  return normalizePath(p).toLowerCase();
}

function stripExtension(p: string): string {
  const idx = p.lastIndexOf('.');
  if (idx === -1) return p;
  // Don't strip if the "extension" looks like a dotted folder name (no slash after last dot)
  const lastSlash = p.lastIndexOf('/');
  if (idx < lastSlash) return p;
  return p.substring(0, idx);
}

function isRelativeImport(importPath: string): boolean {
  return importPath.startsWith('./') || importPath.startsWith('../') || importPath === '.' || importPath === '..';
}

function isInternalPath(importPath: string): boolean {
  // relative imports are always internal; bare specifiers (react, electron, etc) are external
  // unless they resolve against a configured alias (not attempted here — no tsconfig paths info available)
  return isRelativeImport(importPath);
}

function joinPosix(base: string, relative: string): string {
  const baseParts = normalizePath(base).split('/');
  baseParts.pop(); // drop filename, keep directory
  const relParts = relative.split('/');

  for (const part of relParts) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join('/');
}

// ============================================================
// IMPORT PARSER (regex-based, sufficient for internal dependency mapping)
// ============================================================

const IMPORT_PATTERNS: Array<{ regex: RegExp; type: ImportReference['type'] }> = [
  // import X from '...'; import { X } from '...'; import * as X from '...'
  { regex: /import\s+(?:[\w*{}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g, type: 'static' },
  // side-effect import: import '...'
  { regex: /import\s+['"]([^'"]+)['"]/g, type: 'static' },
  // require('...')
  { regex: /require\(\s*['"]([^'"]+)['"]\s*\)/g, type: 'require' },
  // dynamic import('...')
  { regex: /import\(\s*['"]([^'"]+)['"]\s*\)/g, type: 'dynamic' },
];

const EXPORT_PATTERNS: RegExp[] = [
  /export\s+default\s+(?:class|function)?\s*([A-Za-z0-9_$]*)/g,
  /export\s+const\s+([A-Za-z0-9_$]+)/g,
  /export\s+function\s+([A-Za-z0-9_$]+)/g,
  /export\s+class\s+([A-Za-z0-9_$]+)/g,
  /export\s+\{([^}]+)\}/g,
];

function parseImports(content: string): ImportReference[] {
  const found: ImportReference[] = [];
  const seen = new Set<string>();

  // Strip line/block comments crudely to reduce false positives from commented-out imports.
  const cleaned = content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  for (const { regex, type } of IMPORT_PATTERNS) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(cleaned)) !== null) {
      const source = match[1];
      if (!source) continue;
      const key = `${type}:${source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({
        source,
        type,
        isExternal: !isInternalPath(source),
      });
    }
  }

  return found;
}

function parseExports(content: string): string[] {
  const cleaned = content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  const exportsFound = new Set<string>();

  for (const regex of EXPORT_PATTERNS) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(cleaned)) !== null) {
      const raw = match[1];
      if (!raw) continue;
      if (raw.includes(',')) {
        raw.split(',').forEach((part) => {
          const name = part.trim().split(/\s+as\s+/)[0].trim();
          if (name) exportsFound.add(name);
        });
      } else {
        const name = raw.trim();
        if (name) exportsFound.add(name);
      }
    }
  }

  return Array.from(exportsFound);
}

function countLines(content: string): number {
  if (!content) return 0;
  return content.split('\n').length;
}

// ============================================================
// SERVICE
// ============================================================

class ProjectMapService {
  private static instance: ProjectMapService;
  private scanInProgress = false;
  private lastScanTime = 0;
  private parsedFileCache = new Map<string, ParsedFile>();

  private constructor() {}

  static getInstance(): ProjectMapService {
    if (!ProjectMapService.instance) {
      ProjectMapService.instance = new ProjectMapService();
    }
    return ProjectMapService.instance;
  }

  // ===== Scan Project =====
  async scanProject(forceRefresh = false): Promise<{ success: boolean; error?: string }> {
    const store = useProjectMapStore.getState();
    const workspaceStore = useWorkspaceStore.getState();
    const workspacePath = workspaceStore.workspacePath;

    if (!workspacePath) {
      store.setError('No project open');
      return { success: false, error: 'No project open' };
    }

    if (this.scanInProgress) {
      return { success: false, error: 'Scan already in progress' };
    }

    const now = Date.now();
    if (!forceRefresh && now - this.lastScanTime < 5000) {
      return { success: true };
    }

    this.scanInProgress = true;
    store.setRefreshing(true);
    store.setError(null);

    try {
      const api = window.electronAPI;
      if (!api) {
        throw new Error('Electron API not available');
      }

      const treeResult = await api.readTree(workspacePath);
      if (!treeResult.success || !treeResult.tree) {
        throw new Error('Failed to read project tree');
      }

      console.log('[ProjectMapService] Tree loaded successfully');

      if (forceRefresh) {
        this.parsedFileCache.clear();
      }

      const { nodes, edges, stats } = await this.buildGraph(treeResult.tree, workspacePath, api);

      console.log('[ProjectMapService] Final nodes:', nodes.length);
      console.log('[ProjectMapService] Final edges:', edges.length);

      store.setNodes(nodes);
      store.setEdges(edges);
      store.setStats(stats);
      store.setLastUpdated(now);
      this.lastScanTime = now;

      if (stats && nodes.length > 0) {
        notificationService.notify(
          '🗺 Project Map Updated',
          `${stats.totalFiles} files, ${nodes.length} nodes, ${edges.length} connections`,
          'info',
          'Project Map'
        );
      }

      this.scanInProgress = false;
      store.setRefreshing(false);
      return { success: true };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error('[ProjectMapService] Error:', errorMsg);
      store.setError(errorMsg);
      this.scanInProgress = false;
      store.setRefreshing(false);

      notificationService.notify('❌ Project Map Error', errorMsg, 'error', 'Project Map');

      return { success: false, error: errorMsg };
    }
  }

  // ===== Multi-pass graph builder =====
  private async buildGraph(
    tree: any,
    workspacePath: string,
    api: ElectronApi
  ): Promise<{ nodes: ProjectMapNode[]; edges: ProjectMapEdge[]; stats: ProjectMapStats }> {
    const nodes: ProjectMapNode[] = [];
    const edges: ProjectMapEdge[] = [];
    const edgeSet = new Set<string>();
    const nodeIdSet = new Set<string>();

    // path (normalized, case-preserved) -> nodeId — used for import resolution
    const nodeIdByPath = new Map<string, string>();
    // lowercased path -> nodeId — used for case-insensitive fallback lookup (Windows)
    const nodeIdByPathLower = new Map<string, string>();

    const counts = {
      fileCount: 0,
      folderCount: 0,
      componentCount: 0,
      serviceCount: 0,
      storeCount: 0,
      apiCount: 0,
      electronCount: 0,
      configCount: 0,
      testCount: 0,
    };

    const projectName = workspacePath.split(/[/\\]/).pop() || 'Project';
    const projectId = 'project-root';
    const projectPathNorm = normalizePath(workspacePath);

    // -------- PASS 1: create the project node + branch nodes --------
    const projectNode: ProjectMapNode = {
      id: projectId,
      type: 'project',
      label: `⚡ ${projectName}`,
      path: workspacePath,
      level: 0,
      isExpanded: true,
      metadata: { fileCount: 0 },
    };
    nodes.push(projectNode);
    nodeIdSet.add(projectId);
    nodeIdByPath.set(projectPathNorm, projectId);
    nodeIdByPathLower.set(normalizeKey(workspacePath), projectId);

    const branchDefs: Record<string, { id: string; label: string; type: ProjectMapNodeType }> = {
      components: { id: 'branch-components', label: '⚛ Components', type: 'branch' },
      services: { id: 'branch-services', label: '⚙ Services', type: 'branch' },
      store: { id: 'branch-store', label: '🧠 Store', type: 'branch' },
      api: { id: 'branch-api', label: '🌐 API', type: 'branch' },
      electron: { id: 'branch-electron', label: '🖥 Electron', type: 'branch' },
      config: { id: 'branch-config', label: '📦 Config', type: 'branch' },
      tests: { id: 'branch-tests', label: '🧪 Tests', type: 'branch' },
      pages: { id: 'branch-pages', label: '📄 Pages', type: 'branch' },
    };

    Object.values(branchDefs).forEach((branch) => {
      const branchNode: ProjectMapNode = {
        id: branch.id,
        type: branch.type,
        label: branch.label,
        level: 1,
        parentId: projectId,
        isExpanded: true,
        metadata: { fileCount: 0 },
      };
      nodes.push(branchNode);
      nodeIdSet.add(branch.id);
    });

    const determineBranch = (nodePath: string, name: string): string => {
      const pathLower = nodePath.toLowerCase();
      const nameLower = name.toLowerCase();

      if (pathLower.includes('/pages/') || pathLower.includes('/views/')) return 'branch-pages';
      if (pathLower.includes('/components/') || pathLower.includes('/ui/')) return 'branch-components';
      if (pathLower.includes('/services/') || nameLower.includes('service')) return 'branch-services';
      if (pathLower.includes('/store/') || pathLower.includes('/state/')) return 'branch-store';
      if (pathLower.includes('/api/')) return 'branch-api';
      if (pathLower.includes('/electron/') || pathLower.includes('/main/') || pathLower.includes('/preload/')) {
        return 'branch-electron';
      }
      if (pathLower.includes('/config/') || nameLower.includes('config') || name.endsWith('.json')) {
        return 'branch-config';
      }
      if (pathLower.includes('/test/') || pathLower.includes('/__tests__/') || nameLower.includes('.test.')) {
        return 'branch-tests';
      }
      return 'branch-components';
    };

    const sourceFileNodeIds: string[] = []; // ids of nodes eligible for dependency parsing
    const filePathById = new Map<string, string>(); // nodeId -> absolute path, for parse pass

    // -------- PASS 1 (cont.): walk the tree, create folder/file nodes --------
    const walk = (node: any, level: number) => {
      const isFolder = node.type === 'folder';
      if (EXCLUDED_DIRS.has(node.name)) return;

      const normalizedPath = normalizePath(node.path);
      const nodeId = node.id;

      if (isFolder) {
        counts.folderCount += 1;
        nodeIdSet.add(nodeId);
        nodeIdByPath.set(normalizedPath, nodeId);
        nodeIdByPathLower.set(normalizeKey(node.path), nodeId);

        const branchId = determineBranch(node.path, node.name);

        nodes.push({
          id: nodeId,
          type: 'folder',
          label: `📁 ${node.name}`,
          path: node.path,
          level,
          parentId: branchId,
          isExpanded: false,
          metadata: { fileCount: 0 },
        });

        if (node.children) {
          node.children.forEach((child: any) => walk(child, level + 1));
        }
        return;
      }

      // file
      const ext = (node.name.split('.').pop() || '').toLowerCase();
      const isSource = SOURCE_EXTENSIONS.has(ext);
      const isTracked = isSource || NON_SOURCE_TRACKED_EXTENSIONS.has(ext);
      if (!isTracked) return;

      counts.fileCount += 1;
      nodeIdSet.add(nodeId);
      nodeIdByPath.set(normalizedPath, nodeId);
      nodeIdByPathLower.set(normalizeKey(node.path), nodeId);
      filePathById.set(nodeId, node.path);

      const nameLower = node.name.toLowerCase();
      const pathLower = node.path.toLowerCase();

      let nodeType: ProjectMapNodeType = 'file';
      let branchId = 'branch-components';

      if (pathLower.includes('/pages/') || pathLower.includes('/views/')) {
        nodeType = ext === 'tsx' || ext === 'jsx' ? 'component' : 'file';
        branchId = 'branch-pages';
      } else if (nameLower.includes('service') || pathLower.includes('/services/')) {
        nodeType = 'service';
        branchId = 'branch-services';
      } else if (nameLower.includes('store') || pathLower.includes('/store/')) {
        nodeType = 'store';
        branchId = 'branch-store';
      } else if (nameLower.includes('api') || pathLower.includes('/api/')) {
        nodeType = 'api';
        branchId = 'branch-api';
      } else if (pathLower.includes('/electron/') || pathLower.includes('/main/') || pathLower.includes('/preload/')) {
        nodeType = 'electron';
        branchId = 'branch-electron';
      } else if (pathLower.includes('/config/') || nameLower.includes('config') || node.name.endsWith('.json')) {
        nodeType = 'config';
        branchId = 'branch-config';
      } else if (pathLower.includes('/test/') || pathLower.includes('/__tests__/') || nameLower.includes('.test.')) {
        nodeType = 'test';
        branchId = 'branch-tests';
      } else if (ext === 'tsx' || ext === 'jsx') {
        nodeType = 'component';
        branchId = 'branch-components';
      }

      switch (nodeType) {
        case 'component': counts.componentCount += 1; break;
        case 'service': counts.serviceCount += 1; break;
        case 'store': counts.storeCount += 1; break;
        case 'api': counts.apiCount += 1; break;
        case 'electron': counts.electronCount += 1; break;
        case 'config': counts.configCount += 1; break;
        case 'test': counts.testCount += 1; break;
      }

      const iconByType: Partial<Record<ProjectMapNodeType, string>> = {
        component: '⚛', service: '⚙', store: '🧠', api: '🌐',
        electron: '🖥', config: '📦', test: '🧪',
      };
      const label = `${iconByType[nodeType] || '📄'} ${node.name}`;

      nodes.push({
        id: nodeId,
        type: nodeType,
        label,
        path: node.path,
        level,
        parentId: branchId,
        metadata: { lines: 0, imports: 0, importedBy: 0, exports: 0, extension: ext },
      });

      if (isSource) {
        sourceFileNodeIds.push(nodeId);
      }
    };

    if (tree.children) {
      tree.children.forEach((child: any) => walk(child, 2));
    } else {
      walk(tree, 2);
    }

    // -------- PASS 2: structural "contains" edges --------
    // project -> branch
    Object.values(branchDefs).forEach((branch) => {
      this.addEdge(edges, edgeSet, nodeIdSet, projectId, branch.id, 'contains');
    });
    // branch/folder -> child folder/file, derived from parentId set in pass 1
    nodes.forEach((n) => {
      if (n.id === projectId) return;
      if (!n.parentId) return;
      this.addEdge(edges, edgeSet, nodeIdSet, n.parentId, n.id, 'contains');
    });

    // Update branch fileCount metadata now that parentId assignments are final
    const branchFileCounts = new Map<string, number>();
    nodes.forEach((n) => {
      if (n.type === 'folder' || SOURCE_EXTENSIONS.has(n.metadata?.extension || '') || n.metadata?.extension) {
        if (n.parentId && Object.values(branchDefs).some((b) => b.id === n.parentId)) {
          branchFileCounts.set(n.parentId, (branchFileCounts.get(n.parentId) || 0) + 1);
        }
      }
    });
    nodes.forEach((n) => {
      if (branchFileCounts.has(n.id) && n.metadata) {
        n.metadata.fileCount = branchFileCounts.get(n.id)!;
      }
    });

    // -------- PASS 3: parse source files (cached, capped, parallelized) --------
    const toParse = sourceFileNodeIds.slice(0, MAX_FILES_TO_PARSE);
    if (sourceFileNodeIds.length > MAX_FILES_TO_PARSE) {
      console.warn(
        `[ProjectMapService] ${sourceFileNodeIds.length} source files found; parsing first ${MAX_FILES_TO_PARSE} for performance.`
      );
    }

    const parsedByNodeId = new Map<string, ParsedFile>();
    const CONCURRENCY = 12;
    for (let i = 0; i < toParse.length; i += CONCURRENCY) {
      const batch = toParse.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (nodeId) => {
          const filePath = filePathById.get(nodeId)!;
          const cacheKey = normalizeKey(filePath);
          const cached = this.parsedFileCache.get(cacheKey);
          if (cached) return { nodeId, parsed: cached };

          try {
            const res = await api.readFile(filePath);
            if (!res.success || typeof res.content !== 'string') {
              const parsed: ParsedFile = {
                path: filePath,
                imports: [],
                exports: [],
                language: 'unknown',
                hasError: true,
                errorMessage: res.error || 'Failed to read file',
              };
              return { nodeId, parsed };
            }
            const parsed: ParsedFile = {
              path: filePath,
              imports: parseImports(res.content),
              exports: parseExports(res.content),
              language: 'ts',
              lines: countLines(res.content),
            };
            this.parsedFileCache.set(cacheKey, parsed);
            return { nodeId, parsed };
          } catch (err) {
            const parsed: ParsedFile = {
              path: filePath,
              imports: [],
              exports: [],
              language: 'unknown',
              hasError: true,
              errorMessage: err instanceof Error ? err.message : 'Unknown parse error',
            };
            return { nodeId, parsed };
          }
        })
      );
      results.forEach(({ nodeId, parsed }) => parsedByNodeId.set(nodeId, parsed));
    }

    // -------- PASS 4: resolve imports to internal file node ids --------
    const resolveImport = (fromPath: string, importSource: string): string | undefined => {
      if (!isInternalPath(importSource)) return undefined;

      const joined = joinPosix(fromPath, importSource);

      // 1. exact match with any tracked extension already present
      const exactLower = normalizeKey(joined);
      if (nodeIdByPathLower.has(exactLower)) return nodeIdByPathLower.get(exactLower);

      // 2. try appending each resolvable extension
      for (const ext of RESOLVABLE_EXTENSIONS) {
        const candidate = normalizeKey(joined + ext);
        if (nodeIdByPathLower.has(candidate)) return nodeIdByPathLower.get(candidate);
      }

      // 3. try as a directory with an index file
      for (const indexFile of INDEX_FILES) {
        const candidate = normalizeKey(`${joined}/${indexFile}`);
        if (nodeIdByPathLower.has(candidate)) return nodeIdByPathLower.get(candidate);
      }

      return undefined;
    };

    let importEdgeCount = 0;
    let unresolvedCount = 0;

    parsedByNodeId.forEach((parsed, nodeId) => {
      const fromPath = filePathById.get(nodeId)!;
      const fileNode = nodes.find((n) => n.id === nodeId);
      let resolvedImportCount = 0;

      for (const imp of parsed.imports) {
        if (imp.isExternal) continue; // never create nodes/edges for external packages

        const targetId = resolveImport(fromPath, imp.source);
        if (!targetId || !nodeIdSet.has(targetId)) {
          unresolvedCount += 1;
          console.warn('[ProjectMapService] Could not resolve import:', {
            source: fromPath,
            import: imp.source,
          });
          continue;
        }
        if (targetId === nodeId) continue; // skip self-import edges

        const created = this.addEdge(edges, edgeSet, nodeIdSet, nodeId, targetId, 'imports');
        if (created) {
          importEdgeCount += 1;
          resolvedImportCount += 1;

          const targetNode = nodes.find((n) => n.id === targetId);
          if (targetNode?.metadata) {
            targetNode.metadata.importedBy = (targetNode.metadata.importedBy || 0) + 1;
          }
        }
      }

      if (fileNode?.metadata) {
        fileNode.metadata.imports = resolvedImportCount;
        fileNode.metadata.exports = parsed.exports.length;
        fileNode.metadata.lines = parsed.lines || 0;
      }
    });

    console.log(`[ProjectMapService] Nodes created: ${nodes.length}`);
    console.log(`[ProjectMapService] Contains edges: ${edges.filter((e) => e.type === 'contains').length}`);
    console.log(`[ProjectMapService] Import edges: ${importEdgeCount}`);
    console.log(`[ProjectMapService] Unresolved imports: ${unresolvedCount}`);
    console.log(`[ProjectMapService] Total edges: ${edges.length}`);

    // Update project node metadata
    const projectNodeRef = nodes.find((n) => n.id === projectId);
    if (projectNodeRef) {
      projectNodeRef.metadata = {
        fileCount: counts.fileCount,
        lines: 0,
        imports: 0,
        importedBy: 0,
        exports: 0,
      };
    }

    const edgesByType: ProjectMapStats['edgesByType'] = {};
    edges.forEach((e) => {
      edgesByType![e.type] = (edgesByType![e.type] || 0) + 1;
    });

    const stats: ProjectMapStats = {
      totalFiles: counts.fileCount,
      totalFolders: counts.folderCount,
      components: counts.componentCount,
      services: counts.serviceCount,
      stores: counts.storeCount,
      apis: counts.apiCount,
      electronFiles: counts.electronCount,
      configFiles: counts.configCount,
      testFiles: counts.testCount,
      totalDependencies: importEdgeCount,
      circularDependencies: 0,
      edgesByType,
    };

    return { nodes, edges, stats };
  }

  private addEdge(
    edges: ProjectMapEdge[],
    edgeSet: Set<string>,
    nodeIdSet: Set<string>,
    sourceId: string,
    targetId: string,
    type: ProjectMapEdgeType
  ): boolean {
    if (!nodeIdSet.has(sourceId) || !nodeIdSet.has(targetId)) return false;
    if (sourceId === targetId) return false;

    const edgeId = `edge-${sourceId}-${targetId}-${type}`;
    if (edgeSet.has(edgeId)) return false;

    edgeSet.add(edgeId);
    edges.push({ id: edgeId, source: sourceId, target: targetId, type });
    return true;
  }

  // ===== Get Circular Dependencies =====
  // Only real dependency edges (imports/uses/exports/depends_on) participate —
  // structural "contains" edges are a tree and can never be part of a cycle.
  async getCircularDependencies(): Promise<string[][]> {
    const store = useProjectMapStore.getState();
    const edges = store.edges.filter((e) => e.type !== 'contains');

    const cycles: string[][] = [];
    const visited = new Set<string>();
    const recursionStack = new Set<string>();
    const graph = new Map<string, string[]>();

    edges.forEach((edge) => {
      if (!graph.has(edge.source)) graph.set(edge.source, []);
      graph.get(edge.source)!.push(edge.target);
    });

    const dfs = (nodeId: string, path: string[]): void => {
      if (recursionStack.has(nodeId)) {
        const cycleStart = path.indexOf(nodeId);
        if (cycleStart !== -1) {
          cycles.push(path.slice(cycleStart));
        }
        return;
      }
      if (visited.has(nodeId)) return;

      visited.add(nodeId);
      recursionStack.add(nodeId);
      path.push(nodeId);

      const neighbors = graph.get(nodeId) || [];
      for (const neighbor of neighbors) {
        dfs(neighbor, path);
      }

      path.pop();
      recursionStack.delete(nodeId);
    };

    for (const node of Array.from(graph.keys())) {
      if (!visited.has(node)) {
        dfs(node, []);
      }
    }

    const storeState = useProjectMapStore.getState();
    const stats = storeState.getStats();
    if (stats) {
      storeState.setStats({ ...stats, circularDependencies: cycles.length });
    }

    if (cycles.length > 0) {
      notificationService.notify(
        '⚠ Circular Dependencies Detected',
        `${cycles.length} dependency cycle${cycles.length > 1 ? 's' : ''} found.`,
        'warning',
        'Project Map'
      );
    }

    return cycles;
  }

  getSuggestedName(): string {
    const workspaceStore = useWorkspaceStore.getState();
    return workspaceStore.workspacePath?.split(/[/\\]/).pop() || 'Project';
  }

  dispose() {
    this.parsedFileCache.clear();
  }
}

export const projectMapService = ProjectMapService.getInstance();