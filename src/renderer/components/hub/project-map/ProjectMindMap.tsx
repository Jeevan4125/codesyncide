// src/renderer/components/hub/project-map/ProjectMindMap.tsx

import React, { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Handle,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  MiniMap,
  Panel,
  ConnectionLineType,
  MarkerType,
  Position,
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  ProjectMapNode,
  ProjectMapEdge,
  ProjectMapFilter,
  ProjectMapNodeType,
  ProjectMapNodeData,
  ProjectMapEdgeType,
} from '../../../types/projectMap';
import { useProjectMapStore } from '../../../store/projectMapStore';

interface ProjectMindMapProps {
  nodes: ProjectMapNode[];
  edges: ProjectMapEdge[];
  selectedNodeId: string | null;
  filter: ProjectMapFilter;
  onNodeSelect: (id: string | null) => void;
  fitSignal?: boolean;
}

// ============================================================
// STYLE CONSTANTS - NO GLOW
// ============================================================

const nodeColors: Record<ProjectMapNodeType, string> = {
  project: '#3b82f6',
  branch: '#8b5cf6',
  folder: '#f59e0b',
  file: '#6b7280',
  component: '#10b981',
  service: '#3b82f6',
  store: '#8b5cf6',
  api: '#a855f7',
  electron: '#ef4444',
  config: '#f59e0b',
  test: '#22d3ee',
};

const nodeIcons: Record<ProjectMapNodeType, string> = {
  project: '⚡',
  branch: '📂',
  folder: '📁',
  file: '📄',
  component: '⚛',
  service: '⚙',
  store: '🧠',
  api: '🌐',
  electron: '🖥',
  config: '📦',
  test: '🧪',
};

const edgeStyleByType: Record<
  ProjectMapEdgeType,
  { color: string; width: number; dash?: string; labelText?: string; edgeType: 'smoothstep' | 'bezier' | 'straight' }
> = {
  contains: { color: '#64748b', width: 1.5, edgeType: 'smoothstep' },
  imports: { color: '#f59e0b', width: 2, dash: '6 4', labelText: 'imports', edgeType: 'bezier' },
  uses: { color: '#22d3ee', width: 2, dash: '2 3', labelText: 'uses', edgeType: 'bezier' },
  exports: { color: '#10b981', width: 2, labelText: 'exports', edgeType: 'smoothstep' },
  depends_on: { color: '#ef4444', width: 2.5, labelText: 'depends on', edgeType: 'bezier' },
};

const getNodeColor = (type: ProjectMapNodeType, isSelected: boolean, isHighlighted: boolean): string => {
  if (isSelected) return '#3b82f6';
  if (isHighlighted) return '#60a5fa';
  return nodeColors[type] || '#6b7280';
};

// ============================================================
// SUBTREE-WIDTH TREE LAYOUT
// ============================================================

const MIN_LEAF_WIDTH = 150;
const LEVEL_HEIGHT = 130;
const ROW_HEIGHT = 85;
const ROW_WRAP_THRESHOLD = 8;
const MAX_ROW_ITEMS = 10;

interface LayoutNode {
  id: string;
  children: LayoutNode[];
}

interface Positioned {
  x: number;
  y: number;
}

function buildLayoutTree(
  nodeId: string,
  childrenByParent: Map<string, string[]>,
  visited: Set<string>
): LayoutNode {
  visited.add(nodeId);
  const childIds = childrenByParent.get(nodeId) || [];
  const children: LayoutNode[] = [];
  for (const childId of childIds) {
    if (visited.has(childId)) continue;
    children.push(buildLayoutTree(childId, childrenByParent, visited));
  }
  return { id: nodeId, children };
}

function isAllLeaves(node: LayoutNode): boolean {
  return node.children.length > 0 && node.children.every((c) => c.children.length === 0);
}

