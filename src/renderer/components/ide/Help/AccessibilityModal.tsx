// src/renderer/ide/Help/AccessibilityModal.tsx

import React from 'react';
import { X, Users, Eye, Type, Keyboard, Mic } from 'lucide-react';

interface AccessibilityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AccessibilityModal: React.FC<AccessibilityModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Users className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Accessibility Features</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh] text-secondary">
          <p className="text-sm mb-6">
            CodeSync includes features to make coding accessible to everyone.
          </p>

          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 bg-btn rounded-lg border border-border">
              <Eye size={20} className="text-primary mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-primary">High Contrast Theme</h4>
                <p className="text-xs">Switch to high contrast theme for better visibility</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-btn rounded-lg border border-border">
              <Type size={20} className="text-primary mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-primary">Font Size Adjustment</h4>
                <p className="text-xs">Increase or decrease font size (Ctrl+= / Ctrl+-)</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-btn rounded-lg border border-border">
              <Keyboard size={20} className="text-primary mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-primary">Keyboard Navigation</h4>
                <p className="text-xs">Full keyboard support for all features</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-btn rounded-lg border border-border">
              <Mic size={20} className="text-primary mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-primary">Voice Control</h4>
                <p className="text-xs">Use voice commands to control the editor</p>
              </div>
            </div>
          </div>

          <div className="mt-6 p-4 bg-blue-500/5 border border-blue-500/20 rounded-lg">
            <p className="text-xs text-blue-400">
              💡 Need help? Check our <button className="underline">accessibility guide</button> or <button className="underline">contact support</button>.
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

export default AccessibilityModal;