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
        className="bg-[#252526] rounded-lg p-6 min-w-[350px] border border-[#3c3c3c] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-white text-sm font-medium mb-2">
          Change Encoding
        </h3>
        <p className="text-[#cccccc] text-xs mb-4">
          Current: <span className="text-[#4ec9b0] font-mono">{currentEncoding}</span>
        </p>
        <div className="space-y-1 mb-4 max-h-[200px] overflow-y-auto">
          {encodings.map((enc) => (
            <button
              key={enc}
              onClick={() => setEncoding(enc)}
              className={`w-full px-3 py-2 rounded text-sm text-left transition-colors ${
                encoding === enc
                  ? 'bg-[#0e639c] text-white'
                  : 'text-[#cccccc] hover:bg-[#3c3c3c]'
              }`}
            >
              {enc}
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

export default EncodingModal;