function computeSubtreeWidth(node: LayoutNode, widthCache: Map<string, number>): number {
  if (node.children.length === 0) {
    widthCache.set(node.id, MIN_LEAF_WIDTH);
    return MIN_LEAF_WIDTH;
  }

  if (isAllLeaves(node) && node.children.length > ROW_WRAP_THRESHOLD) {
    const itemsPerRow = Math.min(node.children.length, MAX_ROW_ITEMS);
    const rowWidth = itemsPerRow * MIN_LEAF_WIDTH;
    widthCache.set(node.id, Math.max(MIN_LEAF_WIDTH, rowWidth));
    return rowWidth;
  }

  const childWidths = node.children.map((c) => computeSubtreeWidth(c, widthCache));
  const width = Math.max(MIN_LEAF_WIDTH, childWidths.reduce((a, b) => a + b, 0));
  widthCache.set(node.id, width);
  return width;
}

function placeSubtree(
  node: LayoutNode,
  centerX: number,
  depth: number,
  widthCache: Map<string, number>,
  positions: Map<string, Positioned>
) {
  positions.set(node.id, { x: centerX, y: depth * LEVEL_HEIGHT });

  if (node.children.length === 0) return;

  if (isAllLeaves(node) && node.children.length > ROW_WRAP_THRESHOLD) {
    const itemsPerRow = Math.min(node.children.length, MAX_ROW_ITEMS);
    const parentY = depth * LEVEL_HEIGHT;

    for (let rowStart = 0; rowStart < node.children.length; rowStart += itemsPerRow) {
      const rowChildren = node.children.slice(rowStart, rowStart + itemsPerRow);
      const rowIndex = Math.floor(rowStart / itemsPerRow);
      const rowY = parentY + LEVEL_HEIGHT + rowIndex * ROW_HEIGHT;
      const totalRowWidth = rowChildren.length * MIN_LEAF_WIDTH;
      let cursor = centerX - totalRowWidth / 2;

      rowChildren.forEach((child) => {
        const childCenterX = cursor + MIN_LEAF_WIDTH / 2;
        cursor += MIN_LEAF_WIDTH;
        positions.set(child.id, { x: childCenterX, y: rowY });
      });
    }
    return;
  }

  const childWidths = node.children.map((c) => widthCache.get(c.id) || MIN_LEAF_WIDTH);
  const totalWidth = childWidths.reduce((a, b) => a + b, 0);
  let cursor = centerX - totalWidth / 2;

  node.children.forEach((child, idx) => {
    const w = childWidths[idx];
    const childCenterX = cursor + w / 2;
    cursor += w;
    placeSubtree(child, childCenterX, depth + 1, widthCache, positions);
  });
}

function layoutHierarchy(
  roots: string[],
  childrenByParent: Map<string, string[]>
): Map<string, Positioned> {
  const positions = new Map<string, Positioned>();
  const visited = new Set<string>();
  const widthCache = new Map<string, number>();

  const trees = roots.map((rootId) => buildLayoutTree(rootId, childrenByParent, visited));
  trees.forEach((t) => computeSubtreeWidth(t, widthCache));

  let cursor = 0;
  const gapBetweenRoots = 200;
  trees.forEach((tree) => {
    const w = widthCache.get(tree.id) || MIN_LEAF_WIDTH;
    const centerX = cursor + w / 2;
    placeSubtree(tree, centerX, 0, widthCache, positions);
    cursor += w + gapBetweenRoots;
  });

  return positions;
}

// ============================================================
// COMPONENT - NO GLOW
// ============================================================

