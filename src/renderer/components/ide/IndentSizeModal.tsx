// src/renderer/components/ide/IndentSizeModal.tsx
import React, { useState, useEffect } from 'react';

interface IndentSizeModalProps {
  isOpen: boolean;
  currentSize: number;
  onClose: () => void;
  onConfirm: (size: number) => void;
}

const IndentSizeModal: React.FC<IndentSizeModalProps> = ({
  isOpen,
  currentSize,
  onClose,
  onConfirm,
}) => {
  const [size, setSize] = useState(currentSize);
  const sizes = [2, 4, 8];

  useEffect(() => {
    if (isOpen) {
      setSize(currentSize);
    }
  }, [isOpen, currentSize]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (sizes.includes(size)) {
      onConfirm(size);
    } else {
      alert(`Invalid size. Available: ${sizes.join(', ')}`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleConfirm();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="rounded-lg p-6 min-w-[320px] shadow-xl"
        style={{
          backgroundColor: 'var(--vsc-menu-background, #252526)',
          color: 'var(--vsc-menu-foreground, #cccccc)',
          border: '1px solid var(--vsc-menu-border, #3c3c3c)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          className="text-sm font-medium mb-2"
          style={{ color: 'var(--vsc-foreground, #ffffff)' }}
        >
          Change Indentation Size
        </h3>
        <p className="text-xs mb-4" style={{ color: 'var(--vsc-menu-foreground, #cccccc)' }}>
          Current:{' '}
          <span
            className="font-mono"
            style={{ color: 'var(--vsc-accent-color, #4ec9b0)' }}
          >
            {currentSize}
          </span>{' '}
          spaces
        </p>
        <div className="flex gap-2 mb-4">
          {sizes.map((s) => (
            <button
              key={s}
              onClick={() => setSize(s)}
              className="px-4 py-2 rounded text-sm transition-colors"
              style={
                size === s
                  ? {
                      backgroundColor: 'var(--vsc-accent-color, #0e639c)',
                      color: 'var(--vsc-button-foreground, #ffffff)',
                    }
                  : {
                      backgroundColor: 'var(--vsc-input-background, #3c3c3c)',
                      color: 'var(--vsc-menu-foreground, #cccccc)',
                    }
              }
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded transition-colors"
            style={{ color: 'var(--vsc-menu-foreground, #cccccc)' }}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="px-4 py-2 text-sm rounded transition-colors"
            style={{
              backgroundColor: 'var(--vsc-accent-color, #0e639c)',
              color: 'var(--vsc-button-foreground, #ffffff)',
            }}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default IndentSizeModal;