// src/renderer/components/hub/tasks/QuickAddTask.tsx

import React, { useState, useCallback, useRef, useEffect } from 'react';
import type { FormEvent } from 'react';
import { Plus, Loader2, AlertCircle } from 'lucide-react';
import { TaskPriority } from '../../../types/task';

interface QuickAddTaskProps {
  onAdd: (input: { title: string; priority?: TaskPriority; tags?: string[] }) => Promise<void>;
  placeholder?: string;
  autoFocus?: boolean;
}

const PRIORITY_CYCLE: TaskPriority[] = ['low', 'medium', 'high', 'critical'];
const PRIORITY_STYLE: Record<TaskPriority, { icon: string; color: string }> = {
  critical: { icon: '🚨', color: 'text-red-500' },
  high: { icon: '🔴', color: 'text-orange-500' },
  medium: { icon: '🟡', color: 'text-yellow-500' },
  low: { icon: '🟢', color: 'text-green-500' },
};

const QuickAddTask: React.FC<QuickAddTaskProps> = ({
  onAdd,
  placeholder = 'Quick add a task… (press Enter, ⌘/Ctrl+Enter for full form)',
  autoFocus = false,
}) => {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const reset = useCallback(() => {
    setTitle('');
    setPriority('medium');
    setError(null);
  }, []);

  const handleSubmit = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      const trimmed = title.trim();
      if (!trimmed || submitting) return;

      setSubmitting(true);
      setError(null);
      try {
        await onAdd({ title: trimmed, priority });
        reset();
        inputRef.current?.focus();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to add task');
      } finally {
        setSubmitting(false);
      }
    },
    [title, priority, submitting, onAdd, reset]
  );

  const cyclePriority = useCallback(() => {
    setPriority((p) => {
      const idx = PRIORITY_CYCLE.indexOf(p);
      return PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    });
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void handleSubmit();
      } else if (e.key === 'Escape') {
        reset();
        inputRef.current?.blur();
      }
    },
    [handleSubmit, reset]
  );

  const pStyle = PRIORITY_STYLE[priority];

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-2 mb-3 px-2 py-1.5 rounded transition-colors"
      style={{
        backgroundColor: 'var(--vsc-input-background)',
        border: `1px solid ${error ? 'var(--vsc-errorForeground)' : 'var(--vsc-input-border)'}`,
      }}
      role="group"
      aria-label="Quick add task"
    >
      <button
        type="button"
        onClick={cyclePriority}
        className={`text-[10px] px-1.5 py-0.5 rounded transition-colors hover:bg-btn-hover/30 ${pStyle.color}`}
        title={`Priority: ${priority} (click to cycle)`}
        aria-label={`Current priority ${priority}, click to change`}
      >
        {pStyle.icon}
      </button>

      <input
        ref={inputRef}
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={submitting}
        className="flex-1 bg-transparent outline-none text-xs disabled:opacity-50"
        style={{ color: 'var(--vsc-input-foreground)' }}
        aria-label="New task title"
        aria-invalid={!!error}
        aria-describedby={error ? 'quick-add-error' : undefined}
      />

      {error && (
        <span
          id="quick-add-error"
          className="flex items-center gap-1 text-[10px] text-red-500"
          role="alert"
        >
          <AlertCircle size={10} />
          {error}
        </span>
      )}

      <button
        type="submit"
        disabled={!title.trim() || submitting}
        className="px-2 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
        aria-label="Add task"
      >
        {submitting ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
        Add
      </button>
    </form>
  );
};

export default React.memo(QuickAddTask);