// src/renderer/components/ide/EncodingModal.tsx
import React, { useState, useEffect } from 'react';

interface EncodingModalProps {
  isOpen: boolean;
  currentEncoding: string;
  onClose: () => void;
  onConfirm: (encoding: string) => void;
}

const EncodingModal: React.FC<EncodingModalProps> = ({
  isOpen,
  currentEncoding,
  onClose,
  onConfirm,
}) => {
  const [encoding, setEncoding] = useState(currentEncoding);
  const encodings = ['UTF-8', 'UTF-16', 'ASCII', 'ISO-8859-1', 'Windows-1252', 'GBK', 'Shift-JIS'];

  useEffect(() => {
    if (isOpen) {
      setEncoding(currentEncoding);
    }
  }, [isOpen, currentEncoding]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (encodings.includes(encoding)) {
      onConfirm(encoding);
    }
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
          Change Encoding
        </h3>
        <p className="text-xs mb-4" style={{ color: 'var(--vsc-menu-foreground, #cccccc)' }}>
          Current:{' '}
          <span
            className="font-mono"
            style={{ color: 'var(--vsc-accent-color, #4ec9b0)' }}
          >
            {currentEncoding}
          </span>
        </p>
        <div className="space-y-1 mb-4 max-h-[200px] overflow-y-auto">
          {encodings.map((enc) => (
            <button
              key={enc}
              onClick={() => setEncoding(enc)}
              className="w-full px-3 py-2 rounded text-sm text-left transition-colors"
              style={
                encoding === enc
                  ? {
                      backgroundColor: 'var(--vsc-accent-color, #0e639c)',
                      color: 'var(--vsc-button-foreground, #ffffff)',
                    }
                  : {
                      color: 'var(--vsc-menu-foreground, #cccccc)',
                    }
              }
              onMouseEnter={(e) => {
                if (encoding !== enc) {
                  e.currentTarget.style.backgroundColor =
                    'var(--vsc-menu-selection-background, rgba(255,255,255,0.1))';
                }
              }}
              onMouseLeave={(e) => {
                if (encoding !== enc) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              {enc}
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

export default EncodingModal;