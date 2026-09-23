// src/renderer/components/hub/snapshots/SnapshotPage.tsx

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useSnapshotStore } from '../../../store/snapshotStore';
import { snapshotService } from '../../../services/snapshotService';
import { CodeSyncSnapshot, SnapshotFilter, SnapshotSortField, SnapshotSortOrder } from '../../../types/snapshot';
import SnapshotCard from './SnapshotCard';
import SnapshotDetails from './SnapshotDetails';
import CreateSnapshotModal from './CreateSnapshotModal';
import SnapshotFilters from './SnapshotFilters';
import { Plus, Search, Star, Filter, SortAsc, SortDesc, RefreshCw } from 'lucide-react';

const SnapshotPage: React.FC = () => {
  const { 
    snapshots, 
    getFilteredSnapshots, 
    getSortedSnapshots, 
    getSnapshotCount, 
    getLatestSnapshot,
    isLoading: storeLoading,
    setSnapshots,
    getSnapshots
  } = useSnapshotStore();
  
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedSnapshot, setSelectedSnapshot] = useState<CodeSyncSnapshot | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [filter, setFilter] = useState<SnapshotFilter>({});
  const [sortBy, setSortBy] = useState<SnapshotSortField>('createdAt');
  const [sortOrder, setSortOrder] = useState<SnapshotSortOrder>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Load snapshots on mount
  const loadSnapshots = useCallback(async () => {
    setIsLoading(true);
    try {
      await snapshotService.listSnapshots();
    } catch (error) {
      console.error('[SnapshotPage] Failed to load snapshots:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  // Get filtered and sorted snapshots
  const filteredSnapshots = useMemo(() => {
    const filtered = getFilteredSnapshots(filter);
    return getSortedSnapshots(filtered, sortBy, sortOrder);
  }, [snapshots, filter, sortBy, sortOrder, getFilteredSnapshots, getSortedSnapshots]);

  const snapshotCount = getSnapshotCount();
  const latestSnapshot = getLatestSnapshot();

  const handleCreateSnapshot = useCallback(async (data: {
    name: string;
    description?: string;
    tags?: string[];
    taskIds?: string[];
    includeEditorState?: boolean;
  }) => {
    await snapshotService.createSnapshot(data.name, {
      description: data.description,
      tags: data.tags,
      taskIds: data.taskIds,
      includeEditorState: data.includeEditorState,
    });
    setShowCreateModal(false);
    await loadSnapshots();
  }, [loadSnapshots]);

  const handleDeleteSnapshot = useCallback(async (id: string) => {
    const snapshot = snapshots.find(s => s.id === id);
    if (!snapshot) return;

    const confirmed = window.confirm(
      `Delete Snapshot?\n\n"${snapshot.name}"\n\nThis checkpoint will be permanently removed.`
    );
    if (!confirmed) return;

    await snapshotService.deleteSnapshot(id);
    if (selectedSnapshot?.id === id) {
      setSelectedSnapshot(null);
      setShowDetails(false);
    }
    await loadSnapshots();
  }, [snapshots, selectedSnapshot, loadSnapshots]);

  const handleRestoreSnapshot = useCallback(async (id: string, files?: string[]) => {
    const result = await snapshotService.restoreSnapshot(id, {
      files,
      restoreAll: !files || files.length === 0,
      createSafetySnapshot: true,
    });

    if (result.success) {
      await loadSnapshots();
      // Dispatch refresh event for file explorer
      window.dispatchEvent(new CustomEvent('refreshExplorer'));
    }
  }, [loadSnapshots]);

  const handleOpenSnapshot = useCallback((snapshot: CodeSyncSnapshot) => {
    setSelectedSnapshot(snapshot);
    setShowDetails(true);
  }, []);

  const handleFilterChange = useCallback((newFilter: SnapshotFilter) => {
    setFilter(newFilter);
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilter({});
  }, []);

  const handleSortChange = useCallback((field: SnapshotSortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  }, [sortBy, sortOrder]);

  const activeFilterCount = Object.keys(filter).filter(key => {
    const value = filter[key as keyof SnapshotFilter];
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== '';
  }).length;

  const handleRefresh = useCallback(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  if (isLoading || storeLoading) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center">
          <div className="animate-spin text-2xl mb-2">⏳</div>
          <div className="text-sm">Loading snapshots...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-4 bg-[var(--vsc-sideBar-background)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm font-semibold text-primary whitespace-nowrap">📸 SNAPSHOTS</h2>
          {snapshotCount > 0 && (
            <span className="text-[10px] px-2 py-0.5 rounded bg-secondary/10 text-secondary/60 whitespace-nowrap">
              {snapshotCount} snapshots
            </span>
          )}
          {latestSnapshot && (
            <span className="text-[10px] text-secondary/40 truncate max-w-[200px]">
              Latest: {latestSnapshot.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={handleRefresh}
            className="p-1.5 rounded transition-colors duration-150 text-secondary hover:bg-btn-hover/30 hover:text-primary"
            title="Refresh snapshots"
          >
            <RefreshCw size={14} />
          </button>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`p-1.5 rounded transition-colors duration-150 relative ${
              showFilters || activeFilterCount > 0
                ? 'bg-btn-hover/30 text-primary'
                : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
            }`}
            title="Filter snapshots"
          >
            <Filter size={14} />
            {activeFilterCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 text-[8px] font-bold bg-blue-500 text-white rounded-full flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            onClick={() => handleSortChange(sortBy === 'createdAt' ? 'name' : 'createdAt')}
            className="p-1.5 rounded transition-colors duration-150 text-secondary hover:bg-btn-hover/30 hover:text-primary"
            title="Sort snapshots"
          >
            {sortOrder === 'asc' ? <SortAsc size={14} /> : <SortDesc size={14} />}
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3 py-1.5 rounded text-xs font-medium transition-colors duration-150
                       bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1 whitespace-nowrap"
          >
            <Plus size={14} />
            Create Snapshot
          </button>
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="mb-4 flex-shrink-0">
          <SnapshotFilters
            filter={filter}
            onChange={handleFilterChange}
            onClear={handleClearFilters}
            availableTags={snapshotService.getAvailableTags()}
          />
        </div>
      )}

      {/* Snapshot List */}
      {filteredSnapshots.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-secondary/40">
          <div className="text-center">
            {snapshotCount === 0 ? (
              <>
                <div className="text-2xl mb-2">📸</div>
                <div className="text-sm font-medium text-secondary/60">No Snapshots Yet</div>
                <div className="text-xs mt-1 text-secondary/40 max-w-xs">
                  Create your first project checkpoint to safely save and restore important project states.
                </div>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="mt-3 px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                >
                  + Create Snapshot
                </button>
              </>
            ) : (
              <>
                <div className="text-sm font-medium text-secondary/60">No snapshots match your filters</div>
                <button
                  onClick={handleClearFilters}
                  className="mt-2 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Clear Filters
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
          {filteredSnapshots.map((snapshot) => (
            <SnapshotCard
              key={snapshot.id}
              snapshot={snapshot}
              onOpen={() => handleOpenSnapshot(snapshot)}
              onDelete={() => handleDeleteSnapshot(snapshot.id)}
              onRestore={() => handleRestoreSnapshot(snapshot.id)}
              onStar={() => snapshotService.starSnapshot(snapshot.id)}
              onUnstar={() => snapshotService.unstarSnapshot(snapshot.id)}
              onRename={async (newName) => {
                await snapshotService.renameSnapshot(snapshot.id, newName);
                await loadSnapshots();
              }}
            />
          ))}
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <CreateSnapshotModal
          onSave={handleCreateSnapshot}
          onClose={() => setShowCreateModal(false)}
          suggestedNames={snapshotService.getSuggestedNames()}
        />
      )}

      {/* Details Panel */}
      {showDetails && selectedSnapshot && (
        <SnapshotDetails
          snapshot={selectedSnapshot}
          onClose={() => {
            setShowDetails(false);
            setSelectedSnapshot(null);
          }}
          onRestore={handleRestoreSnapshot}
          onDelete={handleDeleteSnapshot}
          onRename={async (id, newName) => {
            await snapshotService.renameSnapshot(id, newName);
            await loadSnapshots();
          }}
          onStar={snapshotService.starSnapshot}
          onUnstar={snapshotService.unstarSnapshot}
        />
      )}
    </div>
  );
};

export default SnapshotPage;