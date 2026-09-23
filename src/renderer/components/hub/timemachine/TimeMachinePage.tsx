// src/renderer/components/hub/timemachine/TimeMachinePage.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { useSnapshotStore } from '../../../store/snapshotStore';
import { snapshotService } from '../../../services/snapshotService';
import Timeline from './Timeline';
import SnapshotCompare from './SnapshotCompare';
import { Clock, File, GitBranch } from 'lucide-react';

const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const formatTime = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const isToday = (timestamp: number) => {
  const d = new Date(timestamp);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

const dispatchHubNavigate = (detail: Record<string, unknown>) => {
  window.dispatchEvent(new CustomEvent('codesync-hub-navigate', { detail }));
};

const TimeMachinePage: React.FC = () => {
  const { snapshots, getLatestSnapshot, getSnapshot } = useSnapshotStore();

  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [compareSnapshotId, setCompareSnapshotId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadSnapshots = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      await snapshotService.listSnapshots();
    } catch {
      setLoadError('Unable to load snapshot history.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const selectedSnapshot = selectedSnapshotId ? getSnapshot(selectedSnapshotId) : null;
  const pendingRestoreSnapshot = pendingRestoreId ? getSnapshot(pendingRestoreId) : null;
  const latestSnapshot = getLatestSnapshot();

  const handleSelectSnapshot = useCallback((id: string) => {
    setSelectedSnapshotId(id);
    setIsComparing(false);
  }, []);

  const handleCompare = useCallback((snapshotAId: string, snapshotBId: string) => {
    setSelectedSnapshotId(snapshotAId);
    setCompareSnapshotId(snapshotBId);
    setIsComparing(true);
  }, []);

  const requestRestore = useCallback((id: string) => {
    setRestoreError(null);
    setPendingRestoreId(id);
  }, []);

  const confirmRestore = useCallback(async () => {
    if (!pendingRestoreId) return;
    setIsRestoring(true);
    setRestoreError(null);
    try {
      const result = await snapshotService.restoreSnapshot(pendingRestoreId, {
        createSafetySnapshot: true,
      });
      if (result.success) {
        await snapshotService.listSnapshots();
        setToast('Snapshot restored successfully.');
        setPendingRestoreId(null);
        setIsComparing(false);
      } else {
        setRestoreError('Restore failed. Please try again.');
      }
    } catch {
      setRestoreError('Restore failed. Please try again.');
    } finally {
      setIsRestoring(false);
    }
  }, [pendingRestoreId]);

  const cancelRestore = useCallback(() => {
    if (isRestoring) return;
    setPendingRestoreId(null);
    setRestoreError(null);
  }, [isRestoring]);

  // ---- Loading ----
  if (isLoading) {
    return (
      <div className="h-full flex flex-col p-4">
        <h2 className="text-sm font-semibold text-primary mb-4">TIME MACHINE</h2>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-[11px] text-secondary/40 space-y-1.5">
            <div>○ Loading snapshots...</div>
            <div>○ Loading history...</div>
            <div>○ Loading project state...</div>
          </div>
        </div>
      </div>
    );
  }

  // ---- Error ----
  if (loadError) {
    return (
      <div className="h-full flex flex-col p-4">
        <h2 className="text-sm font-semibold text-primary mb-4">TIME MACHINE</h2>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="text-xs text-secondary/60 mb-3">{loadError}</div>
            <button
              type="button"
              onClick={loadSnapshots}
              className="px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- Empty ----
  if (snapshots.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center max-w-sm">
          <div className="text-sm font-semibold text-primary mb-2">TIME MACHINE</div>
          <div className="text-xs text-secondary/60">No snapshot history yet.</div>
          <div className="text-[11px] mt-1 text-secondary/40">
            Create your first snapshot to start tracking your project's development history and
            recovery points.
          </div>
          <button
            type="button"
            onClick={() => dispatchHubNavigate({ tab: 'snapshots' })}
            className="mt-3 px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            + Create Snapshot
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-4 relative">
      {/* Header */}
      <div className="mb-4 flex-shrink-0">
        <h2 className="text-sm font-semibold text-primary">TIME MACHINE</h2>
        <div className="text-[10px] text-secondary/40 mt-0.5">Project history and recovery</div>
        <div className="flex items-center gap-2 text-[10px] text-secondary/40 mt-1">
          <span>{snapshots.length} snapshots</span>
          {latestSnapshot && (
            <span>
              • Latest: {isToday(latestSnapshot.createdAt) ? 'Today' : formatDate(latestSnapshot.createdAt)},{' '}
              {formatTime(latestSnapshot.createdAt)}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 flex gap-6 min-h-0 flex-col lg:flex-row">
        {/* Timeline */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          <Timeline
            snapshots={snapshots}
            selectedId={selectedSnapshotId}
            onSelect={handleSelectSnapshot}
            onCompare={handleCompare}
          />
        </div>

        {/* Details Panel */}
        <div className="w-full lg:w-[320px] flex-shrink-0 min-w-0 overflow-y-auto">
          {isComparing && selectedSnapshot && compareSnapshotId ? (
            <SnapshotCompare
              snapshotAId={selectedSnapshot.id}
              snapshotBId={compareSnapshotId}
              onClose={() => setIsComparing(false)}
              onRestore={(id) => requestRestore(id)}
            />
          ) : selectedSnapshot ? (
            <div
              className="rounded-lg p-4"
              style={{
                backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <div className="text-sm font-medium text-primary truncate" title={selectedSnapshot.name}>
                {selectedSnapshot.isStarred && '⭐ '}
                {selectedSnapshot.name}
              </div>
              {selectedSnapshot.description && (
                <div className="text-xs text-secondary/60 mt-0.5 line-clamp-2" title={selectedSnapshot.description}>
                  {selectedSnapshot.description}
                </div>
              )}

              <div className="mt-3 space-y-2.5">
                <div>
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">
                    Created
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-secondary/70 mt-0.5">
                    <Clock size={11} />
                    {isToday(selectedSnapshot.createdAt) ? 'Today' : formatDate(selectedSnapshot.createdAt)} •{' '}
                    {formatTime(selectedSnapshot.createdAt)}
                  </div>
                </div>

                <div className="flex gap-4">
                  <div>
                    <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">
                      Files
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-secondary/70 mt-0.5">
                      <File size={11} />
                      {selectedSnapshot.fileCount}
                    </div>
                  </div>
                  {selectedSnapshot.changedFileCount > 0 && (
                    <div>
                      <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">
                        Changed
                      </div>
                      <div className="text-[10px] text-yellow-500/70 mt-0.5">
                        {selectedSnapshot.changedFileCount}
                      </div>
                    </div>
                  )}
                </div>

                {selectedSnapshot.metadata?.branch && (
                  <div>
                    <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">
                      Branch
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-secondary/70 mt-0.5">
                      <GitBranch size={11} />
                      {selectedSnapshot.metadata.branch}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => requestRestore(selectedSnapshot.id)}
                  className="flex-1 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                >
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dispatchHubNavigate({ tab: 'snapshots', snapshotId: selectedSnapshot.id })
                  }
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

      {/* Restore confirmation */}
      {pendingRestoreId && pendingRestoreSnapshot && (
        <div
          className="absolute inset-0 flex items-center justify-center z-10"
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm restore"
        >
          <div
            className="rounded-lg p-4 w-[300px]"
            style={{
              backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
              border: '1px solid var(--vsc-side-bar-border)',
            }}
          >
            <div className="text-xs font-semibold text-primary mb-2">Restore Snapshot?</div>
            <div className="text-[11px] text-secondary/70">
              You are about to restore:
              <div className="font-medium text-secondary mt-0.5 truncate" title={pendingRestoreSnapshot.name}>
                {pendingRestoreSnapshot.name}
              </div>
            </div>
            <div className="text-[10px] text-secondary/40 mt-2">
              A safety snapshot will be created automatically before restoring this version.
            </div>

            {restoreError && (
              <div className="text-[10px] text-red-400 mt-2">{restoreError}</div>
            )}

            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={cancelRestore}
                disabled={isRestoring}
                className="flex-1 py-1.5 rounded text-[11px] font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRestore}
                disabled={isRestoring}
                className="flex-1 py-1.5 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50"
              >
                {isRestoring ? 'Restoring...' : 'Restore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className="absolute bottom-4 right-4 px-3 py-1.5 rounded text-[11px] font-medium text-white bg-green-600 shadow-md z-20"
          role="status"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default TimeMachinePage;