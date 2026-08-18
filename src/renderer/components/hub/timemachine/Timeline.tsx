// src/renderer/components/hub/timemachine/Timeline.tsx

import React, { useCallback, useMemo } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import { Clock, Star, GitBranch } from 'lucide-react';

interface TimelineProps {
  snapshots: CodeSyncSnapshot[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCompare: (snapshotAId: string, snapshotBId: string) => void;
}

const Timeline: React.FC<TimelineProps> = ({
  snapshots,
  selectedId,
  onSelect,
  onCompare,
}) => {
  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date >= today) return 'Today';
    if (date >= yesterday) return 'Yesterday';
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

  const sortedSnapshots = useMemo(() => {
    return [...snapshots].sort((a, b) => a.createdAt - b.createdAt);
  }, [snapshots]);

  const handleSnapshotClick = useCallback((id: string) => {
    onSelect(id);
  }, [onSelect]);

  const handleCompare = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (selectedId && selectedId !== id) {
      onCompare(selectedId, id);
    }
  }, [selectedId, onCompare]);

  return (
    <div className="relative pl-8">
      {/* Timeline line */}
      <div
        className="absolute left-3 top-0 bottom-0 w-0.5"
        style={{ backgroundColor: 'var(--vsc-side-bar-border)' }}
      />

      {sortedSnapshots.map((snapshot, index) => {
        const isSelected = selectedId === snapshot.id;
        const isFirst = index === 0;
        const isLast = index === sortedSnapshots.length - 1;

        return (
          <div
            key={snapshot.id}
            className={`relative mb-6 cursor-pointer transition-all duration-150 ${
              isSelected ? 'scale-[1.02]' : 'hover:scale-[1.01]'
            }`}
            onClick={() => handleSnapshotClick(snapshot.id)}
          >
            {/* Timeline point */}
            <div
              className={`absolute -left-8 top-1.5 w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                isSelected
                  ? 'border-blue-400 bg-blue-400 shadow-lg shadow-blue-400/30'
                  : 'border-secondary/30 bg-sideBar-background hover:border-secondary/60'
              }`}
              style={{
                backgroundColor: isSelected ? 'var(--vsc-focusBorder)' : 'var(--vsc-sideBar-background)',
              }}
            />

            {/* Card */}
            <div
              className={`rounded-lg p-3 transition-all duration-150 ${
                isSelected
                  ? 'ring-1 ring-blue-400'
                  : 'hover:bg-btn-hover/10'
              }`}
              style={{
                backgroundColor: isSelected
                  ? 'var(--vsc-toolbar-hoverBackground)'
                  : 'transparent',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {snapshot.isStarred && <Star size={12} className="fill-yellow-400 text-yellow-400" />}
                    <span className={`text-xs font-medium truncate ${
                      isSelected ? 'text-primary' : 'text-secondary'
                    }`}>
                      {snapshot.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[9px] text-secondary/40">
                    <span>{formatDate(snapshot.createdAt)}</span>
                    <span>•</span>
                    <span>{formatTime(snapshot.createdAt)}</span>
                    {snapshot.changedFileCount > 0 && (
                      <>
                        <span>•</span>
                        <span className="text-yellow-500/60">
                          {snapshot.changedFileCount} changed
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {selectedId && selectedId !== snapshot.id && (
                  <button
                    onClick={(e) => handleCompare(e, snapshot.id)}
                    className="px-2 py-0.5 rounded text-[9px] font-medium bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 transition-colors"
                  >
                    Compare
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default Timeline;