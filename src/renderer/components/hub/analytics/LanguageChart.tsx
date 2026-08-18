// src/renderer/components/hub/analytics/LanguageChart.tsx

import React from 'react';
import { LanguageMetric } from '../../../types/analytics';

interface LanguageChartProps {
  languages: LanguageMetric[];
}

const languageColors: Record<string, string> = {
  'TypeScript': '#3178c6',
  'TSX': '#3178c6',
  'JavaScript': '#f7df1e',
  'JSX': '#f7df1e',
  'CSS': '#264de4',
  'SCSS': '#c6538c',
  'HTML': '#e34f26',
  'JSON': '#000000',
  'Markdown': '#083fa1',
  'Python': '#3776ab',
  'Java': '#b07219',
  'C/C++': '#555555',
  'Other': '#6b7280',
};

const LanguageChart: React.FC<LanguageChartProps> = ({ languages }) => {
  if (languages.length === 0) {
    return (
      <div className="text-center py-4 text-secondary/40 text-xs">
        No language data available
      </div>
    );
  }

  const total = languages.reduce((sum, lang) => sum + lang.fileCount, 0);

  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
        Codebase Composition
      </div>

      {/* Bar chart */}
      <div className="space-y-1.5">
        {languages.slice(0, 6).map((lang) => (
          <div key={lang.language}>
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-secondary/70">{lang.language}</span>
              <span className="text-secondary/40">{lang.fileCount} files</span>
            </div>
            <div
              className="h-1.5 rounded-full mt-0.5 overflow-hidden"
              style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${lang.percentage}%`,
                  backgroundColor: languageColors[lang.language] || '#6b7280',
                }}
              />
            </div>
            <div className="flex justify-between text-[7px] text-secondary/30 mt-0.5">
              <span>{Math.round(lang.percentage)}%</span>
              <span>{lang.lines.toLocaleString()} lines</span>
            </div>
          </div>
        ))}
      </div>

      {languages.length > 6 && (
        <div className="text-[7px] text-secondary/30 text-center mt-2">
          +{languages.length - 6} more languages
        </div>
      )}

      <div className="flex justify-between text-[8px] text-secondary/30 mt-2 pt-2 border-t border-[var(--vsc-side-bar-border)]">
        <span>{total} total files</span>
        <span>{languages.length} languages</span>
      </div>
    </div>
  );
};

export default LanguageChart;