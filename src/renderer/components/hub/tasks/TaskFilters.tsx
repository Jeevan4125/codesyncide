// src/renderer/components/hub/tasks/TaskFilters.tsx

import React, { useCallback } from 'react';
import { TaskFilter, TaskStatus, TaskPriority } from '../../../types/task';

interface TaskFiltersProps {
  filter: TaskFilter;
  onChange: (filter: TaskFilter) => void;
  onClear: () => void;
}

const TaskFilters: React.FC<TaskFiltersProps> = ({ filter, onChange, onClear }) => {
  const toggleStatus = useCallback((status: TaskStatus) => {
    const current = filter.status || [];
    const updated = current.includes(status)
      ? current.filter(s => s !== status)
      : [...current, status];
    onChange({ ...filter, status: updated.length > 0 ? updated : undefined });
  }, [filter, onChange]);

  const togglePriority = useCallback((priority: TaskPriority) => {
    const current = filter.priority || [];
    const updated = current.includes(priority)
      ? current.filter(p => p !== priority)
      : [...current, priority];
    onChange({ ...filter, priority: updated.length > 0 ? updated : undefined });
  }, [filter, onChange]);

  const setDueFilter = useCallback((due: 'today' | 'overdue' | 'upcoming' | undefined) => {
    onChange({ ...filter, due });
  }, [filter, onChange]);

  const statuses: { value: TaskStatus; label: string }[] = [
    { value: 'todo', label: 'Todo' },
    { value: 'in-progress', label: 'In Progress' },
    { value: 'done', label: 'Done' },
  ];

  const priorities: { value: TaskPriority; label: string; icon: string }[] = [
    { value: 'critical', label: 'Critical', icon: '🚨' },
    { value: 'high', label: 'High', icon: '🔴' },
    { value: 'medium', label: 'Medium', icon: '🟡' },
    { value: 'low', label: 'Low', icon: '🟢' },
  ];

  const dueOptions: { value: 'today' | 'overdue' | 'upcoming'; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'upcoming', label: 'Upcoming' },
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

      {/* Status */}
      <div>
        <div className="text-[9px] text-secondary/40 mb-1">Status</div>
        <div className="flex flex-wrap gap-1">
          {statuses.map((s) => (
            <label
              key={s.value}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9px] cursor-pointer transition-colors
                ${filter.status?.includes(s.value)
                  ? 'bg-blue-600/20 text-blue-400'
                  : 'text-secondary/60 hover:text-secondary/80'
                }`}
            >
              <input
                type="checkbox"
                checked={filter.status?.includes(s.value) || false}
                onChange={() => toggleStatus(s.value)}
                className="w-2.5 h-2.5 accent-blue-500"
              />
              {s.label}
            </label>
          ))}
        </div>
      </div>

      {/* Priority */}
      <div>
        <div className="text-[9px] text-secondary/40 mb-1">Priority</div>
        <div className="flex flex-wrap gap-1">
          {priorities.map((p) => (
            <label
              key={p.value}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9px] cursor-pointer transition-colors
                ${filter.priority?.includes(p.value)
                  ? 'bg-blue-600/20 text-blue-400'
                  : 'text-secondary/60 hover:text-secondary/80'
                }`}
            >
              <input
                type="checkbox"
                checked={filter.priority?.includes(p.value) || false}
                onChange={() => togglePriority(p.value)}
                className="w-2.5 h-2.5 accent-blue-500"
              />
              {p.icon} {p.label}
            </label>
          ))}
        </div>
      </div>

      {/* Due */}
      <div>
        <div className="text-[9px] text-secondary/40 mb-1">Due</div>
        <div className="flex flex-wrap gap-1">
          {dueOptions.map((d) => (
            <button
              key={d.value}
              onClick={() => setDueFilter(filter.due === d.value ? undefined : d.value)}
              className={`px-2 py-0.5 rounded text-[9px] transition-colors
                ${filter.due === d.value
                  ? 'bg-blue-600/20 text-blue-400'
                  : 'text-secondary/60 hover:text-secondary/80'
                }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
export default TaskFilters;