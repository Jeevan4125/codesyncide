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
        className="bg-[#252526] rounded-lg p-6 min-w-[350px] border border-[#3c3c3c] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-white text-sm font-medium mb-2">
          Change Line Endings
        </h3>
        <p className="text-[#cccccc] text-xs mb-4">
          Current: <span className="text-[#4ec9b0] font-mono">{currentEol}</span>
        </p>
        <div className="space-y-2 mb-4">
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setEol(opt.value)}
              className={`w-full px-4 py-3 rounded text-sm text-left transition-colors ${
                eol === opt.value
                  ? 'bg-[#0e639c] text-white'
                  : 'text-[#cccccc] hover:bg-[#3c3c3c]'
              }`}
            >
              <div className="font-medium">{opt.label}</div>
              <div className="text-xs opacity-70">{opt.description}</div>
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-[#cccccc] hover:bg-[#3c3c3c] rounded transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="px-4 py-2 text-sm bg-[#0e639c] text-white hover:bg-[#1177bb] rounded transition-colors"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

export default EolModal;