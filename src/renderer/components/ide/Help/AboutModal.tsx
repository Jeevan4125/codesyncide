// src/renderer/ide/Help/AboutModal.tsx

import React from 'react';
import { X, Code, Sparkles } from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-md w-full">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Code className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">About CodeSync</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
              <Sparkles size={40} className="text-primary" />
            </div>
          </div>
          
          <h3 className="text-xl font-semibold text-primary mb-1">CodeSync</h3>
          <p className="text-sm text-secondary mb-4">Version 2.1.0</p>
          
          <div className="space-y-2 text-sm text-secondary">
            <p>A modern, collaborative code editor built with Electron and React.</p>
            <p className="text-xs text-secondary/70">
              Features: AI Assistant, Real-time Collaboration, Git Integration
            </p>
          </div>

          <div className="mt-6 pt-6 border-t border-border">
            <div className="flex justify-center gap-4 text-xs">
              <button className="text-primary hover:underline">License</button>
              <span className="text-secondary">•</span>
              <button className="text-primary hover:underline">Privacy</button>
              <span className="text-secondary">•</span>
              <button className="text-primary hover:underline">GitHub</button>
            </div>
          </div>

          <div className="mt-4">
            <button
              onClick={onClose}
              className="px-6 py-2 rounded bg-primary text-white text-sm hover:bg-primary/90 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutModal;