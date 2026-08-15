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

  const filteredLanguages = languages.filter((lang) =>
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
        className="rounded-lg p-6 min-w-[400px] max-w-[500px] shadow-xl max-h-[80vh] flex flex-col"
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
          Change Language Mode
        </h3>
        <p className="text-xs mb-3" style={{ color: 'var(--vsc-menu-foreground, #cccccc)' }}>
          Current:{' '}
          <span
            className="font-mono"
            style={{ color: 'var(--vsc-accent-color, #4ec9b0)' }}
          >
            {currentLanguage}
          </span>
        </p>
        <input
          type="text"
          placeholder="Search languages..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="text-sm px-3 py-2 rounded mb-3 outline-none"
          style={{
            backgroundColor: 'var(--vsc-input-background, #3c3c3c)',
            color: 'var(--vsc-input-foreground, #ffffff)',
            border: '1px solid var(--vsc-input-border, #4c4c4c)',
          }}
          autoFocus
        />
        <div className="flex-1 overflow-y-auto max-h-[300px]">
          <div className="grid grid-cols-2 gap-1">
            {filteredLanguages.map((lang) => (
              <button
                key={lang}
                onClick={() => handleSelectLanguage(lang)}
                className="px-3 py-1.5 rounded text-xs text-left transition-colors"
                style={
                  language === lang
                    ? {
                        backgroundColor: 'var(--vsc-accent-color, #0e639c)',
                        color: 'var(--vsc-button-foreground, #ffffff)',
                      }
                    : {
                        color: 'var(--vsc-menu-foreground, #cccccc)',
                      }
                }
                onMouseEnter={(e) => {
                  if (language !== lang) {
                    e.currentTarget.style.backgroundColor =
                      'var(--vsc-menu-selection-background, rgba(255,255,255,0.1))';
                  }
                }}
                onMouseLeave={(e) => {
                  if (language !== lang) {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }
                }}
              >
                {lang}
              </button>
            ))}
          </div>
          {filteredLanguages.length === 0 && (
            <p
              className="text-xs text-center py-4"
              style={{ color: 'var(--vsc-description-foreground, #cccccc)' }}
            >
              No languages found
            </p>
          )}
        </div>
        <div
          className="flex justify-end gap-2 mt-3 pt-3"
          style={{ borderTop: '1px solid var(--vsc-menu-border, #3c3c3c)' }}
        >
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

export default LanguageModal;