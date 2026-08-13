// src/renderer/components/ide/LanguageModal.tsx
import React, { useState, useEffect } from 'react';

interface LanguageModalProps {
  isOpen: boolean;
  currentLanguage: string;
  onClose: () => void;
  onConfirm: (language: string) => void;
}

const LanguageModal: React.FC<LanguageModalProps> = ({
  isOpen,
  currentLanguage,
  onClose,
  onConfirm,
}) => {
  const [language, setLanguage] = useState(currentLanguage);
  const [searchTerm, setSearchTerm] = useState('');
  
  const languages = [
    'plaintext',
    'javascript',
    'typescript',
    'jsx',
    'tsx',
    'json',
    'css',
    'scss',
    'html',
    'markdown',
    'python',
    'yaml',
    'xml',
    'sql',
    'java',
    'csharp',
    'cpp',
    'go',
    'rust',
    'php',
    'ruby',
    'swift',
    'kotlin',
    'dart',
    'shell',
    'powershell',
    'dockerfile',
    'graphql',
  ];

  const filteredLanguages = languages.filter(lang => 
    lang.toLowerCase().includes(searchTerm.toLowerCase())
  );

  useEffect(() => {
    if (isOpen) {
      setLanguage(currentLanguage);
      setSearchTerm('');
    }
  }, [isOpen, currentLanguage]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (languages.includes(language)) {
      onConfirm(language);
    }
  };

  const handleSelectLanguage = (lang: string) => {
    setLanguage(lang);
    setTimeout(() => onConfirm(lang), 100);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
      onClick={onClose}
    >
      <div 
        className="bg-[#252526] rounded-lg p-6 min-w-[400px] max-w-[500px] border border-[#3c3c3c] shadow-xl max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-white text-sm font-medium mb-2">
          Change Language Mode
        </h3>
        <p className="text-[#cccccc] text-xs mb-3">
          Current: <span className="text-[#4ec9b0] font-mono">{currentLanguage}</span>
        </p>
        <input
          type="text"
          placeholder="Search languages..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="bg-[#3c3c3c] text-white text-sm px-3 py-2 rounded border border-[#4c4c4c] mb-3 focus:outline-none focus:border-[#0e639c]"
          autoFocus
        />
        <div className="flex-1 overflow-y-auto max-h-[300px]">
          <div className="grid grid-cols-2 gap-1">
            {filteredLanguages.map((lang) => (
              <button
                key={lang}
                onClick={() => handleSelectLanguage(lang)}
                className={`px-3 py-1.5 rounded text-xs text-left transition-colors ${
                  language === lang
                    ? 'bg-[#0e639c] text-white'
                    : 'text-[#cccccc] hover:bg-[#3c3c3c]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
          {filteredLanguages.length === 0 && (
            <p className="text-[#cccccc] text-xs text-center py-4">
              No languages found
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 mt-3 pt-3 border-t border-[#3c3c3c]">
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

export default LanguageModal;