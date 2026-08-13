// src/renderer/ide/View/EditorLayoutModal.tsx

import React, { useState, useEffect } from 'react';
import {
  X,
  SplitSquareHorizontal,
  SplitSquareVertical,
  Grid,
  LayoutGrid,
  Maximize,
  Minimize,
} from 'lucide-react';

interface EditorLayoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLayoutChange: (layout: string) => void;
  currentLayout?: string;
}

const EditorLayoutModal: React.FC<EditorLayoutModalProps> = ({
  isOpen,
  onClose,
  onLayoutChange,
  currentLayout = 'single',
}) => {
  // ALL hooks must be at the top level, BEFORE any conditional returns
  const [selectedLayout, setSelectedLayout] = useState(currentLayout);

  // Update selected layout when currentLayout prop changes
  useEffect(() => {
    setSelectedLayout(currentLayout);
  }, [currentLayout]);

  // Handle keyboard shortcuts - moved BEFORE conditional return
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  // NOW we can do the conditional return after all hooks are called
  if (!isOpen) return null;

  const layouts = [
    { id: 'single', label: 'Single', icon: <Maximize size={24} />, description: 'One editor pane' },
    {
      id: 'split-right',
      label: 'Split Right',
      icon: <SplitSquareHorizontal size={24} />,
      description: 'Two editors side by side',
    },
    {
      id: 'split-down',
      label: 'Split Down',
      icon: <SplitSquareVertical size={24} />,
      description: 'Two editors stacked vertically',
    },
    {
      id: 'grid-2x2',
      label: 'Grid 2x2',
      icon: <Grid size={24} />,
      description: 'Four editors in a grid',
    },
    {
      id: 'grid-3x2',
      label: 'Grid 3x2',
      icon: <LayoutGrid size={24} />,
      description: 'Six editors in a grid',
    },
  ];

  const handleSelect = (layoutId: string) => {
    setSelectedLayout(layoutId);
    onLayoutChange(layoutId);
    // Delay close to show selection feedback
    setTimeout(onClose, 200);
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-xl shadow-2xl max-w-2xl w-full mx-4 overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-topbar/80">
          <div>
            <h2 className="text-sm font-semibold text-primary">Editor Layout</h2>
            <p className="text-xs text-secondary/70">
              Choose how editors are arranged in the workspace
            </p>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded hover:bg-btn-hover transition-colors duration-150"
            aria-label="Close"
          >
            <X size={18} className="text-secondary hover:text-primary" />
          </button>
        </div>

        {/* Layout Options */}
        <div className="p-6">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {layouts.map((layout) => {
              const isSelected = selectedLayout === layout.id;
              return (
                <button
                  key={layout.id}
                  onClick={() => handleSelect(layout.id)}
                  className={`
                    flex flex-col items-center gap-2 p-4 rounded-lg border-2 transition-all duration-200
                    ${
                      isSelected
                        ? 'border-primary bg-primary/10 shadow-lg shadow-primary/5'
                        : 'border-border hover:border-primary/30 hover:bg-btn-hover hover:shadow-md'
                    }
                    group relative
                  `}
                >
                  <div
                    className={`
                    p-3 rounded-lg transition-all duration-200
                    ${isSelected ? 'bg-primary/20 text-primary' : 'bg-btn/50 text-secondary group-hover:text-primary'}
                  `}
                  >
                    {layout.icon}
                  </div>
                  <span
                    className={`text-sm font-medium ${isSelected ? 'text-primary' : 'text-secondary'}`}
                  >
                    {layout.label}
                  </span>
                  <span className="text-[10px] text-secondary/50 text-center">
                    {layout.description}
                  </span>
                  {isSelected && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                      <span className="text-white text-[8px]">✓</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-6 p-3 bg-btn/30 rounded-lg border border-border/50">
            <p className="text-xs text-secondary/60 text-center">
              💡 You can also use keyboard shortcuts to change layouts quickly
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border flex justify-between items-center bg-topbar/50">
          <button
            onClick={() => {
              // Reset to single layout
              handleSelect('single');
            }}
            className="text-xs text-secondary/60 hover:text-primary transition-colors duration-150"
          >
            Reset to Single
          </button>
          <button
            onClick={handleClose}
            className="px-5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 transition-all duration-150 shadow-lg shadow-primary/20"
          >
            Apply Layout
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditorLayoutModal;
