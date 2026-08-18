import React, { useCallback, useMemo } from 'react';
import { ProjectMapNode } from '../../../types/projectMap';
import { useProjectMapStore } from '../../../store/projectMapStore';
import { X, File, FolderOpen, Code, GitBranch, Link, ExternalLink, Plus, Camera } from 'lucide-react';

interface NodeDetailsPanelProps {
  node: ProjectMapNode;
  onClose: () => void;
}

const NodeDetailsPanel: React.FC<NodeDetailsPanelProps> = ({ node, onClose }) => {
  const { getNodeConnections, getNode } = useProjectMapStore();

  const { incoming, outgoing } = useMemo(() => {
    return getNodeConnections(node.id);
  }, [node.id, getNodeConnections]);

  const getNodeIcon = (type: string) => {
    switch (type) {
      case 'project': return '⚡';
      case 'branch': return '📂';
      case 'folder': return '📁';
      case 'component': return '⚛';
      case 'service': return '⚙';
      case 'store': return '🧠';
      case 'api': return '🌐';
      case 'electron': return '🖥';
      case 'config': return '📦';
      case 'test': return '🧪';
      default: return '📄';
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'project': return 'Project';
      case 'branch': return 'Module';
      case 'folder': return 'Folder';
      case 'component': return 'Component';
      case 'service': return 'Service';
      case 'store': return 'Store';
      case 'api': return 'API';
      case 'electron': return 'Electron';
      case 'config': return 'Config';
      case 'test': return 'Test';
      default: return 'File';
    }
  };

  const handleOpenFile = useCallback(() => {
    if (!node.path) return;
    const event = new CustomEvent('openFileByPath', {
      detail: { path: node.path }
    });
    window.dispatchEvent(event);
    onClose();
  }, [node.path, onClose]);

  const handleCreateTask = useCallback(() => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: {
        tab: 'tasks',
        action: 'create',
        title: `Refactor ${node.label}`,
        relatedFile: node.path,
      }
    });
    window.dispatchEvent(event);
    onClose();
  }, [node.label, node.path, onClose]);

  const handleCreateSnapshot = useCallback(() => {
    const event = new CustomEvent('codesync-hub-navigate', {
      detail: {
        tab: 'snapshots',
        action: 'create',
        name: `Before Refactoring ${node.label}`,
      }
    });
    window.dispatchEvent(event);
    onClose();
  }, [node.label, onClose]);

  const handleFocusDependencies = useCallback(() => {
    const event = new CustomEvent('projectMapHighlight', {
      detail: { nodeId: node.id, type: 'dependencies' }
    });
    window.dispatchEvent(event);
  }, [node.id]);

  return (
    <div
      className="rounded-lg p-3"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">{getNodeIcon(node.type)}</span>
            <span className="text-xs font-medium text-primary truncate">
              {node.label.replace(/^[^\s]+\s/, '')}
            </span>
          </div>
          <div className="text-[8px] text-secondary/40 mt-0.5">
            {getTypeLabel(node.type)}
            {node.path && node.type !== 'project' && node.type !== 'branch' && (
              <span className="ml-1 text-secondary/30">• {node.path}</span>
            )}
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-0.5 rounded hover:bg-btn-hover/30 text-secondary/40 hover:text-secondary transition-colors"
        >
          <X size={12} />
        </button>
      </div>

      {/* Metadata */}
      <div className="mt-2 grid grid-cols-3 gap-1">
        {node.metadata?.lines !== undefined && node.type !== 'project' && node.type !== 'branch' && (
          <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
            <div className="text-[9px] font-medium text-primary">{node.metadata.lines}</div>
            <div className="text-[6px] text-secondary/40">Lines</div>
          </div>
        )}
        {node.metadata?.fileCount !== undefined && (node.type === 'project' || node.type === 'branch') && (
          <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
            <div className="text-[9px] font-medium text-primary">{node.metadata.fileCount}</div>
            <div className="text-[6px] text-secondary/40">Files</div>
          </div>
        )}
        <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
          <div className="text-[9px] font-medium text-primary">{outgoing.length}</div>
          <div className="text-[6px] text-secondary/40">Dependencies</div>
        </div>
        <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
          <div className="text-[9px] font-medium text-primary">{incoming.length}</div>
          <div className="text-[6px] text-secondary/40">Used By</div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-2 flex flex-wrap gap-1">
        {node.path && node.type !== 'project' && node.type !== 'branch' && (
          <button
            onClick={handleOpenFile}
            className="px-2 py-0.5 rounded text-[8px] font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors flex items-center gap-1"
          >
            <File size={10} />
            Open File
          </button>
        )}
        <button
          onClick={handleCreateTask}
          className="px-2 py-0.5 rounded text-[8px] font-medium bg-yellow-600/20 text-yellow-400 hover:bg-yellow-600/30 transition-colors flex items-center gap-1"
        >
          <Plus size={10} />
          Create Task
        </button>
        <button
          onClick={handleCreateSnapshot}
          className="px-2 py-0.5 rounded text-[8px] font-medium bg-purple-600/20 text-purple-400 hover:bg-purple-600/30 transition-colors flex items-center gap-1"
        >
          <Camera size={10} />
          Snapshot
        </button>
        <button
          onClick={handleFocusDependencies}
          className="px-2 py-0.5 rounded text-[8px] font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors flex items-center gap-1"
        >
          <Link size={10} />
          Focus Dependencies
        </button>
      </div>

      {/* Dependencies */}
      {outgoing.length > 0 && (
        <div className="mt-2">
          <div className="text-[7px] font-semibold uppercase tracking-wider text-secondary/40 mb-0.5">
            Dependencies
          </div>
          <div className="space-y-0.5 max-h-[80px] overflow-y-auto">
            {outgoing.map((id) => {
              const node = getNode(id);
              return (
                <div key={id} className="text-[8px] text-secondary/60 truncate px-1.5 py-0.5 rounded hover:bg-btn-hover/20 flex items-center gap-1">
                  <span>→</span>
                  {node?.label || id}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Used By */}
      {incoming.length > 0 && (
        <div className="mt-1.5">
          <div className="text-[7px] font-semibold uppercase tracking-wider text-secondary/40 mb-0.5">
            Used By
          </div>
          <div className="space-y-0.5 max-h-[80px] overflow-y-auto">
            {incoming.map((id) => {
              const node = getNode(id);
              return (
                <div key={id} className="text-[8px] text-secondary/60 truncate px-1.5 py-0.5 rounded hover:bg-btn-hover/20 flex items-center gap-1">
                  <span>←</span>
                  {node?.label || id}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default NodeDetailsPanel;