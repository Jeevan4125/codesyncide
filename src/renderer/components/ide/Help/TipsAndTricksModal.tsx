// src/renderer/ide/Help/TipsAndTricksModal.tsx

import React from 'react';
import { X, Lightbulb, Zap, Rocket, Sparkles, Keyboard, GitBranch } from 'lucide-react';

interface TipsAndTricksModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TipsAndTricksModal: React.FC<TipsAndTricksModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const tips = [
    {
      icon: <Keyboard size={20} className="text-primary" />,
      title: "Keyboard Shortcuts",
      description: "Learn keyboard shortcuts to boost productivity. Use Ctrl+Shift+P to see all commands.",
    },
    {
      icon: <Zap size={20} className="text-yellow-500" />,
      title: "Multi-Cursor Editing",
      description: "Use Ctrl+D to select the next occurrence, or Alt+Click to add multiple cursors.",
    },
    {
      icon: <GitBranch size={20} className="text-green-500" />,
      title: "Git Integration",
      description: "Use the Source Control panel (Ctrl+Shift+G) to manage your Git repositories.",
    },
    {
      icon: <Sparkles size={20} className="text-purple-500" />,
      title: "AI Assistant",
      description: "Press Ctrl+Shift+A to open the AI Assistant for code suggestions and help.",
    },
    {
      icon: <Rocket size={20} className="text-blue-500" />,
      title: "Quick Navigation",
      description: "Use Ctrl+P to quickly open files, and Ctrl+G to jump to a specific line number.",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Lightbulb className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Tips and Tricks</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh]">
          <p className="text-sm text-secondary mb-6">
            Discover these tips to enhance your coding experience:
          </p>

          <div className="space-y-4">
            {tips.map((tip, index) => (
              <div
                key={index}
                className="flex items-start gap-3 p-4 bg-btn rounded-lg border border-border hover:border-primary/30 transition-colors"
              >
                <div className="mt-0.5">{tip.icon}</div>
                <div>
                  <h4 className="text-sm font-medium text-primary">{tip.title}</h4>
                  <p className="text-xs text-secondary mt-1">{tip.description}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 p-4 bg-yellow-500/5 border border-yellow-500/20 rounded-lg">
            <p className="text-xs text-yellow-500">
              💡 Pro tip: You can also use the command palette (Ctrl+Shift+P) to search for any action.
            </p>
          </div>

          <div className="flex justify-end pt-4">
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

export default TipsAndTricksModal;