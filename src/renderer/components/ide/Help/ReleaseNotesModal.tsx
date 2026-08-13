// src/renderer/ide/Help/ReleaseNotesModal.tsx

import React from 'react';
import { X, Gift, Zap, Bug, Sparkles } from 'lucide-react';

interface ReleaseNotesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ReleaseNotesModal: React.FC<ReleaseNotesModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const releases = [
    {
      version: "v2.1.0",
      date: "January 15, 2026",
      features: [
        "AI Assistant improvements with better code completion",
        "Enhanced Git integration with blame annotations",
        "Performance improvements for large files",
      ],
      fixes: [
        "Fixed terminal cursor rendering issues",
        "Fixed file explorer refresh on save",
        "Fixed collaboration sync issues",
      ],
    },
    {
      version: "v2.0.0",
      date: "December 1, 2025",
      features: [
        "Complete UI redesign with dark/light themes",
        "Real-time collaboration features",
        "Built-in terminal with multiple tabs",
        "Integrated AI code assistant",
      ],
      fixes: [
        "Fixed memory leaks in editor",
        "Fixed file watcher issues",
        "Fixed syntax highlighting bugs",
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Gift className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Release Notes</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh] space-y-6">
          {releases.map((release, index) => (
            <div key={index} className="border-b border-border last:border-0 pb-6 last:pb-0">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-md font-semibold text-primary">{release.version}</h3>
                <span className="text-xs text-secondary">{release.date}</span>
              </div>

              {release.features.length > 0 && (
                <div className="mb-3">
                  <h4 className="text-xs font-medium text-primary mb-2 flex items-center gap-2">
                    <Sparkles size={14} className="text-green-500" />
                    New Features
                  </h4>
                  <ul className="space-y-1">
                    {release.features.map((feature, i) => (
                      <li key={i} className="text-xs text-secondary flex items-start gap-2">
                        <span className="text-green-500 mt-0.5">•</span>
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {release.fixes.length > 0 && (
                <div>
                  <h4 className="text-xs font-medium text-primary mb-2 flex items-center gap-2">
                    <Bug size={14} className="text-red-400" />
                    Bug Fixes
                  </h4>
                  <ul className="space-y-1">
                    {release.fixes.map((fix, i) => (
                      <li key={i} className="text-xs text-secondary flex items-start gap-2">
                        <span className="text-red-400 mt-0.5">•</span>
                        {fix}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}

          <div className="flex justify-end pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded bg-primary text-white text-sm hover:bg-primary/90 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReleaseNotesModal;