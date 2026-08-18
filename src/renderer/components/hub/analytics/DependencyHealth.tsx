// src/renderer/components/hub/analytics/DependencyHealth.tsx

import React from 'react';
import { DependencyMetrics } from '../../../types/analytics';
import { AlertCircle, CheckCircle, XCircle } from 'lucide-react';

interface DependencyHealthProps {
  dependencies: DependencyMetrics;
  onViewCircular?: () => void;
}

const DependencyHealth: React.FC<DependencyHealthProps> = ({ dependencies, onViewCircular }) => {
  const { total, resolved, unresolved, circular, highlyConnected } = dependencies;

  const healthScore = total > 0 ? Math.round((resolved / total) * 100) : 100;
  const isHealthy = healthScore >= 90 && circular === 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          🔗 Dependency Health
        </span>
        <span className={`text-[9px] font-medium ${isHealthy ? 'text-green-400' : 'text-yellow-400'}`}>
          {isHealthy ? '✅ Healthy' : '⚠️ Needs Attention'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div className="text-center">
          <div className="text-sm font-medium text-primary">{total}</div>
          <div className="text-[7px] text-secondary/40">Total</div>
        </div>
        <div className="text-center">
          <div className="text-sm font-medium text-green-400">{resolved}</div>
          <div className="text-[7px] text-secondary/40">Resolved</div>
        </div>
        <div className="text-center">
          <div className="text-sm font-medium text-yellow-400">{unresolved}</div>
          <div className="text-[7px] text-secondary/40">Unresolved</div>
        </div>
        <div className="text-center">
          <div className={`text-sm font-medium ${circular > 0 ? 'text-red-400' : 'text-green-400'}`}>
            {circular}
          </div>
          <div className="text-[7px] text-secondary/40">Circular</div>
        </div>
      </div>

      {/* Health bar */}
      <div className="mt-2">
        <div
          className="h-1.5 rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${healthScore}%`,
              backgroundColor: healthScore >= 90 ? '#22c55e' : healthScore >= 70 ? '#eab308' : '#ef4444',
            }}
          />
        </div>
        <div className="flex justify-between text-[7px] text-secondary/30 mt-0.5">
          <span>Health: {healthScore}%</span>
          {circular > 0 && (
            <button
              onClick={onViewCircular}
              className="text-red-400 hover:text-red-300 transition-colors cursor-pointer"
            >
              {circular} circular {circular === 1 ? 'dependency' : 'dependencies'}
            </button>
          )}
          {highlyConnected > 0 && (
            <span className="text-yellow-400">
              {highlyConnected} highly connected
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default DependencyHealth;