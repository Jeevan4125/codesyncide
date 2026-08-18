// src/renderer/store/projectMapStore.ts

import { create } from 'zustand';
import {
  ProjectMapNode,
  ProjectMapEdge,
  ProjectMapStats,
  ProjectMapState,
  ProjectMapFilter,
  NodeConnections,
} from '../types/projectMap';

type LayoutType = 'hierarchy' | 'force' | 'mindmap';

interface ProjectMapStore extends ProjectMapState {
  // Actions
  setNodes: (nodes: ProjectMapNode[]) => void;
  setEdges: (edges: ProjectMapEdge[]) => void;
  setStats: (stats: ProjectMapStats) => void;
  setSelectedNode: (id: string | null) => void;
  setLoading: (isLoading: boolean) => void;
  setRefreshing: (isRefreshing: boolean) => void;
  setError: (error: string | null) => void;
  setLayout: (layout: LayoutType) => void;
  setViewMode: (mode: 'overview' | 'files' | 'dependencies') => void;
  setLastUpdated: (timestamp: number) => void;
  toggleNodeExpanded: (id: string) => void;
  getNode: (id: string) => ProjectMapNode | undefined;
  getNodeConnections: (id: string) => NodeConnections;
  getConnectedNodeIds: (id: string) => Set<string>;
  getEdgesForNode: (id: string) => ProjectMapEdge[];
  getFilteredNodes: (filter: ProjectMapFilter) => ProjectMapNode[];
  getFilteredEdges: (filter: ProjectMapFilter, filteredNodeIds: Set<string>) => ProjectMapEdge[];
  getStats: () => ProjectMapStats | null;
  getMostConnected: (limit?: number) => Array<{ node: ProjectMapNode; connections: number }>;
  clear: () => void;
}

const initialState: ProjectMapState = {
  nodes: [],
  edges: [],
  stats: null,
  selectedNodeId: null,
  isLoading: false,
  isRefreshing: false,
  error: null,
  lastUpdated: null,
  layout: 'hierarchy',
  viewMode: 'overview',
};

export const useProjectMapStore = create<ProjectMapStore>((set, get) => ({
  ...initialState,

  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  setStats: (stats) => set({ stats }),
  setSelectedNode: (id) => set({ selectedNodeId: id }),
  setLoading: (isLoading) => set({ isLoading }),
  setRefreshing: (isRefreshing) => set({ isRefreshing }),
  setError: (error) => set({ error }),
  setLayout: (layout) => set({ layout }),
  setViewMode: (viewMode) => set({ viewMode }),
  setLastUpdated: (timestamp) => set({ lastUpdated: timestamp }),

  toggleNodeExpanded: (id) => {
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === id ? { ...node, isExpanded: !node.isExpanded } : node
      ),
    }));
  },

  getNode: (id) => {
    return get().nodes.find((node) => node.id === id);
  },

  // Deduped incoming/outgoing node ids for a given node.
  getNodeConnections: (id) => {
    const edges = get().edges;
    const incomingSet = new Set<string>();
    const outgoingSet = new Set<string>();

    for (const e of edges) {
      if (e.target === id) incomingSet.add(e.source);
      if (e.source === id) outgoingSet.add(e.target);
    }

    return {
      incoming: Array.from(incomingSet),
      outgoing: Array.from(outgoingSet),
    };
  },

  // Convenience: the node itself + everything directly connected to it, as a Set.
  getConnectedNodeIds: (id) => {
    const { incoming, outgoing } = get().getNodeConnections(id);
    const result = new Set<string>();
    result.add(id);
    incoming.forEach((n) => result.add(n));
    outgoing.forEach((n) => result.add(n));
    return result;
  },

  // All edges touching a given node (both directions), deduped by edge id.
  getEdgesForNode: (id) => {
    const edges = get().edges;
    const seen = new Set<string>();
    const result: ProjectMapEdge[] = [];
    for (const e of edges) {
      if ((e.source === id || e.target === id) && !seen.has(e.id)) {
        seen.add(e.id);
        result.push(e);
      }
    }
    return result;
  },

  getFilteredNodes: (filter) => {
    let nodes = get().nodes;

    if (filter.types && filter.types.length > 0) {
      nodes = nodes.filter((node) => filter.types!.includes(node.type));
    }

    if (filter.search) {
      const search = filter.search.toLowerCase();

      // Keep nodes that match, PLUS their structural ancestors, so a matched
      // file doesn't end up floating with no visible parent chain.
      const matched = nodes.filter(
        (node) =>
          node.label.toLowerCase().includes(search) ||
          (node.path && node.path.toLowerCase().includes(search))
      );

      const matchedIds = new Set(matched.map((n) => n.id));
      const byId = new Map(get().nodes.map((n) => [n.id, n]));
      const keepIds = new Set(matchedIds);

      matched.forEach((node) => {
        let current = node;
        // walk up parentId chain, adding ancestors so hierarchy stays intact
        let guard = 0;
        while (current.parentId && guard < 64) {
          guard += 1;
          const parent = byId.get(current.parentId);
          if (!parent) break;
          keepIds.add(parent.id);
          current = parent;
        }
      });

      nodes = nodes.filter((node) => keepIds.has(node.id));
    }

    return nodes;
  },

  getFilteredEdges: (filter, filteredNodeIds) => {
    let edges = get().edges;

    // Only render an edge when BOTH endpoints are currently visible.
    edges = edges.filter(
      (e) => filteredNodeIds.has(e.source) && filteredNodeIds.has(e.target)
    );

    if (filter.showImports === false) {
      edges = edges.filter((e) => e.type !== 'imports');
    }
    if (filter.showContains === false) {
      edges = edges.filter((e) => e.type !== 'contains');
    }
    if (filter.showUses === false) {
      edges = edges.filter((e) => e.type !== 'uses');
    }
    if (filter.showExports === false) {
      edges = edges.filter((e) => e.type !== 'exports');
    }
    if (filter.showDependsOn === false) {
      edges = edges.filter((e) => e.type !== 'depends_on');
    }

    return edges;
  },

  getStats: () => {
    return get().stats;
  },

  getMostConnected: (limit = 5) => {
    const nodes = get().nodes;
    const edges = get().edges;

    const connectionCounts = new Map<string, number>();
    for (const node of nodes) {
      connectionCounts.set(node.id, 0);
    }
    for (const e of edges) {
      connectionCounts.set(e.source, (connectionCounts.get(e.source) || 0) + 1);
      connectionCounts.set(e.target, (connectionCounts.get(e.target) || 0) + 1);
    }

    return nodes
      .map((node) => ({
        node,
        connections: connectionCounts.get(node.id) || 0,
      }))
      .sort((a, b) => b.connections - a.connections)
      .slice(0, limit);
  },

  clear: () => {
    set(initialState);
  },
}));