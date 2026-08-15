// src/renderer/components/ide/EolModal.tsx
import React, { useState, useEffect } from 'react';

interface EolModalProps {
  isOpen: boolean;
  currentEol: 'LF' | 'CRLF';
  onClose: () => void;
  onConfirm: (eol: 'LF' | 'CRLF') => void;
}

const EolModal: React.FC<EolModalProps> = ({
  isOpen,
  currentEol,
  onClose,
  onConfirm,
}) => {
  const [eol, setEol] = useState<'LF' | 'CRLF'>(currentEol);
  const options: Array<{ value: 'LF' | 'CRLF'; label: string; description: string }> = [
    { value: 'LF', label: 'LF', description: 'Unix/Linux (\\n)' },
    { value: 'CRLF', label: 'CRLF', description: 'Windows (\\r\\n)' },
  ];

  useEffect(() => {
    if (isOpen) {
      setEol(currentEol);
    }
  }, [isOpen, currentEol]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm(eol);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
      onClick={onClose}
    >
      <div
        className="rounded-lg p-6 min-w-[350px] shadow-xl"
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
          Change Line Endings
        </h3>
        <p className="text-xs mb-4" style={{ color: 'var(--vsc-menu-foreground, #cccccc)' }}>
          Current:{' '}
          <span
            className="font-mono"
            style={{ color: 'var(--vsc-accent-color, #4ec9b0)' }}
          >
            {currentEol}
          </span>
        </p>
        <div className="space-y-2 mb-4">
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setEol(opt.value)}
              className="w-full px-4 py-3 rounded text-sm text-left transition-colors"
              style={
                eol === opt.value
                  ? {
                      backgroundColor: 'var(--vsc-accent-color, #0e639c)',
                      color: 'var(--vsc-button-foreground, #ffffff)',
                    }
                  : {
                      color: 'var(--vsc-menu-foreground, #cccccc)',
                    }
              }
              onMouseEnter={(e) => {
                if (eol !== opt.value) {
                  e.currentTarget.style.backgroundColor =
                    'var(--vsc-menu-selection-background, rgba(255,255,255,0.1))';
                }
              }}
              onMouseLeave={(e) => {
                if (eol !== opt.value) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              <div className="font-medium">{opt.label}</div>
              <div className="text-xs opacity-70">{opt.description}</div>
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
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

export default EolModal;