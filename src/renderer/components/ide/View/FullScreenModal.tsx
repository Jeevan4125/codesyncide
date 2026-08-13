// src/renderer/ide/View/FullScreenModal.tsx

import React, { useEffect, useState } from 'react';
import { X, Maximize, Minimize, Monitor, AlertCircle } from 'lucide-react';

interface FullScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  isFullScreen: boolean;
  onToggleFullScreen: () => void;
}

const FullScreenModal: React.FC<FullScreenModalProps> = ({
  isOpen,
  onClose,
  isFullScreen,
  onToggleFullScreen,
}) => {
  // ALL hooks must be at the top level, BEFORE any conditional returns
  const [isFullScreenSupported, setIsFullScreenSupported] = useState(true);

  useEffect(() => {
    // Check if fullscreen API is supported
    setIsFullScreenSupported(!!document.documentElement.requestFullscreen);
  }, []);

  useEffect(() => {
    const handleFullScreenChange = () => {
      // Close modal when fullscreen state changes
      if (!document.fullscreenElement && isFullScreen) {
        onClose();
      }
    };

    const handleFullScreenError = () => {
      setIsFullScreenSupported(false);
    };

    document.addEventListener('fullscreenchange', handleFullScreenChange);
    document.addEventListener('fullscreenerror', handleFullScreenError);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullScreenChange);
      document.removeEventListener('fullscreenerror', handleFullScreenError);
    };
  }, [isFullScreen, onClose]);

  // Handle keyboard shortcuts - moved BEFORE the conditional return
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
      if (e.key === 'F11') {
        e.preventDefault();
        onToggleFullScreen();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose, onToggleFullScreen]);

  // NOW we can do the conditional return after all hooks are called
  if (!isOpen) return null;

  const handleToggleFullScreen = () => {
    onToggleFullScreen();
    if (!isFullScreen) {
      // If entering fullscreen, close modal after a moment
      setTimeout(onClose, 500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full mx-4 overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-topbar/80">
          <h2 className="text-sm font-semibold text-primary">Full Screen Mode</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-btn-hover transition-colors duration-150"
            aria-label="Close"
          >
            <X size={18} className="text-secondary hover:text-primary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 text-center">
          <div className="flex justify-center mb-4">
            <div
              className={`
              w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300
              ${isFullScreen ? 'bg-primary/20' : 'bg-btn/50'}
            `}
            >
              {isFullScreen ? (
                <Minimize size={40} className="text-primary" />
              ) : (
                <Maximize
                  size={40}
                  className={`${isFullScreenSupported ? 'text-primary' : 'text-secondary/50'}`}
                />
              )}
            </div>
          </div>

          <h3 className="text-base font-semibold text-primary mb-1">
            {isFullScreen ? 'Exit Full Screen' : 'Enter Full Screen'}
          </h3>

          <p className="text-sm text-secondary/70 mb-2">
            {isFullScreen
              ? 'You are currently in full screen mode'
              : 'Experience CodeSync without distractions'}
          </p>

          <div className="flex items-center justify-center gap-2 text-xs text-secondary/50 mb-4">
            <Monitor size={14} />
            <span>
              Press{' '}
              <kbd className="px-2 py-0.5 bg-btn rounded text-[10px] font-mono border border-border">
                F11
              </kbd>{' '}
              to toggle
            </span>
          </div>

          {!isFullScreenSupported && (
            <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex items-start gap-2">
              <AlertCircle size={16} className="text-yellow-500 mt-0.5 flex-shrink-0" />
              <span className="text-xs text-yellow-600 dark:text-yellow-400 text-left">
                Full screen may not be supported in this browser. Try using keyboard shortcut
                instead.
              </span>
            </div>
          )}

          <div className="flex gap-3 justify-center">
            <button
              onClick={handleToggleFullScreen}
              disabled={!isFullScreenSupported}
              className={`
                px-6 py-2.5 rounded-lg text-sm font-medium transition-all duration-200
                ${
                  isFullScreenSupported
                    ? 'bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/20 hover:shadow-primary/30'
                    : 'bg-btn text-secondary/50 cursor-not-allowed'
                }
              `}
            >
              {isFullScreen ? 'Exit Full Screen' : 'Enter Full Screen'}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border flex justify-end bg-topbar/50">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-btn hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150 text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default FullScreenModal;
