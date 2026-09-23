import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebglAddon } from '@xterm/addon-webgl';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { TerminalSession, useTerminalStore } from '../../store/terminalStore';
import TerminalSearch from './TerminalSearch';

interface TerminalViewProps {
  session: TerminalSession;
  onRename?: () => void;
  onKill?: () => void;
  onSplit?: () => void;
  onRestart?: () => void;
  onDuplicate?: () => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  show: boolean;
}

const TerminalView: React.FC<TerminalViewProps> = ({ 
  session, 
  onRename, 
  onKill, 
  onSplit,
  onRestart,
  onDuplicate,
}) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({ x: 0, y: 0, show: false });
  const [showSearch, setShowSearch] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const isInitialized = useRef(false);
  const isDisposed = useRef(false);
  const resizeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { settings } = useTerminalStore();

  const handleTerminalData = useCallback((terminalId: string, data: string) => {
    if (terminalId !== session.id) return;
    if (xtermRef.current && !isDisposed.current) {
      xtermRef.current.write(data);
    }
  }, [session.id]);

  const handleTerminalOutput = useCallback((terminalId: string, data: string) => {
    if (terminalId !== session.id) return;
    if (xtermRef.current && !isDisposed.current) {
      xtermRef.current.write(data);
    }
  }, [session.id]);

  const handleTerminalExit = useCallback((terminalId: string, code: number) => {
    if (terminalId !== session.id) return;
    if (xtermRef.current && !isDisposed.current) {
      xtermRef.current.write(`\r\n\x1b[33mProcess exited with code ${code}\x1b[0m\r\n`);
    }
  }, [session.id]);

  const handleTerminalError = useCallback((terminalId: string, error: string) => {
    if (terminalId !== session.id) return;
    if (xtermRef.current && !isDisposed.current) {
      xtermRef.current.write(`\r\n\x1b[31mError: ${error}\x1b[0m\r\n`);
    }
  }, [session.id]);

  /**
   * Handle URL click from terminal - VS Code style
   * Ctrl+Click on localhost URL opens in internal preview
   * Ctrl+Click on external URL opens in default browser
   * 
   * Note: WebLinksAddon callback signature is (event: MouseEvent, uri: string)
   */
  const handleUrlClick = useCallback((event: MouseEvent, uri: string) => {
    // Check if Ctrl or Cmd is held
    const isModifierPressed = event.ctrlKey || event.metaKey;
    
    if (!isModifierPressed) {
      // Normal click - do nothing special, let terminal handle it
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    // Check if it's a localhost URL
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?/.test(uri);
    
    console.log(`[TerminalView] URL clicked: ${uri}, isLocalhost: ${isLocalhost}`);

    if (isLocalhost) {
      // Localhost - open in internal preview
      console.log(`[TerminalView] Opening localhost URL in internal preview: ${uri}`);
      
      // Dispatch event to open internal preview
      const openEvent = new CustomEvent('openLocalhostPreview', {
        detail: { url: uri }
      });
      window.dispatchEvent(openEvent);
    } else {
      // External URL - open in default browser
      console.log(`[TerminalView] Opening external URL: ${uri}`);
      const api = (window as any).electronAPI;
      if (api && api.openExternal) {
        api.openExternal(uri).catch((err: Error) => {
          console.error('Failed to open external URL:', err);
        });
      }
    }
  }, []);

  /**
   * Handle URL hover from terminal - shows tooltip
   */
  const handleUrlHover = useCallback((event: MouseEvent, text: string) => {
    // Optional: Show a tooltip or status message
    console.log(`[TerminalView] URL hover: ${text}`);
  }, []);

  // Initialize xterm.js
  useEffect(() => {
    if (!terminalRef.current || isInitialized.current) return;
    if (session.status === 'exited') return;

    const api = (window as any).electronAPI;
    if (!api || !api.terminal) {
      console.error('Terminal API not available');
      return;
    }

    console.log(`[TerminalView] Initializing xterm for ${session.id}`);

    // Reset disposed state
    isDisposed.current = false;

    // Create terminal with settings
    const term = new Terminal({
      cursorBlink: settings.cursorBlink,
      cursorStyle: settings.cursorStyle,
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily,
      lineHeight: settings.lineHeight,
      scrollback: settings.scrollback,
      theme: {
        background: '#1e1e1e',
        foreground: '#cccccc',
        cursor: '#ffffff',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#ffffff',
      },
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    
    const searchAddon = new SearchAddon();
    term.loadAddon(searchAddon);
    
    // ===== WEB LINKS ADDON - For clickable URLs =====
    // This makes URLs in the terminal clickable with hover underline
    // The callback signature is (event: MouseEvent, uri: string)
    const webLinksAddon = new WebLinksAddon(handleUrlClick, {
      // hover is a function that gets called when hovering over a link
      hover: handleUrlHover,
    });
    term.loadAddon(webLinksAddon);
    
    try {
      const webglAddon = new WebglAddon();
      term.loadAddon(webglAddon);
    } catch (e) {
      console.log('WebGL not available, using canvas renderer');
    }

    term.open(terminalRef.current);
    fitAddon.fit();

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;
    searchAddonRef.current = searchAddon;
    isInitialized.current = true;

    // Send terminal size to Electron
    const { cols, rows } = term;
    api.terminal.resize(session.id, cols, rows).catch((err: Error) => {
      console.error(`Failed to resize terminal ${session.id}:`, err);
    });

    // Handle input from xterm
    term.onData((data) => {
      if (session.status === 'exited') return;
      api.terminal.write(session.id, data).catch((err: Error) => {
        console.error(`Failed to write to terminal ${session.id}:`, err);
      });
    });

    // Handle selection - capture selected text
    term.onSelectionChange(() => {
      const selection = term.getSelection();
      setHasSelection(!!selection);
      if (selection) {
        setSelectedText(selection);
      }
    });

    // Set up IPC listeners
    const removeDataListener = api.terminal.onData(handleTerminalData);
    const removeOutputListener = api.terminal.onOutput?.(handleTerminalOutput);
    const removeExitListener = api.terminal.onExit(handleTerminalExit);
    const removeErrorListener = api.terminal.onError(handleTerminalError);

    // Handle window resize
    const handleResize = () => {
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
      }
      resizeTimeoutRef.current = setTimeout(() => {
        if (fitAddonRef.current && xtermRef.current && !isDisposed.current) {
          try {
            fitAddonRef.current.fit();
            const { cols, rows } = xtermRef.current;
            api.terminal.resize(session.id, cols, rows).catch((err: Error) => {
              console.error(`Failed to resize terminal ${session.id}:`, err);
            });
          } catch (e) {
            // ignore
          }
        }
      }, 100);
    };

    window.addEventListener('resize', handleResize);

    // Keyboard shortcuts
    term.attachCustomKeyEventHandler((e) => {
      // Ctrl+C: interrupt process when no selection, otherwise copy selected text
      if ((e.ctrlKey || e.metaKey) && e.key === 'c' && !e.shiftKey) {
        const selection = term.getSelection();
        if (selection) {
          e.preventDefault();
          navigator.clipboard.writeText(selection).catch(() => {
            document.execCommand('copy');
          });
          return false;
        }

        e.preventDefault();
        if (session.status !== 'exited') {
          const interrupt = '\x03';
          term.write(interrupt);
          api.terminal.write(session.id, interrupt).catch((err: Error) => {
            console.error(`Failed to send interrupt to terminal ${session.id}:`, err);
          });
        }
        return false;
      }
      
      // Ctrl+F for search
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        setShowSearch(true);
        return false;
      }
      
      // Ctrl+Shift+C for copy (alternative)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'c') {
        e.preventDefault();
        const selection = term.getSelection();
        if (selection) {
          navigator.clipboard.writeText(selection).catch(() => {
            document.execCommand('copy');
          });
        }
        return false;
      }
      
      // Ctrl+V for paste
      if ((e.ctrlKey || e.metaKey) && e.key === 'v' && !e.shiftKey) {
        e.preventDefault();
        navigator.clipboard.readText().then(text => {
          if (xtermRef.current && !isDisposed.current) {
            xtermRef.current.write(text);
            api.terminal.write(session.id, text);
          }
        }).catch(() => {
          document.execCommand('paste');
        });
        return false;
      }
      
      // Ctrl+Shift+V for paste (alternative)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'v') {
        e.preventDefault();
        navigator.clipboard.readText().then(text => {
          if (xtermRef.current && !isDisposed.current) {
            xtermRef.current.write(text);
            api.terminal.write(session.id, text);
          }
        }).catch(() => {
          document.execCommand('paste');
        });
        return false;
      }
      
      // Ctrl+L for clear (if no selection)
      if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
        if (!term.getSelection()) {
          e.preventDefault();
          term.clear();
          if (session.status !== 'exited') {
            api.terminal.write(session.id, '\x0c').catch((err: Error) => {
              console.error(`Failed to clear terminal ${session.id}:`, err);
            });
          }
          return false;
        }
      }
      
      return true;
    });

    // Clean up
    return () => {
      isInitialized.current = false;
      isDisposed.current = true;
      
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
      }
      window.removeEventListener('resize', handleResize);
      
      // Clean up listeners
      if (removeDataListener) removeDataListener();
      if (removeOutputListener) removeOutputListener();
      if (removeExitListener) removeExitListener();
      if (removeErrorListener) removeErrorListener();

      // Dispose terminal
      if (xtermRef.current) {
        try {
          xtermRef.current.dispose();
        } catch (e) {
          // Ignore dispose errors
        }
        xtermRef.current = null;
        fitAddonRef.current = null;
        searchAddonRef.current = null;
      }
    };
  }, [session.id, session.status, handleTerminalData, handleTerminalOutput, handleTerminalExit, handleTerminalError, settings, handleUrlClick, handleUrlHover]);

  // Handle terminal status changes
  useEffect(() => {
    if (session.status === 'exited' && xtermRef.current && !isDisposed.current) {
      xtermRef.current.write(`\r\n\x1b[33mTerminal process terminated\x1b[0m\r\n`);
    }
  }, [session.status]);

  // Fit terminal when container size changes
  useEffect(() => {
    if (!terminalRef.current || !xtermRef.current || isDisposed.current) return;
    
    const resizeObserver = new ResizeObserver(() => {
      if (fitAddonRef.current && xtermRef.current && !isDisposed.current) {
        try {
          fitAddonRef.current.fit();
          const { cols, rows } = xtermRef.current;
          const api = (window as any).electronAPI;
          if (api && api.terminal) {
            api.terminal.resize(session.id, cols, rows).catch((err: Error) => {
              console.error(`Failed to resize terminal ${session.id}:`, err);
            });
          }
        } catch (e) {
          // ignore
        }
      }
    });

    resizeObserver.observe(terminalRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [session.id]);

  // Handle context menu
  useEffect(() => {
    const handleClickOutside = () => {
      setContextMenu({ ...contextMenu, show: false });
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Keyboard shortcut for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        if (xtermRef.current && !isDisposed.current) {
          e.preventDefault();
          setShowSearch(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      show: true
    });
  };

  const handleCopy = useCallback(async () => {
    if (xtermRef.current && !isDisposed.current) {
      const selection = xtermRef.current.getSelection();
      if (selection) {
        try {
          await navigator.clipboard.writeText(selection);
        } catch (err) {
          document.execCommand('copy');
        }
      }
    }
    setContextMenu({ ...contextMenu, show: false });
  }, []);

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (xtermRef.current && !isDisposed.current) {
        xtermRef.current.write(text);
        const api = (window as any).electronAPI;
        if (api && api.terminal && session.status !== 'exited') {
          api.terminal.write(session.id, text).catch((err: Error) => {
            console.error(`Failed to paste to terminal ${session.id}:`, err);
          });
        }
      }
    } catch (err) {
      console.error('Failed to paste:', err);
      document.execCommand('paste');
    }
    setContextMenu({ ...contextMenu, show: false });
  }, [session.id, session.status]);

  const handleSelectAll = useCallback(() => {
    if (xtermRef.current && !isDisposed.current) {
      xtermRef.current.selectAll();
    }
    setContextMenu({ ...contextMenu, show: false });
  }, []);

  const handleClear = useCallback(() => {
    if (xtermRef.current && !isDisposed.current) {
      xtermRef.current.clear();
    }
    const api = (window as any).electronAPI;
    if (api && api.terminal) {
      api.terminal.clear(session.id).catch((err: Error) => {
        console.error(`Failed to clear terminal ${session.id}:`, err);
      });
    }
    setContextMenu({ ...contextMenu, show: false });
  }, [session.id]);

  const handleRestart = useCallback(() => {
    if (onRestart) onRestart();
    setContextMenu({ ...contextMenu, show: false });
  }, [onRestart]);

  const handleDuplicate = useCallback(() => {
    if (onDuplicate) onDuplicate();
    setContextMenu({ ...contextMenu, show: false });
  }, [onDuplicate]);

  const handleSplit = useCallback(() => {
    if (onSplit) onSplit();
    setContextMenu({ ...contextMenu, show: false });
  }, [onSplit]);

  const handleRename = useCallback(() => {
    if (onRename) onRename();
    setContextMenu({ ...contextMenu, show: false });
  }, [onRename]);

  const handleKill = useCallback(() => {
    if (onKill) onKill();
    setContextMenu({ ...contextMenu, show: false });
  }, [onKill]);

  const menuItemStyle = { color: "var(--vsc-foreground)" };
  const menuBorderStyle = { borderColor: "var(--vsc-side-bar-border)" };
  const isRunning = session.status === 'running';

  return (
    <div 
      className="h-full w-full relative"
      onContextMenu={handleContextMenu}
    >
      <div 
        ref={terminalRef}
        className="h-full w-full p-2"
        style={{
          backgroundColor: "var(--vsc-terminal-background, #1e1e1e)",
        }}
      />

      {showSearch && xtermRef.current && searchAddonRef.current && !isDisposed.current && (
        <TerminalSearch
          terminal={xtermRef.current}
          searchAddon={searchAddonRef.current}
          onClose={() => setShowSearch(false)}
        />
      )}

      {contextMenu.show && (
        <div 
          className="fixed rounded shadow-lg z-50 min-w-[220px] py-1 border"
          style={{ 
            top: contextMenu.y, 
            left: contextMenu.x,
            backgroundColor: "var(--vsc-menu-background)",
            borderColor: "var(--vsc-side-bar-border)",
            boxShadow: "0 4px 12px rgba(0,0,0,0.5)"
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={handleSplit}
            style={menuItemStyle}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 flex items-center justify-between"
          >
            <span>Split Right</span>
            <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+5</span>
          </button>

          <button
            onClick={handleDuplicate}
            style={menuItemStyle}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          >
            Duplicate Terminal
          </button>

          {isRunning && (
            <button
              onClick={handleRestart}
              style={menuItemStyle}
              className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
            >
              Restart Terminal
            </button>
          )}

          <div className="border-t my-1" style={menuBorderStyle} />

          <button
            onClick={handleRename}
            style={menuItemStyle}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          >
            Rename...
          </button>

          <div className="border-t my-1" style={menuBorderStyle} />

          {hasSelection && (
            <button
              onClick={handleCopy}
              style={menuItemStyle}
              className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 flex items-center justify-between"
            >
              <span>Copy</span>
              <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+C</span>
            </button>
          )}

          <button
            onClick={handlePaste}
            style={menuItemStyle}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 flex items-center justify-between"
          >
            <span>Paste</span>
            <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Ctrl+Shift+V</span>
          </button>

          <button
            onClick={handleSelectAll}
            style={menuItemStyle}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          >
            Select All
          </button>

          <button
            onClick={handleClear}
            style={menuItemStyle}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          >
            Clear
          </button>

          <div className="border-t my-1" style={menuBorderStyle} />

          <button
            onClick={handleKill}
            style={{ color: "var(--vsc-terminal-red)" }}
            className="w-full px-4 py-1.5 text-left text-[13px] hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 flex items-center justify-between"
          >
            <span>Kill Terminal</span>
            <span style={{ color: "var(--vsc-description-foreground)" }} className="text-[11px]">Del</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default TerminalView;