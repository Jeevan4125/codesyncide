// src/renderer/ide/GoTo/GoToLineModal.tsx

import React, { useState, useEffect, useRef } from 'react';
import { X, Hash, ArrowRight, AlertCircle } from 'lucide-react';

interface GoToLineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoToLine: (line: number) => void;
  maxLine?: number;
  currentFile?: string;
}

const GoToLineModal: React.FC<GoToLineModalProps> = ({
  isOpen,
  onClose,
  onGoToLine,
  maxLine = 1000,
  currentFile,
}) => {
  const [lineNumber, setLineNumber] = useState('');
  const [error, setError] = useState('');
  const [actualMaxLine, setActualMaxLine] = useState(maxLine);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Get the actual line count from the Monaco editor
  const getActualMaxLine = (): number => {
    console.log('🔍 Attempting to get line count...');
    
    // Method 1: Try window.__activeEditor
    if ((window as any).__activeEditor) {
      try {
        const editor = (window as any).__activeEditor;
        console.log('🔍 Found window.__activeEditor');
        
        if (editor.getModel) {
          const model = editor.getModel();
          if (model && model.getLineCount) {
            const count = model.getLineCount();
            console.log(`📊 Line count from window.__activeEditor: ${count}`);
            if (count > 0) return count;
          }
        }
      } catch (e) {
        console.log('Error getting from window.__activeEditor:', e);
      }
    }

    // Method 2: Try window.__monacoEditor
    if ((window as any).__monacoEditor) {
      try {
        const editor = (window as any).__monacoEditor;
        console.log('🔍 Found window.__monacoEditor');
        
        if (editor.getModel) {
          const model = editor.getModel();
          if (model && model.getLineCount) {
            const count = model.getLineCount();
            console.log(`📊 Line count from window.__monacoEditor: ${count}`);
            if (count > 0) return count;
          }
        }
      } catch (e) {
        console.log('Error getting from window.__monacoEditor:', e);
      }
    }

    // Method 3: Try to get from the DOM element
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      console.log('🔍 Found .monaco-editor element');
      
      // Try all possible property names
      const editorInstance = (editorElement as any).__editor || 
                            (editorElement as any)._editor ||
                            (editorElement as any).editor ||
                            (editorElement as any).__monacoEditor;
      
      if (editorInstance && editorInstance.getModel) {
        try {
          const model = editorInstance.getModel();
          if (model && model.getLineCount) {
            const count = model.getLineCount();
            console.log(`📊 Line count from DOM editor: ${count}`);
            if (count > 0) return count;
          }
        } catch (e) {
          console.log('Error getting from DOM editor:', e);
        }
      }
    }

    // Method 4: Try to get from window.monaco
    if ((window as any).monaco) {
      try {
        console.log('🔍 Trying window.monaco');
        const editors = (window as any).monaco.editor.getEditors?.();
        if (editors && editors.length > 0) {
          const editor = editors[0];
          console.log(`🔍 Found ${editors.length} editor(s) in window.monaco`);
          
          if (editor && editor.getModel) {
            const model = editor.getModel();
            if (model && model.getLineCount) {
              const count = model.getLineCount();
              console.log(`📊 Line count from window.monaco: ${count}`);
              if (count > 0) return count;
            }
          }
        }
      } catch (e) {
        console.log('Error getting from window.monaco:', e);
      }
    }

    // Method 5: Fallback to textarea
    const textareas = document.querySelectorAll('textarea');
    console.log(`🔍 Found ${textareas.length} textarea(s)`);
    
    for (const ta of textareas) {
      if (ta.value && ta.value.length > 0) {
        const lines = ta.value.split('\n');
        const count = lines.length;
        console.log(`📊 Line count from textarea: ${count}`);
        if (count > 0) return count;
      }
    }

    console.log('📊 No editor found, defaulting to 1000');
    return 1000;
  };

  // Update max line when modal opens
  useEffect(() => {
    if (isOpen) {
      const lines = getActualMaxLine();
      console.log(`📊 Final line count detected: ${lines}`);
      setActualMaxLine(lines);
      setLineNumber('');
      setError('');
      
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 150);
    }
  }, [isOpen]);

  // Handle keyboard events
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'Enter':
          e.preventDefault();
          handleGoToLine();
          break;
        case 'Escape':
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, lineNumber]);

  const handleGoToLine = () => {
    const num = parseInt(lineNumber, 10);
    if (isNaN(num) || num < 1) {
      setError('Please enter a valid line number');
      return;
    }
    if (num > actualMaxLine) {
      setError(`Line ${num} exceeds document length (${actualMaxLine} lines)`);
      return;
    }
    setError('');
    onGoToLine(num);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/50 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-md w-full mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-topbar">
          <Hash size={18} className="text-secondary" />
          <input
            ref={inputRef}
            type="number"
            value={lineNumber}
            onChange={(e) => {
              setLineNumber(e.target.value);
              setError('');
            }}
            placeholder={`Enter line number (1-${actualMaxLine})...`}
            className="flex-1 bg-transparent outline-none text-sm text-primary placeholder-secondary"
            min="1"
            max={actualMaxLine}
            autoComplete="off"
          />
          <span className="text-[10px] text-secondary/50 px-2 py-1 bg-btn rounded font-mono">
            ESC
          </span>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={16} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {error && (
            <div ref={errorRef} className="flex items-center gap-2 text-sm text-red-400 mb-3 p-2 bg-red-500/10 rounded border border-red-500/20">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
          
          <div className="flex items-center justify-between">
            <div className="text-xs text-secondary/70">
              {currentFile && (
                <span className="flex items-center gap-1">
                  <span>📄</span>
                  <span className="truncate max-w-[200px]">{currentFile}</span>
                </span>
              )}
              <span className="ml-2">• Max line: {actualMaxLine}</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="px-3 py-1.5 rounded bg-btn text-secondary text-xs hover:bg-btn-hover transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleGoToLine}
                className="px-3 py-1.5 rounded bg-primary text-white text-xs hover:bg-primary/90 transition-colors flex items-center gap-1"
              >
                Go to Line
                <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Quick line shortcuts */}
          <div className="mt-3 pt-3 border-t border-border">
            <div className="flex gap-1 flex-wrap">
              <button
                onClick={() => {
                  setLineNumber('1');
                  setError('');
                }}
                className="px-2 py-0.5 text-[10px] bg-btn hover:bg-btn-hover rounded transition-colors text-secondary"
              >
                Top
              </button>
              <button
                onClick={() => {
                  const mid = Math.floor(actualMaxLine / 2);
                  setLineNumber(String(mid));
                  setError('');
                }}
                className="px-2 py-0.5 text-[10px] bg-btn hover:bg-btn-hover rounded transition-colors text-secondary"
              >
                Middle
              </button>
              <button
                onClick={() => {
                  setLineNumber(String(actualMaxLine));
                  setError('');
                }}
                className="px-2 py-0.5 text-[10px] bg-btn hover:bg-btn-hover rounded transition-colors text-secondary"
              >
                Bottom
              </button>
              {actualMaxLine > 10 && (
                <>
                  <button
                    onClick={() => {
                      const newVal = Math.max(1, actualMaxLine - 10);
                      setLineNumber(String(newVal));
                      setError('');
                    }}
                    className="px-2 py-0.5 text-[10px] bg-btn hover:bg-btn-hover rounded transition-colors text-secondary"
                  >
                    -10
                  </button>
                  <button
                    onClick={() => {
                      const newVal = Math.min(actualMaxLine, actualMaxLine + 10);
                      setLineNumber(String(newVal));
                      setError('');
                    }}
                    className="px-2 py-0.5 text-[10px] bg-btn hover:bg-btn-hover rounded transition-colors text-secondary"
                  >
                    +10
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GoToLineModal;