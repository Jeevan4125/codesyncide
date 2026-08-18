// src/renderer/components/hub/project-map/ProjectGraph.tsx

import React, { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { ProjectMapNode, ProjectMapEdge, ProjectMapFilter } from '../../../types/projectMap';
import { useProjectMapStore } from '../../../store/projectMapStore';

interface ProjectGraphProps {
  nodes: ProjectMapNode[];
  edges: ProjectMapEdge[];
  selectedNodeId: string | null;
  filter: ProjectMapFilter;
  onNodeSelect: (id: string | null) => void;
}

const ProjectGraph: React.FC<ProjectGraphProps> = ({
  nodes: allNodes,
  edges: allEdges,
  selectedNodeId,
  filter,
  onNodeSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);

  // Filter nodes and edges
  const { filteredNodes, filteredEdges } = useMemo(() => {
    const store = useProjectMapStore.getState();
    const filtered = store.getFilteredNodes(filter);
    const filteredIds = new Set(filtered.map(n => n.id));
    const edges = store.getFilteredEdges(filter, filteredIds);
    return { filteredNodes: filtered, filteredEdges: edges };
  }, [allNodes, allEdges, filter]);

  // Layout nodes in a hierarchy
  const layoutNodes = useCallback(() => {
    const container = containerRef.current;
    if (!container) return new Map();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const nodeMap = new Map(filteredNodes.map(n => [n.id, n]));
    const positions = new Map<string, { x: number; y: number }>();

    // Group by type for better visualization
    const groups = {
      project: filteredNodes.filter(n => n.type === 'project'),
      folder: filteredNodes.filter(n => n.type === 'folder'),
      component: filteredNodes.filter(n => n.type === 'component'),
      service: filteredNodes.filter(n => n.type === 'service'),
      api: filteredNodes.filter(n => n.type === 'api'),
      file: filteredNodes.filter(n => n.type === 'file'),
    };

    // Simple grid layout by type
    const padding = 40;
    const types = ['project', 'folder', 'component', 'service', 'api', 'file'];
    const typeOrder = ['project', 'folder', 'component', 'service', 'api', 'file'];
    
    let currentY = padding;
    const rowHeight = Math.min((height - padding * 2) / types.length, 100);

    types.forEach((type) => {
      const nodes = groups[type as keyof typeof groups] || [];
      if (nodes.length === 0) return;

      const spacing = Math.min((width - padding * 2) / nodes.length, 120);
      const totalWidth = nodes.length * spacing;
      const startX = (width - totalWidth) / 2 + spacing / 2;

      nodes.forEach((node, index) => {
        positions.set(node.id, {
          x: startX + index * spacing,
          y: currentY + rowHeight / 2,
        });
      });

      currentY += rowHeight;
    });

    return positions;
  }, [filteredNodes]);

  // Draw graph
  const drawGraph = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Clear
    ctx.clearRect(0, 0, width, height);

    // Get positions
    const positions = layoutNodes();
    const nodeMap = new Map(filteredNodes.map(n => [n.id, n]));

    // Draw edges
    filteredEdges.forEach(edge => {
      const sourcePos = positions.get(edge.source);
      const targetPos = positions.get(edge.target);
      if (!sourcePos || !targetPos) return;

      const isHighlighted =
        selectedNodeId &&
        (edge.source === selectedNodeId || edge.target === selectedNodeId);

      ctx.beginPath();
      ctx.moveTo(sourcePos.x, sourcePos.y);
      ctx.lineTo(targetPos.x, targetPos.y);

      ctx.strokeStyle = isHighlighted
        ? 'rgba(59, 130, 246, 0.8)'
        : 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = isHighlighted ? 2 : 1;
      ctx.stroke();

      // Draw arrow
      const angle = Math.atan2(targetPos.y - sourcePos.y, targetPos.x - sourcePos.x);
      const arrowSize = 6;
      const arrowX = targetPos.x - 12 * Math.cos(angle);
      const arrowY = targetPos.y - 12 * Math.sin(angle);

      ctx.beginPath();
      ctx.moveTo(arrowX + arrowSize * Math.cos(angle - 0.5), arrowY + arrowSize * Math.sin(angle - 0.5));
      ctx.lineTo(arrowX, arrowY);
      ctx.lineTo(arrowX + arrowSize * Math.cos(angle + 0.5), arrowY + arrowSize * Math.sin(angle + 0.5));
      ctx.strokeStyle = isHighlighted
        ? 'rgba(59, 130, 246, 0.8)'
        : 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Draw nodes
    filteredNodes.forEach(node => {
      const pos = positions.get(node.id);
      if (!pos) return;

      const isSelected = selectedNodeId === node.id;
      const isHovered = hoveredNode === node.id;
      const isHighlighted = selectedNodeId &&
        (filteredEdges.some(e => e.source === selectedNodeId && e.target === node.id) ||
         filteredEdges.some(e => e.target === selectedNodeId && e.source === node.id));

      const radius = node.type === 'project' ? 30 : node.type === 'folder' ? 24 : 18;
      const finalRadius = isSelected ? radius * 1.3 : isHovered ? radius * 1.15 : radius;

      // Node color based on type
      const getColor = (type: string): string => {
        switch (type) {
          case 'project': return 'rgba(59, 130, 246, 0.8)';
          case 'folder': return 'rgba(251, 191, 36, 0.7)';
          case 'component': return 'rgba(52, 211, 153, 0.7)';
          case 'service': return 'rgba(96, 165, 250, 0.7)';
          case 'api': return 'rgba(167, 139, 250, 0.7)';
          default: return 'rgba(255, 255, 255, 0.4)';
        }
      };

      // Shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
      ctx.shadowBlur = isSelected ? 20 : 10;

      // Glow for selected
      if (isSelected) {
        ctx.shadowColor = 'rgba(59, 130, 246, 0.5)';
        ctx.shadowBlur = 30;
      }

      // Circle
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, finalRadius, 0, Math.PI * 2);

      const color = getColor(node.type);
      ctx.fillStyle = isSelected
        ? 'rgba(59, 130, 246, 0.9)'
        : isHighlighted
          ? 'rgba(59, 130, 246, 0.6)'
          : color;
      ctx.fill();

      // Border
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isSelected
        ? 'rgba(255, 255, 255, 0.9)'
        : isHovered
          ? 'rgba(255, 255, 255, 0.4)'
          : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = isSelected ? 3 : 1;
      ctx.stroke();

      // Icon
      const getIcon = (type: string): string => {
        switch (type) {
          case 'project': return '📦';
          case 'folder': return '📁';
          case 'component': return '⚛';
          case 'service': return '⚙';
          case 'api': return '🌐';
          default: return '📄';
        }
      };

      ctx.font = `${finalRadius * 0.7}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(getIcon(node.type), pos.x, pos.y + 1);

      // Label
      if (finalRadius > 20) {
        ctx.font = '8px system-ui';
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const label = node.label.length > 15 ? node.label.slice(0, 13) + '…' : node.label;
        ctx.fillText(label, pos.x, pos.y + finalRadius + 4);
      }

      // Highlight ring for imported by
      if (isHighlighted && !isSelected) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, finalRadius + 6, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.3)';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
  }, [filteredNodes, filteredEdges, selectedNodeId, hoveredNode, layoutNodes]);

  // Handle mouse events for selection
  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const positions = layoutNodes();

    // Find clicked node
    let clickedNode: string | null = null;
    let minDist = 30;

    filteredNodes.forEach(node => {
      const pos = positions.get(node.id);
      if (!pos) return;

      const dist = Math.sqrt((pos.x - x) ** 2 + (pos.y - y) ** 2);
      const radius = node.type === 'project' ? 30 : node.type === 'folder' ? 24 : 18;
      if (dist < radius + 5 && dist < minDist) {
        minDist = dist;
        clickedNode = node.id;
      }
    });

    onNodeSelect(clickedNode);
  }, [filteredNodes, layoutNodes, onNodeSelect]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const positions = layoutNodes();
    let hovered: string | null = null;
    let minDist = 30;

    filteredNodes.forEach(node => {
      const pos = positions.get(node.id);
      if (!pos) return;

      const dist = Math.sqrt((pos.x - x) ** 2 + (pos.y - y) ** 2);
      const radius = node.type === 'project' ? 30 : node.type === 'folder' ? 24 : 18;
      if (dist < radius + 5 && dist < minDist) {
        minDist = dist;
        hovered = node.id;
      }
    });

    if (hovered !== hoveredNode) {
      setHoveredNode(hovered);
      canvas.style.cursor = hovered ? 'pointer' : 'default';
    }
  }, [filteredNodes, layoutNodes, hoveredNode]);

  // Redraw on changes
  useEffect(() => {
    drawGraph();
  }, [drawGraph]);

  // Handle resize
  useEffect(() => {
    const handleResize = () => drawGraph();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [drawGraph]);

  return (
    <div ref={containerRef} className="w-full h-full relative overflow-hidden">
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          setHoveredNode(null);
          if (canvasRef.current) {
            canvasRef.current.style.cursor = 'default';
          }
        }}
      />
      <div className="absolute bottom-2 right-2 text-[8px] text-secondary/30">
        {filteredNodes.length} nodes • {filteredEdges.length} edges
      </div>
    </div>
  );
};

export default ProjectGraph;