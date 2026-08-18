// src/renderer/components/hub/timemachine/TimeMachinePage.tsx

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useSnapshotStore } from '../../../store/snapshotStore';
import { snapshotService } from '../../../services/snapshotService';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import Timeline from './Timeline';
import SnapshotCompare from './SnapshotCompare';
import { GitBranch, Clock, Calendar, File } from 'lucide-react';

const TimeMachinePage: React.FC = () => {
  const { snapshots, getLatestSnapshot, getSnapshot } = useSnapshotStore();
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [compareSnapshotId, setCompareSnapshotId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadSnapshots = async () => {
      setIsLoading(true);
      await snapshotService.listSnapshots();
      setIsLoading(false);
    };
    loadSnapshots();
  }, []);

  const selectedSnapshot = selectedSnapshotId ? getSnapshot(selectedSnapshotId) : null;
  const latestSnapshot = getLatestSnapshot();

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleSelectSnapshot = useCallback((id: string) => {
    setSelectedSnapshotId(id);
    setIsComparing(false);
  }, []);

  const handleCompare = useCallback((snapshotAId: string, snapshotBId: string) => {
    setSelectedSnapshotId(snapshotAId);
    setCompareSnapshotId(snapshotBId);
    setIsComparing(true);
  }, []);

  const handleRestore = useCallback(async (id: string) => {
    const result = await snapshotService.restoreSnapshot(id, {
      createSafetySnapshot: true,
    });
    if (result.success) {
      await snapshotService.listSnapshots();
    }
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center">
          <div className="text-sm">Loading timeline...</div>
        </div>
      </div>
    );
  }

  if (snapshots.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center">
          <div className="text-2xl mb-2">⏪</div>
          <div className="text-sm font-medium text-secondary/60">No Snapshot History</div>
          <div className="text-xs mt-1 text-secondary/40 max-w-sm">
            Create a snapshot to start your project timeline and track your development progress.
          </div>
          <button
            onClick={() => {
              const event = new CustomEvent('codesync-hub-navigate', {
                detail: { tab: 'snapshots' }
              });
              window.dispatchEvent(event);
            }}
            className="mt-3 px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            + Create Snapshot
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-4">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <h2 className="text-sm font-semibold text-primary">⏪ TIME MACHINE</h2>
        <div className="flex items-center gap-2 text-[10px] text-secondary/40">
          <span>{snapshots.length} snapshots</span>
          {latestSnapshot && (
            <span>• Latest: {formatDate(latestSnapshot.createdAt)}</span>
          )}
        </div>
      </div>

      <div className="flex-1 flex gap-6 min-h-0">
        {/* Timeline */}
        <div className="flex-1 overflow-y-auto">
          <Timeline
            snapshots={snapshots}
            selectedId={selectedSnapshotId}
            onSelect={handleSelectSnapshot}
            onCompare={handleCompare}
          />
        </div>

        {/* Details Panel */}
        <div className="w-[320px] flex-shrink-0 overflow-y-auto">
          {isComparing && selectedSnapshot && compareSnapshotId ? (
            <SnapshotCompare
              snapshotAId={selectedSnapshot.id}
              snapshotBId={compareSnapshotId}
              onClose={() => setIsComparing(false)}
              onRestore={(id) => handleRestore(id)}
            />
          ) : selectedSnapshot ? (
            <div
              className="rounded-lg p-4"
              style={{
                backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="text-sm font-medium text-primary">
                    {selectedSnapshot.isStarred && '⭐ '}
                    {selectedSnapshot.name}
                  </div>
                  {selectedSnapshot.description && (
                    <div className="text-xs text-secondary/60 mt-0.5">
                      {selectedSnapshot.description}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 text-[10px] text-secondary/40">
                  <Clock size={12} />
                  {formatDate(selectedSnapshot.createdAt)} • {formatTime(selectedSnapshot.createdAt)}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-secondary/40">
                  <File size={12} />
                  {selectedSnapshot.fileCount} files
                  {selectedSnapshot.changedFileCount > 0 && (
                    <span className="text-yellow-500/60">
                      • {selectedSnapshot.changedFileCount} changed
                    </span>
                  )}
                </div>
                {selectedSnapshot.metadata?.branch && (
                  <div className="flex items-center gap-2 text-[10px] text-secondary/40">
                    <GitBranch size={12} />
                    {selectedSnapshot.metadata.branch}
                  </div>
                )}
              </div>

              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => handleRestore(selectedSnapshot.id)}
                  className="flex-1 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                >
                  Restore
                </button>
                <button
                  onClick={() => {
                    const event = new CustomEvent('codesync-hub-navigate', {
                      detail: { tab: 'snapshots', snapshotId: selectedSnapshot.id }
                    });
                    window.dispatchEvent(event);
                  }}
                  className="px-3 py-1.5 rounded text-xs font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors"
                >
                  Details
                </button>
              </div>
            </div>
          ) : (
            <div
              className="rounded-lg p-4 text-center text-secondary/40"
              style={{
                backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <div className="text-sm">Select a snapshot</div>
              <div className="text-xs mt-1">Click a timeline point to view details</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TimeMachinePage;