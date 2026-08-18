// src/renderer/components/hub/analytics/HealthScore.tsx

import React, { useState } from 'react';
import { ProjectHealth } from '../../../types/analytics';

interface HealthScoreProps {
  health: ProjectHealth;
}

const HealthScore: React.FC<HealthScoreProps> = ({ health }) => {
  const [showDetails, setShowDetails] = useState(false);

  const { score, components, breakdown } = health;

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-400';
    if (score >= 60) return 'text-yellow-400';
    if (score >= 40) return 'text-orange-400';
    return 'text-red-400';
  };

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'bg-green-500';
    if (score >= 60) return 'bg-yellow-500';
    if (score >= 40) return 'bg-orange-500';
    return 'bg-red-500';
  };

  const componentLabels: Record<keyof typeof components, string> = {
    architecture: 'Architecture',
    dependencies: 'Dependencies',
    complexity: 'Complexity',
    diagnostics: 'Build',
    technicalDebt: 'Technical Debt',
    build: 'Build',
    tasks: 'Tasks',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          ❤️ Project Health
        </span>
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="text-[8px] text-secondary/40 hover:text-secondary transition-colors"
        >
          {showDetails ? 'Hide' : 'Details'}
        </button>
      </div>

      {/* Score circle */}
      <div className="flex items-center gap-4">
        <div className="relative flex items-center justify-center w-14 h-14">
          <svg className="w-14 h-14 transform -rotate-90">
            <circle
              cx="28"
              cy="28"
              r="22"
              fill="none"
              stroke="var(--vsc-sideBar-background)"
              strokeWidth="4"
            />
            <circle
              cx="28"
              cy="28"
              r="22"
              fill="none"
              stroke={score >= 80 ? '#22c55e' : score >= 60 ? '#eab308' : score >= 40 ? '#f97316' : '#ef4444'}
              strokeWidth="4"
              strokeDasharray={`${(score / 100) * 138.23} 138.23`}
              strokeLinecap="round"
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`text-base font-bold ${getScoreColor(score)}`}>{score}</span>
          </div>
        </div>

        <div className="flex-1">
          <div className="text-xs font-medium text-primary">
            {score >= 80 ? '✅ Excellent' : score >= 60 ? '⚠️ Good' : score >= 40 ? '⚠️ Needs Work' : '❌ Critical'}
          </div>
          <div className="text-[8px] text-secondary/40 mt-0.5">
            {breakdown.positive.length > 0 && (
              <span className="text-green-400">{breakdown.positive[0]}</span>
            )}
            {breakdown.negative.length > 0 && (
              <span className="text-red-400 ml-2">{breakdown.negative[0]}</span>
            )}
          </div>
        </div>
      </div>

      {/* Details */}
      {showDetails && (
        <div className="mt-2 space-y-1">
          {Object.entries(components).map(([key, value]) => (
            <div key={key}>
              <div className="flex items-center justify-between text-[8px]">
                <span className="text-secondary/60">{componentLabels[key as keyof typeof components]}</span>
                <span className={`font-medium ${getScoreColor(value)}`}>{value}%</span>
              </div>
              <div
                className="h-0.5 rounded-full mt-0.5 overflow-hidden"
                style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${getScoreBg(value)}`}
                  style={{ width: `${value}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default HealthScore;