const ProjectMindMap: React.FC<ProjectMindMapProps> = ({
  nodes: allNodes,
  edges: allEdges,
  selectedNodeId,
  filter,
  onNodeSelect,
  fitSignal,
}) => {
  const [reactFlowInstance, setReactFlowInstance] = useState<any>(null);
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState([]);
  const fitTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Preserve user-dragged positions across data refreshes: id -> position
  const userPositionsRef = useRef<Map<string, Positioned>>(new Map());
  // True while a node drag is in progress — blocks expensive rebuilds until release
  const isDraggingRef = useRef(false);

  const { getConnectedNodeIds } = useProjectMapStore();

  const selectedConnections = useMemo(() => {
    if (!selectedNodeId) return null;
    return useProjectMapStore.getState().getConnectedNodeIds(selectedNodeId);
  }, [selectedNodeId, allEdges]);

  const buildFlowNodes = useCallback(() => {
    const store = useProjectMapStore.getState();
    const filteredNodes = store.getFilteredNodes(filter);
    const filteredIds = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = store.getFilteredEdges(filter, filteredIds);

    const flowNodes: Node<ProjectMapNodeData>[] = [];
    const flowEdges: Edge[] = [];

    if (filteredNodes.length === 0) {
      return { nodes: flowNodes, edges: flowEdges };
    }

    const nodeById = new Map(filteredNodes.map((n) => [n.id, n]));
    const childrenByParent = new Map<string, string[]>();
    filteredNodes.forEach((n) => {
      if (n.parentId && nodeById.has(n.parentId)) {
        const list = childrenByParent.get(n.parentId) || [];
        list.push(n.id);
        childrenByParent.set(n.parentId, list);
      }
    });
    childrenByParent.forEach((childIds) => {
      childIds.sort((a, b) => {
        const na = nodeById.get(a)!;
        const nb = nodeById.get(b)!;
        if (na.type === 'folder' && nb.type !== 'folder') return -1;
        if (nb.type === 'folder' && na.type !== 'folder') return 1;
        return na.label.localeCompare(nb.label);
      });
    });

    const roots = filteredNodes.filter((n) => n.type === 'project').map((n) => n.id);
    const computedPositions =
      roots.length > 0 ? layoutHierarchy(roots, childrenByParent) : new Map<string, Positioned>();

    let orphanIndex = 0;
    const getPosition = (nodeId: string): Positioned => {
      const preserved = userPositionsRef.current.get(nodeId);
      if (preserved) return preserved;

      const computed = computedPositions.get(nodeId);
      if (computed) return computed;

      const idx = orphanIndex++;
      return { x: (idx % 6) * 180, y: 900 + Math.floor(idx / 6) * 100 };
    };

    filteredNodes.forEach((node) => {
      const pos = getPosition(node.id);
      const isSelected = selectedNodeId === node.id;
      const isHighlighted = !!selectedConnections && selectedConnections.has(node.id) && !isSelected;
      const isDimmed = !!selectedConnections && !selectedConnections.has(node.id);

      const nodeColor = getNodeColor(node.type, isSelected, isHighlighted);
      const isProject = node.type === 'project';
      const isBranch = node.type === 'branch';
      const isFolder = node.type === 'folder';

      let width = 'auto';
      let padding = '6px 10px';
      let fontSize = '10px';
      let fontWeight = 'normal';
      let minWidth = '90px';
      let height = 'auto';

      if (isProject) {
        width = '200px'; minWidth = '200px'; padding = '16px 24px';
        fontSize = '16px'; fontWeight = 'bold'; height = '70px';
      } else if (isBranch) {
        width = '140px'; minWidth = '140px'; padding = '10px 16px';
        fontSize = '12px'; fontWeight = '600'; height = '50px';
      } else if (isFolder) {
        width = '120px'; minWidth = '120px'; padding = '8px 12px';
        fontSize = '11px'; fontWeight = '500'; height = '40px';
      }

      const tooltipLines = [node.label.replace(/^[^\s]+\s/, '')];
      tooltipLines.push(`Type: ${node.type}`);
      if (node.metadata?.imports !== undefined) tooltipLines.push(`Imports: ${node.metadata.imports}`);
      if (node.metadata?.importedBy !== undefined) tooltipLines.push(`Imported by: ${node.metadata.importedBy}`);
      if (node.metadata?.exports !== undefined) tooltipLines.push(`Exports: ${node.metadata.exports}`);
      if (node.path) tooltipLines.push(node.path);

      // NO GLOW: simple shadow only
      let boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
      if (isSelected) {
        boxShadow = '0 2px 8px rgba(0,0,0,0.3)';
      } else if (isHighlighted) {
        boxShadow = '0 2px 6px rgba(0,0,0,0.25)';
      }

      flowNodes.push({
        id: node.id,
        type: 'default',
        position: pos,
        dragHandle: '.node-drag-handle',
        data: {
          label: node.label,
          type: node.type,
          metadata: node.metadata,
          path: node.path,
          isProject,
          isBranch,
          isSelected,
          isHighlighted,
          isDimmed,
        },
        style: {
          background: nodeColor,
          color: '#fff',
          borderRadius: isProject ? '16px' : isBranch ? '12px' : '8px',
          padding,
          border: isSelected ? '2px solid #fff' : '1px solid transparent',
          boxShadow,
          fontSize,
          fontWeight,
          width,
          minWidth,
          height,
          maxWidth: '280px',
          textAlign: 'center',
          transition: 'all 0.2s ease',
          cursor: 'grab',
          opacity: isDimmed && !isProject ? 0.3 : 1,
          zIndex: isSelected ? 10 : isProject ? 5 : 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        draggable: true,
        title: tooltipLines.join('\n'),
      } as Node<ProjectMapNodeData>);
    });

    filteredEdges.forEach((edge) => {
      if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) return;

      const style = edgeStyleByType[edge.type];
      const isSelfHighlighted =
        !!selectedNodeId && (edge.source === selectedNodeId || edge.target === selectedNodeId);

      const strokeWidth = isSelfHighlighted ? style.width + 1.25 : style.width;
      const opacity = selectedNodeId && !isSelfHighlighted ? (edge.type === 'contains' ? 0.12 : 0.15) : edge.type === 'contains' ? 0.55 : 1;
      const strokeColor = isSelfHighlighted && edge.type === 'contains' ? '#60a5fa' : style.color;

      flowEdges.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: style.edgeType,
        animated: isSelfHighlighted && edge.type !== 'contains',
        label: style.labelText && (isSelfHighlighted || !selectedNodeId) ? style.labelText : undefined,
        labelStyle: { fontSize: 8, fill: style.color, fontWeight: 600 },
        labelBgStyle: { fill: 'rgba(15,15,20,0.75)' },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
        style: {
          stroke: strokeColor,
          strokeWidth,
          opacity,
          ...(style.dash && { strokeDasharray: style.dash }),
        },
        markerEnd:
          edge.type === 'contains'
            ? undefined
            : {
                type: MarkerType.ArrowClosed,
                width: 12,
                height: 12,
                color: strokeColor,
              },
        zIndex: edge.type === 'contains' ? 0 : 1,
      });
    });

    return { nodes: flowNodes, edges: flowEdges };
  }, [filter, selectedNodeId, selectedConnections]);

  // Lightweight: only move the dragged node + let RF redraw connected edges live.
  // No store/layout recompute happens here, which is what removes drag lag.
  const onNodesChangeWrapped = useCallback(
    (changes: any) => {
      onNodesChange(changes);
      changes.forEach((c: any) => {
        if (c.type === 'position' && c.position) {
          userPositionsRef.current.set(c.id, c.position);
        }
      });
    },
    [onNodesChange]
  );

  const onNodeDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const onNodeDragStop = useCallback(() => {
    isDraggingRef.current = false;
    // Reconcile once, after release, so styles/highlights catch up to any
    // selection state — cheap because it's a single call, not per-frame.
    const { nodes, edges } = buildFlowNodes();
    setRfNodes(nodes);
    setRfEdges(edges);
  }, [buildFlowNodes, setRfNodes, setRfEdges]);

  useEffect(() => {
    if (allNodes.length === 0) {
      setRfNodes([]);
      setRfEdges([]);
      return;
    }
    if (isDraggingRef.current) return; // never rebuild mid-drag

    const { nodes, edges } = buildFlowNodes();
    setRfNodes(nodes);
    setRfEdges(edges);

    if (fitTimeoutRef.current) clearTimeout(fitTimeoutRef.current);
    fitTimeoutRef.current = setTimeout(() => {
      if (reactFlowInstance && nodes.length > 0) {
        reactFlowInstance.fitView({ padding: 0.2, duration: 500, minZoom: 0.1, maxZoom: 1.2 });
      }
    }, 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allNodes, allEdges, buildFlowNodes, setRfNodes, setRfEdges, reactFlowInstance]);

  // Refit when the parent's fullscreen state (or any external signal) flips
  useEffect(() => {
    if (!reactFlowInstance) return;
    const t = setTimeout(() => {
      reactFlowInstance.fitView({ padding: 0.2, duration: 300, minZoom: 0.1, maxZoom: 1.2 });
    }, 120);
    return () => clearTimeout(t);
  }, [fitSignal, reactFlowInstance]);

  useEffect(() => {
    return () => {
      if (fitTimeoutRef.current) clearTimeout(fitTimeoutRef.current);
    };
  }, []);

  const onNodeClick = useCallback(
    (event: React.MouseEvent, node: Node) => onNodeSelect(node.id),
    [onNodeSelect]
  );
  const onPaneClick = useCallback(() => onNodeSelect(null), [onNodeSelect]);

  const onNodeDoubleClick = useCallback((event: React.MouseEvent, node: Node) => {
    const data = node.data as ProjectMapNodeData;
    if (data.path && data.type !== 'project' && data.type !== 'branch' && data.type !== 'folder') {
      window.dispatchEvent(new CustomEvent('openFileByPath', { detail: { path: data.path } }));
    }
  }, []);

  const handleStyle = {
    width: 9,
    height: 9,
    background: '#3b82f6',
    border: '1.5px solid rgba(255,255,255,0.7)',
    borderRadius: '50%',
    opacity: 0.55,
    cursor: 'crosshair',
    transition: 'opacity 0.15s ease, transform 0.15s ease',
  };

  const nodeTypes = useMemo(
    () => ({
      default: ({ data }: { data: ProjectMapNodeData }) => {
        const icon = nodeIcons[data.type] || '📄';
        const isProject = data.isProject;
        const isBranch = data.isBranch;
        const isFolder = data.type === 'folder';

        return (
          <div className="node-drag-handle flex flex-col items-center justify-center w-full h-full relative group">
            {/* Connection handles — drag these (not the body) to join two nodes */}
            <Handle type="target" position={Position.Top} id="top" style={handleStyle} className="hover:!opacity-100 hover:!scale-125" />
            <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyle} className="hover:!opacity-100 hover:!scale-125" />
            <Handle type="source" position={Position.Right} id="right" style={handleStyle} className="hover:!opacity-100 hover:!scale-125" />
            <Handle type="target" position={Position.Left} id="left" style={handleStyle} className="hover:!opacity-100 hover:!scale-125" />

            <div className="text-center pointer-events-none">
              {isProject ? (
                <>
                  <div className="text-xl mb-0.5">{icon}</div>
                  <div className="font-bold text-white text-sm leading-tight">
                    {data.label.replace(/^[^\s]+\s/, '')}
                  </div>
                  {data.metadata?.fileCount !== undefined && data.metadata.fileCount > 0 && (
                    <div className="text-[8px] opacity-70 mt-0.5">{data.metadata.fileCount} files</div>
                  )}
                </>
              ) : isBranch ? (
                <>
                  <div className="text-lg mb-0.5">{icon}</div>
                  <div className="font-semibold text-white text-xs leading-tight">
                    {data.label.replace(/^[^\s]+\s/, '')}
                  </div>
                  {data.metadata?.fileCount !== undefined && data.metadata.fileCount > 0 && (
                    <div className="text-[7px] opacity-50 mt-0.5">{data.metadata.fileCount} files</div>
                  )}
                </>
              ) : isFolder ? (
                <>
                  <div className="text-base">{icon}</div>
                  <div className="font-medium text-white text-[9px] leading-tight truncate max-w-[80px]">
                    {data.label.replace(/^[^\s]+\s/, '')}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm">{icon}</div>
                  <div className="font-medium text-white text-[8px] leading-tight truncate max-w-[70px]">
                    {data.label.replace(/^[^\s]+\s/, '')}
                  </div>
                  {data.metadata?.lines !== undefined && data.metadata.lines > 0 && (
                    <div className="text-[6px] opacity-40 mt-0.5">{data.metadata.lines}L</div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      },
    }),
    []
  );

  if (allNodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center">
          <div className="text-sm">No project data available</div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodesChange={onNodesChangeWrapped}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onNodeDoubleClick={onNodeDoubleClick}
        onNodeDragStart={onNodeDragStart}
        onNodeDragStop={onNodeDragStop}
        onInit={setReactFlowInstance}
        nodeTypes={nodeTypes}
        connectionLineType={ConnectionLineType.Bezier}
        fitView={false}
        minZoom={0.1}
        maxZoom={2}
        nodesDraggable
        elementsSelectable
        style={{ backgroundColor: 'transparent' }}
        defaultEdgeOptions={{ type: 'smoothstep', animated: false }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="rgba(255,255,255,0.03)" gap={30} size={1} />
        <Controls
          showZoom
          showFitView
          showInteractive
          position="bottom-left"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background)',
            border: '1px solid var(--vsc-side-bar-border)',
            borderRadius: '8px',
            color: 'var(--vsc-foreground)',
          }}
        />
        <MiniMap
          style={{
            backgroundColor: 'var(--vsc-sideBar-background)',
            border: '1px solid var(--vsc-side-bar-border)',
            borderRadius: '8px',
            position: 'absolute',
            bottom: 20,
            right: 20,
          }}
          nodeColor={(node) => {
            const type = (node.data?.type as ProjectMapNodeType) || 'file';
            return nodeColors[type] || '#6b7280';
          }}
          maskColor="rgba(0,0,0,0.3)"
          nodeStrokeWidth={1}
        />
        <Panel position="top-right">
          <div
            className="text-[9px] bg-sideBar-background/80 border border-side-bar-border/50 rounded-lg px-3 py-2 space-y-1"
            style={{ backdropFilter: 'blur(4px)' }}
          >
            <div className="font-semibold text-secondary/70 mb-1">Legend</div>
            <div className="flex items-center gap-1.5">
              <span style={{ width: 12, height: 2, background: edgeStyleByType.contains.color, display: 'inline-block' }} />
              <span className="text-secondary/60">Contains</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span style={{ width: 12, height: 2, background: edgeStyleByType.imports.color, display: 'inline-block', borderTop: '2px dashed ' + edgeStyleByType.imports.color }} />
              <span className="text-secondary/60">Imports</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span style={{ width: 12, height: 2, background: edgeStyleByType.uses.color, display: 'inline-block' }} />
              <span className="text-secondary/60">Uses</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span style={{ width: 12, height: 2, background: edgeStyleByType.exports.color, display: 'inline-block' }} />
              <span className="text-secondary/60">Exports</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span style={{ width: 12, height: 2, background: edgeStyleByType.depends_on.color, display: 'inline-block' }} />
              <span className="text-secondary/60">Depends On</span>
            </div>
          </div>
        </Panel>
        <Panel position="bottom-center">
          <div className="text-[8px] text-secondary/30 bg-sideBar-background/50 px-3 py-1 rounded-full">
            {rfNodes.length} nodes • {rfEdges.length} connections
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
};

export default ProjectMindMap;