import React, { useEffect, useRef, useState } from 'react';
import { Cloud, RefreshCw, Sparkles, Type, Pencil, MessageSquare } from 'lucide-react';

type TokenClass = 'kw' | 'type' | 'str' | 'var' | 'fn' | 'bool' | 'com' | 'p';
type Token = [string, TokenClass];

const TOKEN_COLORS: Record<TokenClass, string> = {
  kw: '#C586C0',
  type: '#4EC9B0',
  str: '#CE9178',
  var: '#9CDCFE',
  fn: '#DCDCAA',
  bool: '#569CD6',
  com: '#6A9955',
  p: '#D4D4D4'
};

const SNIPPETS: { label: string; tokens: Token[] }[] = [
  {
    label: 'welcome.js — workspace',
    tokens: [
      ['function', 'kw'], [' ', 'p'], ['welcomeTeam', 'fn'], ['() {\n', 'p'],
      ['  console', 'var'], ['.', 'p'], ['log', 'fn'], ['(', 'p'], ['"Hello team! 👋"', 'str'], [');\n', 'p'],
      ['  console', 'var'], ['.', 'p'], ['log', 'fn'], ['(', 'p'], ["\"Let's build something great together.\"", 'str'], [');\n', 'p'],
      ['}\n\n', 'p'],
      ['welcomeTeam', 'fn'],
['(', 'p'],
[')', 'p'],
[';', 'p']


    ]
  },
  {
    label: 'main.ts — workspace',
    tokens: [
      ['import', 'kw'], [' { ', 'p'], ['Session', 'type'], [' } ', 'p'], ['from', 'kw'], [' ', 'p'], ["'./cloud'", 'str'], ['\n', 'p'],
      ['import', 'kw'], [' { ', 'p'], ['Team', 'type'], [' } ', 'p'], ['from', 'kw'], [' ', 'p'], ["'./collab'", 'str'], ['\n\n', 'p'],
      ['const', 'kw'], [' ', 'p'], ['ide', 'var'], [' = ', 'p'], ['new', 'kw'], [' ', 'p'], ['Session', 'type'], ['({\n', 'p'],
      ['  workspace', 'var'], [': ', 'p'], ["'main'", 'str'], [',\n', 'p'],
      ['  sync', 'var'], [': ', 'p'], ['true', 'bool'], [',\n', 'p'],
      ['});', 'p'], ['\n\n', 'p'],
      ['await', 'kw'], [' ', 'p'], ['Team', 'type'], ['.', 'p'], ['join', 'fn'], ['(', 'p'], ['ide', 'var'], [');', 'p'], ['\n', 'p'],
      ['ide', 'var'], ['.', 'p'], ['on', 'fn'], ["('edit', ", 'p'], ['render', 'var'], [');', 'p'], ['\n\n', 'p'],
      ['// ready', 'com']
    ]
  },
  {
    label: 'sync.py — workspace',
    tokens: [
      ['def', 'kw'], [' ', 'p'], ['sync_workspace', 'fn'], ['(', 'p'], ['team', 'var'], ['):\n', 'p'],
      ['    session', 'var'], [' = ', 'p'], ['CloudSession', 'type'], ['(', 'p'], ['team', 'var'], [')\n', 'p'],
      ['    session', 'var'], ['.', 'p'], ['connect', 'fn'], ['()\n', 'p'],
      ['    for', 'kw'], [' ', 'p'], ['member', 'var'], [' ', 'p'], ['in', 'kw'], [' ', 'p'], ['team', 'var'], ['.', 'p'], ['online', 'fn'], ['():\n', 'p'],
      ['        session', 'var'], ['.', 'p'], ['watch', 'fn'], ['(', 'p'], ['member', 'var'], [')\n\n', 'p'],
      ['    return', 'kw'], [' ', 'p'], ['session', 'var'], ['\n\n', 'p'],
      ['# live', 'com']
    ]
  }
];

function flatten(tokens: Token[]): Token[] {
  const out: Token[] = [];
  tokens.forEach(([text, cls]) => {
    for (const ch of text) out.push([ch, cls]);
  });
  return out;
}

const TYPE_SPEED_MS = 18;
const PAUSE_BETWEEN_SNIPPETS_MS = 2200;

