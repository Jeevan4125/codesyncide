// src/renderer/components/hub/snapshots/SnapshotFilters.tsx

import React, { useCallback } from 'react';
import { SnapshotFilter } from '../../../types/snapshot';

interface SnapshotFiltersProps {
  filter: SnapshotFilter;
  onChange: (filter: SnapshotFilter) => void;
  onClear: () => void;
  availableTags: string[];
}

const SnapshotFilters: React.FC<SnapshotFiltersProps> = ({
  filter,
  onChange,
  onClear,
  availableTags,
}) => {
  const toggleStarred = useCallback(() => {
    onChange({ ...filter, starred: filter.starred ? undefined : true });
  }, [filter, onChange]);

  const toggleHasTasks = useCallback(() => {
    onChange({ ...filter, hasTasks: filter.hasTasks ? undefined : true });
  }, [filter, onChange]);

  const setDateFilter = useCallback((date: 'today' | 'week' | 'month' | undefined) => {
    onChange({ ...filter, date: filter.date === date ? undefined : date });
  }, [filter, onChange]);

  const setTagFilter = useCallback((tag: string) => {
    onChange({ ...filter, tag: filter.tag === tag ? undefined : tag });
  }, [filter, onChange]);

  const dateOptions: { value: 'today' | 'week' | 'month'; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
  ];

  const hasActiveFilters = Object.values(filter).some(v => {
    if (Array.isArray(v)) return v.length > 0;
    return v !== undefined && v !== '';
  });

  return (
    <div
      className="rounded-lg p-3 space-y-2"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60">
          Filters
        </span>
        {hasActiveFilters && (
          <button
            onClick={onClear}
            className="text-[9px] text-secondary/60 hover:text-primary transition-colors"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Quick filters */}
      <div className="flex flex-wrap gap-1">
        <button
          onClick={toggleStarred}
          className={`px-2 py-0.5 rounded text-[9px] transition-colors ${
            filter.starred
              ? 'bg-yellow-500/20 text-yellow-400'
              : 'text-secondary/60 hover:text-secondary/80'
          }`}
        >
          ⭐ Starred
        </button>
        <button
          onClick={toggleHasTasks}
          className={`px-2 py-0.5 rounded text-[9px] transition-colors ${
            filter.hasTasks
              ? 'bg-blue-600/20 text-blue-400'
              : 'text-secondary/60 hover:text-secondary/80'
          }`}
        >
          📋 With Tasks
        </button>
      </div>

      {/* Date */}
      <div>
        <div className="text-[9px] text-secondary/40 mb-1">Date</div>
        <div className="flex flex-wrap gap-1">
          {dateOptions.map((d) => (
            <button
              key={d.value}
              onClick={() => setDateFilter(filter.date === d.value ? undefined : d.value)}
              className={`px-2 py-0.5 rounded text-[9px] transition-colors ${
                filter.date === d.value
                  ? 'bg-blue-600/20 text-blue-400'
                  : 'text-secondary/60 hover:text-secondary/80'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tags */}
      {availableTags.length > 0 && (
        <div>
          <div className="text-[9px] text-secondary/40 mb-1">Tags</div>
          <div className="flex flex-wrap gap-1">
            {availableTags.map((tag) => (
              <button
                key={tag}
                onClick={() => setTagFilter(tag)}
                className={`px-2 py-0.5 rounded text-[9px] transition-colors ${
                  filter.tag === tag
                    ? 'bg-blue-600/20 text-blue-400'
                    : 'text-secondary/60 hover:text-secondary/80'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SnapshotFilters;