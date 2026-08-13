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
        className="bg-[#252526] rounded-lg p-6 min-w-[320px] border border-[#3c3c3c] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-white text-sm font-medium mb-2">
          Change Indentation Size
        </h3>
        <p className="text-[#cccccc] text-xs mb-4">
          Current: <span className="text-[#4ec9b0] font-mono">{currentSize}</span> spaces
        </p>
        <div className="flex gap-2 mb-4">
          {sizes.map((s) => (
            <button
              key={s}
              onClick={() => setSize(s)}
              className={`px-4 py-2 rounded text-sm transition-colors ${
                size === s
                  ? 'bg-[#0e639c] text-white'
                  : 'bg-[#3c3c3c] text-[#cccccc] hover:bg-[#4c4c4c]'
              }`}
            >
              {s}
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
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default IndentSizeModal;