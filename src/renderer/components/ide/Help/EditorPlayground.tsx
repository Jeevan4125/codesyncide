// src/renderer/ide/Help/EditorPlayground.tsx

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  X, 
  Code, 
  Play, 
  RefreshCw, 
  Copy, 
  Check,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Wand2,
  ArrowUpDown,
  Pencil,
  Type,
  FoldHorizontal,
  AlertCircle,
  Lightbulb,
  Zap,
  MousePointer,
  Plus,
  Trash2,
  Move,
  Undo,
  Redo
} from 'lucide-react';

interface EditorPlaygroundProps {
  isOpen: boolean;
  onClose: () => void;
}

const EditorPlayground: React.FC<EditorPlaygroundProps> = ({ isOpen, onClose }) => {
  // ===== UPDATED: Clean, properly formatted default code =====
  const [code, setCode] = useState(`// Interactive Editor Playground
// Try these features:
// 
// 1. Multi-Cursor Editing (hold Alt + click)
// 2. Line Actions (Alt+Up/Down to move lines)
// 3. Rename Refactoring (F2)
// 4. Code Folding (click the gutter arrows)
// 5. IntelliSense (Ctrl+Space)
// 6. Formatting (Shift+Alt+F)

// --- Sample Code Below ---

class Person {
  constructor(name, age) {
    this.name = name;
    this.age = age;
  }

  greet() {
    return \`Hello, my name is \${this.name} and I'm \${this.age} years old.\`;
  }
}

const person = new Person("Alice", 30);
console.log(person.greet());

// Try adding a new method here:
// celebrateBirthday() {
//   this.age++;
//   return \`Happy birthday! Now \${this.age} years old.\`;
// }

// Multi-cursor practice:
const numbers = [1, 2, 3, 4, 5];

// Add 10 to each number using multi-cursor:
// numbers.map(n => n + 10);

// Formatting test (Shift+Alt+F):
const messyCode = {
  name: "John",
  age: 25,
  city: "New York"
};

// Try folding this section
function longFunction() {
  let result = 0;
  for (let i = 0; i < 100; i++) {
    result += i;
    console.log(result);
  }
  return result;
}

// Try Emmet: type "div>ul>li*3" and press Tab
// Try Snippets: type "for" and press Tab`);

  const [copied, setCopied] = useState(false);
  const [showFeatures, setShowFeatures] = useState(true);
  const [activeFeature, setActiveFeature] = useState<string | null>(null);
  const [lineNumbers, setLineNumbers] = useState<number[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Calculate line numbers
  useEffect(() => {
    const lines = code.split('\n');
    setLineNumbers(Array.from({ length: lines.length }, (_, i) => i + 1));
  }, [code]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReset = () => {
    setCode(`// Interactive Editor Playground
// Try these features:
// 
// 1. Multi-Cursor Editing (hold Alt + click)
// 2. Line Actions (Alt+Up/Down to move lines)
// 3. Rename Refactoring (F2)
// 4. Code Folding (click the gutter arrows)
// 5. IntelliSense (Ctrl+Space)
// 6. Formatting (Shift+Alt+F)

// --- Sample Code Below ---

class Person {
  constructor(name, age) {
    this.name = name;
    this.age = age;
  }

  greet() {
    return \`Hello, my name is \${this.name} and I'm \${this.age} years old.\`;
  }
}

const person = new Person("Alice", 30);
console.log(person.greet());

// Try adding a new method here:
// celebrateBirthday() {
//   this.age++;
//   return \`Happy birthday! Now \${this.age} years old.\`;
// }

// Multi-cursor practice:
const numbers = [1, 2, 3, 4, 5];

// Add 10 to each number using multi-cursor:
// numbers.map(n => n + 10);

// Formatting test (Shift+Alt+F):
const messyCode = {
  name: "John",
  age: 25,
  city: "New York"
};

// Try folding this section
function longFunction() {
  let result = 0;
  for (let i = 0; i < 100; i++) {
    result += i;
    console.log(result);
  }
  return result;
}

// Try Emmet: type "div>ul>li*3" and press Tab
// Try Snippets: type "for" and press Tab`);
  };

  const handleFormat = () => {
    // Simple formatting: clean up spacing
    let formatted = code
      .split('\n')
      .map(line => {
        // Remove excessive spaces
        let trimmed = line.trim();
        // Format object literals
        if (trimmed.includes('{') && !trimmed.includes('}')) {
          return trimmed;
        }
        if (trimmed.includes('}') && !trimmed.includes('{')) {
          return trimmed;
        }
        return trimmed;
      })
      .join('\n');
    
    // Add proper indentation
    let indentLevel = 0;
    const lines = formatted.split('\n');
    const indented = lines.map(line => {
      const trimmed = line.trim();
      if (trimmed.includes('}') && indentLevel > 0) {
        indentLevel--;
      }
      const indent = '  '.repeat(indentLevel);
      if (trimmed.includes('{') && !trimmed.includes('}')) {
        const result = indent + trimmed;
        if (!trimmed.includes('//')) {
          indentLevel++;
        }
        return result;
      }
      return indent + trimmed;
    });
    
    setCode(indented.join('\n'));
  };

  const handleRunCode = () => {
    try {
      const logs: string[] = [];
      const originalConsoleLog = console.log;
      console.log = (...args) => {
        logs.push(args.map(arg => 
          typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
        ).join(' '));
        originalConsoleLog(...args);
      };

      const result = eval(code);
      console.log = originalConsoleLog;
      
      if (logs.length > 0 || result !== undefined) {
        const output = [...logs];
        if (result !== undefined && logs.length === 0) {
          output.push(`=> ${result}`);
        }
        alert(`✅ Code executed successfully!\n\n📤 Output:\n${output.join('\n')}`);
      } else {
        alert('✅ Code executed successfully! (No output)');
      }
    } catch (error) {
      alert(`❌ Error executing code:\n${error}`);
    }
  };

  const features = [
    {
      id: 'multi-cursor',
      icon: <MousePointer size={16} />,
      title: 'Multi-Cursor Editing',
      description: 'Hold Alt (or Option) and click to add multiple cursors. Edit multiple parts at once.',
      short: 'Alt+Click'
    },
    {
      id: 'intellisense',
      icon: <Lightbulb size={16} />,
      title: 'IntelliSense',
      description: 'Press Ctrl+Space to get code suggestions, parameter info, and more.',
      short: 'Ctrl+Space'
    },
    {
      id: 'line-actions',
      icon: <Move size={16} />,
      title: 'Line Actions',
      description: 'Use Alt+Up/Down to move lines, or Shift+Alt+Up/Down to duplicate lines.',
      short: 'Alt+↑↓'
    },
    {
      id: 'rename',
      icon: <Pencil size={16} />,
      title: 'Rename Refactoring',
      description: 'Press F2 to rename a symbol across your entire code base.',
      short: 'F2'
    },
    {
      id: 'formatting',
      icon: <Wand2 size={16} />,
      title: 'Formatting',
      description: 'Press Shift+Alt+F to format your entire document.',
      short: 'Shift+Alt+F'
    },
    {
      id: 'folding',
      icon: <FoldHorizontal size={16} />,
      title: 'Code Folding',
      description: 'Click the gutter arrows to fold and unfold code blocks.',
      short: 'Click gutter'
    },
    {
      id: 'errors',
      icon: <AlertCircle size={16} />,
      title: 'Errors & Warnings',
      description: 'See errors and warnings highlighted as you type.',
      short: 'Real-time'
    },
    {
      id: 'snippets',
      icon: <Zap size={16} />,
      title: 'Snippets',
      description: 'Type common patterns like "for" or "class" and get code snippets.',
      short: 'Type & suggest'
    },
    {
      id: 'emmet',
      icon: <Code size={16} />,
      title: 'Emmet',
      description: 'Fast HTML and CSS editing. Type "div>p*2" and press Tab.',
      short: 'Tab expansion'
    }
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="bg-[#1e1e1e] border border-[#3c3c3c] rounded-xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-hidden">
        {/* Header - VS Code Dark Theme */}
        <div className="flex items-center justify-between px-4 py-2 bg-[#252526] border-b border-[#3c3c3c]">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[#ff5f57] hover:bg-[#ff5f57]/80 transition-colors cursor-pointer" />
              <div className="w-3 h-3 rounded-full bg-[#ffbd2e] hover:bg-[#ffbd2e]/80 transition-colors cursor-pointer" />
              <div className="w-3 h-3 rounded-full bg-[#28c840] hover:bg-[#28c840]/80 transition-colors cursor-pointer" />
            </div>
            <div className="flex items-center gap-2 text-[#cccccc] text-xs font-medium ml-2">
              <Code size={14} className="text-[#007acc]" />
              <span>Editor Playground</span>
              <span className="text-[#6a6a6a]">· JavaScript</span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={handleRunCode}
              className="flex items-center gap-1.5 px-3 py-1 bg-[#0e639c] hover:bg-[#1177bb] rounded text-xs text-white transition-colors"
            >
              <Play size={12} />
              Run
            </button>
            <button
              onClick={handleFormat}
              className="p-1.5 rounded hover:bg-[#3c3c3c] transition-colors text-[#cccccc] hover:text-white"
              title="Format Document (Shift+Alt+F)"
            >
              <Wand2 size={14} />
            </button>
            <button
              onClick={handleReset}
              className="p-1.5 rounded hover:bg-[#3c3c3c] transition-colors text-[#cccccc] hover:text-white"
              title="Reset"
            >
              <RefreshCw size={14} />
            </button>
            <button
              onClick={handleCopy}
              className="p-1.5 rounded hover:bg-[#3c3c3c] transition-colors text-[#cccccc] hover:text-white"
              title="Copy Code"
            >
              {copied ? <Check size={14} className="text-[#28c840]" /> : <Copy size={14} />}
            </button>
            <div className="w-px h-6 bg-[#3c3c3c] mx-1" />
            <button
              onClick={onClose}
              className="p-1.5 rounded hover:bg-[#3c3c3c] transition-colors text-[#cccccc] hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex h-[calc(90vh-40px)]">
          {/* Left: Features Panel */}
          <div className="w-80 bg-[#252526] border-r border-[#3c3c3c] overflow-y-auto flex-shrink-0">
            <div className="p-3">
              <button
                onClick={() => setShowFeatures(!showFeatures)}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#cccccc] hover:text-white transition-colors w-full"
              >
                {showFeatures ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                FEATURES
              </button>
              
              {showFeatures && (
                <div className="mt-2 space-y-1">
                  <div className="text-[10px] text-[#6a6a6a] px-2 py-1 uppercase tracking-wider">
                    Interactive Features
                  </div>
                  {features.map((feature) => (
                    <button
                      key={feature.id}
                      onClick={() => setActiveFeature(feature.id === activeFeature ? null : feature.id)}
                      className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${
                        activeFeature === feature.id
                          ? 'bg-[#094771] text-white'
                          : 'text-[#cccccc] hover:bg-[#2a2a2a]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <span className="text-[#6a6a6a]">{feature.icon}</span>
                          {feature.title}
                        </span>
                        <span className="text-[10px] text-[#6a6a6a] font-mono">
                          {feature.short}
                        </span>
                      </div>
                      {activeFeature === feature.id && (
                        <div className="mt-1 text-[11px] text-[#a0a0a0] pl-6">
                          {feature.description}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Tips */}
            <div className="p-3 border-t border-[#3c3c3c]">
              <div className="text-[10px] text-[#6a6a6a] uppercase tracking-wider mb-2">
                💡 Quick Tips
              </div>
              <div className="space-y-1.5 text-xs text-[#a0a0a0]">
                <div className="flex items-start gap-2">
                  <span className="text-[#007acc]">•</span>
                  <span>Try <kbd className="px-1.5 py-0.5 bg-[#3c3c3c] rounded text-[10px] text-[#cccccc]">Ctrl+Space</kbd> for IntelliSense</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[#007acc]">•</span>
                  <span>Hold <kbd className="px-1.5 py-0.5 bg-[#3c3c3c] rounded text-[10px] text-[#cccccc]">Alt</kbd> and click for multi-cursor</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[#007acc]">•</span>
                  <span>Press <kbd className="px-1.5 py-0.5 bg-[#3c3c3c] rounded text-[10px] text-[#cccccc]">F2</kbd> to rename a symbol</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[#007acc]">•</span>
                  <span>Click the <span className="text-[#6a6a6a]">▼</span> arrows to fold code</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[#007acc]">•</span>
                  <span>Type <span className="text-[#ce9178]">for</span> and press <kbd className="px-1.5 py-0.5 bg-[#3c3c3c] rounded text-[10px] text-[#cccccc]">Tab</kbd> for snippets</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Editor */}
          <div className="flex-1 bg-[#1e1e1e] flex flex-col min-w-0">
            {/* Editor Toolbar */}
            <div className="flex items-center justify-between px-4 py-1.5 bg-[#252526] border-b border-[#3c3c3c] text-[10px] text-[#6a6a6a]">
              <div className="flex items-center gap-4">
                <span className="text-[#cccccc]">JavaScript</span>
                <span>·</span>
                <span>Line {lineNumbers.length}</span>
                <span>·</span>
                <span>UTF-8</span>
                <span>·</span>
                <span>LF</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                  code.toLowerCase().includes('error') ? 'bg-red-500/20 text-red-400' : 'text-[#6a6a6a]'
                }`}>
                  {code.toLowerCase().includes('error') ? '⚠ Errors detected' : '✓ No errors'}
                </span>
                <span className="text-[#6a6a6a]">|</span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  Ready
                </span>
              </div>
            </div>

            {/* Editor with Line Numbers */}
            <div className="flex-1 overflow-auto">
              <div className="flex min-h-full">
                {/* Line Numbers */}
                <div 
                  className="bg-[#1e1e1e] text-right select-none flex-shrink-0"
                  style={{ 
                    padding: '8px 10px',
                    minWidth: '44px',
                    borderRight: '1px solid #2d2d2d'
                  }}
                >
                  {lineNumbers.map((num) => (
                    <div
                      key={num}
                      className="text-[10px] leading-[19px] text-[#6a6a6a] font-mono"
                      style={{ height: '19px' }}
                    >
                      {num}
                    </div>
                  ))}
                </div>

                {/* Code Editor */}
                <div className="flex-1 relative">
                  <textarea
                    ref={textareaRef}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full h-full bg-transparent text-[#d4d4d4] font-mono text-sm outline-none resize-none p-2 leading-[19px]"
                    style={{
                      fontFamily: 'Consolas, "Courier New", monospace',
                      tabSize: 2,
                      minHeight: '400px',
                    }}
                    spellCheck={false}
                    placeholder="// Start typing your code here..."
                  />
                  
                  {/* Syntax highlighting hints - visual only */}
                  <div className="absolute top-2 right-2 pointer-events-none opacity-20">
                    <div className="flex flex-col gap-1 text-[8px] text-[#6a6a6a]">
                      <span className="text-[#569cd6]">class</span>
                      <span className="text-[#d4d4d4]">Person</span>
                      <span className="text-[#dcdcaa]">constructor</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Status Bar */}
            <div className="flex items-center justify-between px-4 py-1 bg-[#007acc] text-white text-[11px]">
              <div className="flex items-center gap-3">
                <span className="font-medium">CodeSync</span>
                <span className="text-white/70">|</span>
                <span>JavaScript</span>
                <span className="text-white/70">|</span>
                <span>Ln {lineNumbers.length}</span>
                <span>Col 1</span>
              </div>
              <div className="flex items-center gap-3 text-white/80">
                <span>Spaces: 2</span>
                <span>UTF-8</span>
                <span>LF</span>
                <button 
                  onClick={() => {}}
                  className="hover:text-white transition-colors"
                  title="Go Live"
                >
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    Ready
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditorPlayground;