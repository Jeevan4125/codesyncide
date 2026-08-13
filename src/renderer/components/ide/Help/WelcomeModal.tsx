// src/renderer/ide/Help/WelcomeModal.tsx

import React from 'react';
import { X, Rocket, FileCode, GitBranch, Settings, Zap, BookOpen } from 'lucide-react';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const WelcomeModal: React.FC<WelcomeModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Rocket className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Welcome to CodeSync</h2>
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
          <div className="space-y-6">
            <p className="text-secondary text-sm">
              Your all-in-one development environment. Get started with these key features:
            </p>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-btn rounded-lg border border-border hover:border-primary/30 transition-colors cursor-pointer">
                <FileCode size={20} className="text-primary mb-2" />
                <h4 className="text-sm font-medium text-primary">Open a Project</h4>
                <p className="text-xs text-secondary mt-1">Open a folder or clone a repository to start coding</p>
              </div>

              <div className="p-4 bg-btn rounded-lg border border-border hover:border-primary/30 transition-colors cursor-pointer">
                <GitBranch size={20} className="text-primary mb-2" />
                <h4 className="text-sm font-medium text-primary">Clone Repository</h4>
                <p className="text-xs text-secondary mt-1">Clone a Git repository to get started quickly</p>
              </div>

              <div className="p-4 bg-btn rounded-lg border border-border hover:border-primary/30 transition-colors cursor-pointer">
                <Settings size={20} className="text-primary mb-2" />
                <h4 className="text-sm font-medium text-primary">Configure Settings</h4>
                <p className="text-xs text-secondary mt-1">Customize your editor to your preferences</p>
              </div>

              <div className="p-4 bg-btn rounded-lg border border-border hover:border-primary/30 transition-colors cursor-pointer">
                <Zap size={20} className="text-primary mb-2" />
                <h4 className="text-sm font-medium text-primary">AI Assistant</h4>
                <p className="text-xs text-secondary mt-1">Get code suggestions and help from AI</p>
              </div>
            </div>

            <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-lg">
              <div className="flex items-start gap-3">
                <BookOpen size={18} className="text-blue-400 mt-0.5" />
                <div>
                  <h4 className="text-sm font-medium text-primary">Getting Started</h4>
                  <p className="text-xs text-secondary mt-1">
                    New to CodeSync? Check out our <button className="text-blue-400 hover:underline">documentation</button> and <button className="text-blue-400 hover:underline">video tutorials</button>.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded bg-primary text-white text-sm hover:bg-primary/90 transition-colors"
              >
                Get Started
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WelcomeModal;