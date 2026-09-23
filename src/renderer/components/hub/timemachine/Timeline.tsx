// src/renderer/components/hub/timemachine/Timeline.tsx

import React, { useCallback, useMemo, useState } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import { Star, GitBranch, Search } from 'lucide-react';

interface TimelineProps {
  snapshots: CodeSyncSnapshot[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCompare: (snapshotAId: string, snapshotBId: string) => void;
}

type FilterKey = 'all' | 'starred' | 'today' | 'week';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'starred', label: 'Starred' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This Week' },
];

const startOfDay = (d: Date) => {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
};

const formatTime = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const formatDateLong = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * Buckets snapshots into Today / Yesterday / named-date groups, each sorted
 * newest-first. Never mutates the source array.
 */
const groupSnapshots = (
  snapshots: CodeSyncSnapshot[]
): { label: string; items: CodeSyncSnapshot[] }[] => {
  const today = startOfDay(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const buckets = new Map<string, CodeSyncSnapshot[]>();

  // newest-first overall, then bucketed — preserves newest-first within each bucket
  const sorted = [...snapshots].sort((a, b) => b.createdAt - a.createdAt);

  for (const snap of sorted) {
    const day = startOfDay(new Date(snap.createdAt));
    let label: string;
    if (day.getTime() === today.getTime()) label = 'Today';
    else if (day.getTime() === yesterday.getTime()) label = 'Yesterday';
    else label = formatDateLong(snap.createdAt).toUpperCase();

    const existing = buckets.get(label);
    if (existing) existing.push(snap);
    else buckets.set(label, [snap]);
  }

  return Array.from(buckets.entries()).map(([label, items]) => ({ label, items }));
};

const filterSnapshots = (
  snapshots: CodeSyncSnapshot[],
  query: string,
  filter: FilterKey
): CodeSyncSnapshot[] => {
  const now = new Date();
  const today = startOfDay(now);
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const q = query.trim().toLowerCase();

  return snapshots.filter((snap) => {
    if (filter === 'starred' && !snap.isStarred) return false;
    if (filter === 'today' && startOfDay(new Date(snap.createdAt)).getTime() !== today.getTime()) {
      return false;
    }
    if (filter === 'week' && snap.createdAt < weekAgo.getTime()) return false;

    if (!q) return true;
    const haystack = [snap.name, snap.description, snap.metadata?.branch]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
};

const Timeline: React.FC<TimelineProps> = ({ snapshots, selectedId, onSelect, onCompare }) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');

  const latestId = useMemo(() => {
    if (snapshots.length === 0) return null;
    return snapshots.reduce((latest, s) => (s.createdAt > latest.createdAt ? s : latest)).id;
  }, [snapshots]);

  const filtered = useMemo(
    () => filterSnapshots(snapshots, query, filter),
    [snapshots, query, filter]
  );

  const groups = useMemo(() => groupSnapshots(filtered), [filtered]);

  const handleSelect = useCallback((id: string) => onSelect(id), [onSelect]);

  const handleCardKeyDown = useCallback(
    (id: string) => (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSelect(id);
      }
    },
    [handleSelect]
  );

  const handleCompareClick = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if (selectedId && selectedId !== id) onCompare(selectedId, id);
    },
    [selectedId, onCompare]
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Search */}
      <div className="relative flex-shrink-0">
        <Search
          size={12}
          className="absolute left-2 top-1/2 -translate-y-1/2 text-secondary/40 pointer-events-none"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search snapshots..."
          aria-label="Search snapshots"
          className="w-full pl-6 pr-2 py-1 rounded text-[11px] bg-transparent outline-none focus:ring-1 focus:ring-blue-400 text-secondary placeholder:text-secondary/40"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background)',
            border: '1px solid var(--vsc-side-bar-border)',
          }}
        />
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1 flex-shrink-0" role="group" aria-label="Filter snapshots">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.key)}
              className={`px-2 py-0.5 rounded text-[9px] font-medium transition-colors ${
                active
                  ? 'bg-blue-600/25 text-blue-400'
                  : 'text-secondary/50 hover:bg-btn-hover/20 hover:text-secondary'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Empty filtered result */}
      {groups.length === 0 && (
        <div className="text-center text-[10px] text-secondary/40 py-6">
          No snapshots match your search.
        </div>
      )}

      {/* Grouped timeline */}
      <div className="relative pl-8">
        <div
          className="absolute left-3 top-0 bottom-0 w-0.5"
          style={{ backgroundColor: 'var(--vsc-side-bar-border)' }}
        />

        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            <div className="text-[9px] font-semibold tracking-wider text-secondary/40 mb-2 -ml-8 pl-1">
              {group.label}
            </div>

            {group.items.map((snapshot) => {
              const isSelected = selectedId === snapshot.id;
              const isLatest = snapshot.id === latestId;

              return (
                <div
                  key={snapshot.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`Snapshot ${snapshot.name}${isLatest ? ', latest' : ''}${
                    snapshot.isStarred ? ', starred' : ''
                  }`}
                  className="relative mb-3 cursor-pointer transition-colors duration-150 focus:outline-none"
                  onClick={() => handleSelect(snapshot.id)}
                  onKeyDown={handleCardKeyDown(snapshot.id)}
                >
                  {/* Timeline point */}
                  <div
                    className="absolute -left-8 top-1.5 w-3.5 h-3.5 rounded-full border-2"
                    style={{
                      borderColor: isSelected ? 'var(--vsc-focusBorder)' : 'var(--vsc-side-bar-border)',
                      backgroundColor: isSelected
                        ? 'var(--vsc-focusBorder)'
                        : 'var(--vsc-sideBar-background)',
                    }}
                  />

                  {/* Card */}
                  <div
                    className={`rounded-lg px-3 py-2 transition-colors duration-150 ${
                      isSelected ? 'ring-1 ring-blue-400' : 'hover:bg-btn-hover/10'
                    }`}
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--vsc-toolbar-hoverBackground)'
                        : 'transparent',
                      border: '1px solid var(--vsc-side-bar-border)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          {snapshot.isStarred && (
                            <Star size={11} className="fill-yellow-400 text-yellow-400 flex-shrink-0" />
                          )}
                          <span
                            className={`text-xs font-medium truncate ${
                              isSelected ? 'text-primary' : 'text-secondary'
                            }`}
                            title={snapshot.name}
                          >
                            {snapshot.name}
                          </span>
                          {isLatest && (
                            <span className="flex-shrink-0 text-[7px] font-semibold tracking-wide px-1 py-[1px] rounded bg-blue-600/20 text-blue-400">
                              LATEST
                            </span>
                          )}
                        </div>

                        {snapshot.description && (
                          <div
                            className="text-[9px] text-secondary/50 mt-0.5 line-clamp-2"
                            title={snapshot.description}
                          >
                            {snapshot.description}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 mt-1 text-[9px] text-secondary/40 flex-wrap">
                          <span>{group.label === 'Today' || group.label === 'Yesterday' ? group.label : formatDateLong(snapshot.createdAt)}</span>
                          <span>•</span>
                          <span>{formatTime(snapshot.createdAt)}</span>
                          {snapshot.changedFileCount > 0 && (
                            <>
                              <span>•</span>
                              <span className="text-yellow-500/60">{snapshot.changedFileCount} changed</span>
                            </>
                          )}
                          {snapshot.metadata?.branch && (
                            <>
                              <span>•</span>
                              <span className="flex items-center gap-0.5">
                                <GitBranch size={9} />
                                {snapshot.metadata.branch}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {selectedId && selectedId !== snapshot.id && (
                        <button
                          type="button"
                          aria-label={`Compare with ${snapshot.name}`}
                          onClick={(e) => handleCompareClick(e, snapshot.id)}
                          className="flex-shrink-0 px-2 py-0.5 rounded text-[9px] font-medium bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 transition-colors"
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
        ))}
      </div>
    </div>
  );
};

export default Timeline;