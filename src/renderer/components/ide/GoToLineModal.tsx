// src/renderer/components/ide/GoToLineModal.tsx
import React, { useState, useEffect, useRef } from 'react';

interface GoToLineModalProps {
  isOpen: boolean;
  currentLine: number;
  totalLines: number;
  onClose: () => void;
  onConfirm: (line: number) => void;
}

const GoToLineModal: React.FC<GoToLineModalProps> = ({
  isOpen,
  currentLine,
  totalLines,
  onClose,
  onConfirm,
}) => {
  const [line, setLine] = useState<string>(String(currentLine));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setLine(String(currentLine));
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen, currentLine]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    const lineNum = parseInt(line, 10);
    if (!isNaN(lineNum) && lineNum > 0 && lineNum <= totalLines) {
      onConfirm(lineNum);
    } else {
      alert(`Please enter a valid line number (1-${totalLines})`);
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
    >
      <div 
        className="bg-[#252526] rounded-lg p-6 min-w-[350px] border border-[#3c3c3c] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-white text-sm font-medium mb-2">Go to Line</h3>
        <p className="text-[#cccccc] text-xs mb-3">
          Enter line number (1-{totalLines})
        </p>
        <input
          ref={inputRef}
          type="number"
          min={1}
          max={totalLines}
          value={line}
          onChange={(e) => setLine(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full bg-[#3c3c3c] text-white text-sm px-3 py-2 rounded border border-[#4c4c4c] mb-4 focus:outline-none focus:border-[#0e639c]"
          placeholder="Line number..."
        />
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
            Go
          </button>
        </div>
      </div>
    </div>
  );
};

export default GoToLineModal;