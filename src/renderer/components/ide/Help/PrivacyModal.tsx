// src/renderer/ide/Help/PrivacyModal.tsx

import React from 'react';
import { X, Shield } from 'lucide-react';

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PrivacyModal: React.FC<PrivacyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Shield className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Privacy Statement</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh] text-sm text-secondary space-y-4">
          <h3 className="text-primary font-medium">Your Privacy Matters</h3>
          
          <p>
            CodeSync respects your privacy and is committed to protecting your personal data.
            This privacy statement explains how we collect, use, and safeguard your information.
          </p>

          <div>
            <h4 className="text-primary font-medium text-sm mb-2">Data Collection</h4>
            <ul className="list-disc pl-4 space-y-1 text-xs">
              <li>We collect minimal telemetry to improve the product</li>
              <li>No code or file contents are sent to our servers without your consent</li>
              <li>Authentication data is stored securely and only used for login</li>
            </ul>
          </div>

          <div>
            <h4 className="text-primary font-medium text-sm mb-2">Data Storage</h4>
            <ul className="list-disc pl-4 space-y-1 text-xs">
              <li>All your files remain on your local machine</li>
              <li>Settings and preferences are stored locally</li>
              <li>Collaboration data is encrypted in transit</li>
            </ul>
          </div>

          <div>
            <h4 className="text-primary font-medium text-sm mb-2">Third-Party Services</h4>
            <ul className="list-disc pl-4 space-y-1 text-xs">
              <li>AI features may use external services for processing</li>
              <li>You can opt-out of AI features at any time</li>
              <li>GitHub integration requires authentication via GitHub</li>
            </ul>
          </div>

          <div className="p-3 bg-blue-500/5 border border-blue-500/20 rounded">
            <p className="text-xs text-blue-400">
              🔒 We do not sell your data. Your code is yours.
            </p>
          </div>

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

export default PrivacyModal;