const CodeEditorPanel: React.FC = () => {
  const [snippetIndex, setSnippetIndex] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [collaboratorCount, setCollaboratorCount] = useState(3);
  const [dotVisible, setDotVisible] = useState(true);
  const flatTokens = useRef(flatten(SNIPPETS[0].tokens));

  // Typing animation loop
  useEffect(() => {
    flatTokens.current = flatten(SNIPPETS[snippetIndex].tokens);
    setCharCount(0);

    let i = 0;
    let timeoutId: ReturnType<typeof setTimeout>;

    const tick = () => {
      if (i <= flatTokens.current.length) {
        setCharCount(i);
        i++;
        timeoutId = setTimeout(tick, TYPE_SPEED_MS);
      } else {
        timeoutId = setTimeout(() => {
          setSnippetIndex((prev) => (prev + 1) % SNIPPETS.length);
        }, PAUSE_BETWEEN_SNIPPETS_MS);
      }
    };

    timeoutId = setTimeout(tick, TYPE_SPEED_MS);
    return () => clearTimeout(timeoutId);
  }, [snippetIndex]);

  // Collaborator count fluctuation
  useEffect(() => {
    const interval = setInterval(() => {
      setCollaboratorCount(2 + Math.floor(Math.random() * 3));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Connected dot pulse
  useEffect(() => {
    const interval = setInterval(() => {
      setDotVisible((prev) => !prev);
    }, 800);
    return () => clearInterval(interval);
  }, []);

  // Build colored segments (grouped runs of same class) up to charCount
  const visible = flatTokens.current.slice(0, charCount);
  const segments: Token[] = [];
  for (const [ch, cls] of visible) {
    const last = segments[segments.length - 1];
    if (last && last[1] === cls) {
      last[0] += ch;
    } else {
      segments.push([ch, cls]);
    }
  }

  return (
    <div className="w-full max-w-[560px] animate-fadeIn">
      {/* Editor window — relative so the toolbar below anchors to THIS box only */}
      <div className="relative rounded-lg border border-border bg-[#1E1E1E] shadow-none">
        {/* Inner clipping wrapper — keeps corners rounded without clipping the toolbar,
            which lives outside this wrapper but inside the relative editor box */}
        <div className="rounded-lg overflow-hidden">
          {/* Title bar */}
          <div className="flex items-center justify-between px-4 h-9 bg-topbar border-b border-border">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4B5563]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#4B5563]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#4B5563]" />
            </div>
            <span className="text-xs text-secondary font-medium">
              {SNIPPETS[snippetIndex].label}
            </span>
            <div className="flex items-center gap-3">
              <Cloud size={13} className="text-secondary" />
              <RefreshCw size={13} className="text-secondary" />
            </div>
          </div>

          {/* Code body — live typing, syntax-highlighted */}
          <div className="px-4 py-4 bg-[#1E1E1E] min-h-[200px]">
            <pre className="m-0 text-[13px] leading-6 font-mono whitespace-pre-wrap break-words">
              {segments.map(([text, cls], idx) => (
                <span key={idx} style={{ color: TOKEN_COLORS[cls] }}>
                  {text}
                </span>
              ))}
              <span className="inline-block w-[7px] h-[15px] align-middle bg-[#D4D4D4] ml-[1px] animate-pulse" />
            </pre>
          </div>

          {/* Status bar */}
          <div className="flex items-center justify-between px-4 h-8 bg-topbar border-t border-border text-xs">
            <div className="flex items-center gap-1.5 text-secondary">
              <span
                className="w-1.5 h-1.5 rounded-full bg-success transition-opacity duration-300"
                style={{ opacity: dotVisible ? 1 : 0.3 }}
              />
              <span>Connected</span>
              <span className="text-border mx-1">·</span>
              <span>main</span>
            </div>
            <div className="flex items-center gap-2 text-secondary">
              <div className="flex -space-x-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-accent border border-topbar" />
                <span className="w-3.5 h-3.5 rounded-full bg-secondary border border-topbar" />
                <span className="w-3.5 h-3.5 rounded-full bg-success border border-topbar" />
              </div>
              <span>{collaboratorCount} collaborators</span>
            </div>
          </div>
        </div>

        {/* Floating toolbar — anchored to THIS editor box's bottom edge, half-overlapping it,
            like a docked action bar. Cannot detach/float away regardless of parent overflow. */}
        <div className="absolute left-1/2 bottom-0 translate-y-1/2 -translate-x-1/2 flex items-center gap-1 bg-card border border-border rounded-full px-2 py-1.5 z-10">
          <button className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-btn-hover transition-colors duration-150">
            <Sparkles size={14} className="text-secondary" />
          </button>
          <button className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-btn-hover transition-colors duration-150">
            <Type size={14} className="text-secondary" />
          </button>
          <button className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-btn-hover transition-colors duration-150">
            <Pencil size={14} className="text-secondary" />
          </button>
          <button className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-btn-hover transition-colors duration-150">
            <MessageSquare size={14} className="text-secondary" />
          </button>
        </div>
      </div>

      {/* Cloud sync caption — pushed down with margin so the overlapping toolbar
          (which sticks out below the editor by half its height, ~20px) never overlaps it */}
      <div className="flex items-center justify-center gap-1.5 mt-9 text-xs text-secondary">
        <Cloud size={12} />
        <span>Cloud workspace synced</span>
        <span className="w-1.5 h-1.5 rounded-full bg-success" />
      </div>
    </div>
  );
};

export default CodeEditorPanel;