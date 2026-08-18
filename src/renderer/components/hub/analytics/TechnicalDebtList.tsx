// src/renderer/components/hub/analytics/TechnicalDebtList.tsx

import React, { useState, useCallback } from 'react';
import { TechnicalDebtMetrics, TodoItem } from '../../../types/analytics';

interface TechnicalDebtListProps {
  technicalDebt: TechnicalDebtMetrics;
  todos: TodoItem[];
  onOpenFile?: (path: string, line?: number) => void;
}

const TechnicalDebtList: React.FC<TechnicalDebtListProps> = ({ 
  technicalDebt, 
  todos, 
  onOpenFile 
}) => {
  const [showTodos, setShowTodos] = useState(false);

  const { total, highComplexityFiles, circularDependencies, todoMarkers, fixmeMarkers, unresolvedImports } = technicalDebt;

  const handleOpenFile = useCallback((path: string, line?: number) => {
    if (onOpenFile) {
      onOpenFile(path, line);
    } else {
      const event = new CustomEvent('openFileByPath', {
        detail: { path, line }
      });
      window.dispatchEvent(event);
    }
  }, [onOpenFile]);

  const todoTypes = [
    { label: 'TODO', count: todoMarkers, color: 'text-yellow-400' },
    { label: 'FIXME', count: fixmeMarkers, color: 'text-red-400' },
    { label: 'High Complexity', count: highComplexityFiles, color: 'text-orange-400' },
    { label: 'Unresolved Imports', count: unresolvedImports, color: 'text-blue-400' },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          ⚠ Technical Debt
        </span>
        {total > 0 && (
          <span className="text-[9px] text-red-400">{total} items</span>
        )}
      </div>

      <div className="space-y-1">
        {todoTypes.map((item) => (
          <div key={item.label} className="flex items-center justify-between text-[9px]">
            <span className="text-secondary/60">{item.label}</span>
            <span className={`${item.color} font-medium`}>{item.count}</span>
          </div>
        ))}
      </div>

      {circularDependencies > 0 && (
        <div className="mt-1.5 text-[8px] text-red-400 bg-red-500/10 px-2 py-0.5 rounded">
          🔄 {circularDependencies} circular {circularDependencies === 1 ? 'dependency' : 'dependencies'}
        </div>
      )}

      {todos.length > 0 && (
        <div className="mt-1.5">
          <button
            onClick={() => setShowTodos(!showTodos)}
            className="text-[8px] text-secondary/40 hover:text-secondary transition-colors"
          >
            {showTodos ? '▼ Hide' : '▶ Show'} {todos.length} TODOs
          </button>

          {showTodos && (
            <div className="mt-1 space-y-0.5 max-h-[100px] overflow-y-auto">
              {todos.slice(0, 10).map((todo, index) => (
                <div
                  key={index}
                  className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[8px] cursor-pointer hover:bg-btn-hover/20 transition-colors"
                  onClick={() => handleOpenFile(todo.filePath, todo.line)}
                >
                  <span className="text-yellow-400">⚠</span>
                  <span className="text-secondary/60 truncate">{todo.fileName}</span>
                  <span className="text-secondary/30">L{todo.line}</span>
                  <span className="text-secondary/40 truncate flex-1">{todo.text}</span>
                </div>
              ))}
              {todos.length > 10 && (
                <div className="text-[7px] text-secondary/30 text-center">
                  +{todos.length - 10} more
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {total === 0 && (
        <div className="text-[8px] text-green-400 mt-1">
          ✓ No technical debt detected
        </div>
      )}
    </div>
  );
};

export default TechnicalDebtList;