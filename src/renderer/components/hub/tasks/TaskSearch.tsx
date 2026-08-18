// src/renderer/components/hub/tasks/TaskSearch.tsx

import React, { useCallback } from 'react';
import { Search, X } from 'lucide-react';

interface TaskSearchProps {
  value: string;
  onChange: (value: string) => void;
}

const TaskSearch: React.FC<TaskSearchProps> = ({ value, onChange }) => {
  const handleClear = useCallback(() => {
    onChange('');
  }, [onChange]);

  return (
    <div
      className="flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors"
      style={{
        backgroundColor: 'var(--vsc-input-background)',
        border: '1px solid var(--vsc-input-border)',
        color: 'var(--vsc-input-foreground)',
      }}
    >
      <Search size={12} className="text-secondary/40 flex-shrink-0" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search tasks..."
        className="bg-transparent outline-none text-xs w-32 min-w-[80px]"
        style={{ color: 'var(--vsc-input-foreground)' }}
      />
      {value && (
        <button
          onClick={handleClear}
          className="p-0.5 rounded hover:bg-btn-hover/30 text-secondary/40 hover:text-secondary transition-colors"
        >
          <X size={10} />
        </button>
      )}
    </div>
  );
};

export default TaskSearch;