import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { FormEvent } from 'react';
import { RefreshCw, ExternalLink, X, ArrowLeft, ArrowRight, Home } from 'lucide-react';

interface WebViewProps {
  url: string;
  onClose: () => void;
  onOpenExternal: () => void;
}

// Extend HTMLElement to include Electron webview methods
interface ElectronWebView extends HTMLElement {
  getURL: () => string;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  loadURL: (url: string) => void;
  getTitle: () => string;
  src: string;
  addEventListener: (event: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener: (event: string, listener: EventListenerOrEventListenerObject) => void;
  executeJavaScript: (code: string) => Promise<any>;
  openDevTools: () => void;
}

const WebView: React.FC<WebViewProps> = ({ url, onClose, onOpenExternal }) => {
  const webviewRef = useRef<ElectronWebView | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(url);
  const [webviewError, setWebviewError] = useState<string | null>(null);
  const [isWebviewReady, setIsWebviewReady] = useState(false);
  const [isAddressBarFocused, setIsAddressBarFocused] = useState(false);
  const [addressBarValue, setAddressBarValue] = useState(url);
  const addressBarRef = useRef<HTMLInputElement>(null);

  // Safe method to call webview functions
  const callWebviewMethod = useCallback(<T,>(method: (webview: ElectronWebView) => T): T | undefined => {
    if (webviewRef.current && isWebviewReady) {
      try {
        return method(webviewRef.current);
      } catch (e) {
        console.warn('[WebView] Error calling webview method:', e);
        return undefined;
      }
    }
    return undefined;
  }, [isWebviewReady]);

  useEffect(() => {
    // Create webview element with proper typing
    const webview = document.createElement('webview') as ElectronWebView;
    webview.setAttribute('style', 'width: 100%; height: 100%;');
    webview.setAttribute('partition', 'persist:webview');
    webview.setAttribute('allowpopups', 'false');
    webview.setAttribute('webpreferences', 'contextIsolation=yes,webSecurity=yes,allowRunningInsecureContent=no');
    
    // Store reference
    webviewRef.current = webview;
    
    // Add to container
    if (containerRef.current) {
      containerRef.current.appendChild(webview);
    }

    // Start navigation only after the webview is attached to the document.
    // This avoids a blank guest page when the element is created dynamically.
    webview.src = url;
    webview.setAttribute('src', url);
    
    // Event listeners
    const handleDidStartLoading = () => {
      setIsLoading(true);
      setWebviewError(null);
    };
    
    const handleDidStopLoading = () => {
      setIsLoading(false);
    };
    
    const handleDidFinishLoad = () => {
      setIsLoading(false);
      setIsWebviewReady(true);
      if (webview) {
        try {
          const current = webview.getURL?.() || url;
          setCurrentUrl(current);
          setAddressBarValue(current);
          if (typeof webview.canGoBack === 'function') {
            setCanGoBack(webview.canGoBack());
          }
          if (typeof webview.canGoForward === 'function') {
            setCanGoForward(webview.canGoForward());
          }
        } catch (e) {
          // Ignore
        }
      }
    };
    
    const handleDidFailLoad = (e: any) => {
      setIsLoading(false);
      const errorMsg = `Failed to load ${e.validatedURL || url}: ${e.errorDescription || 'Unknown error'}`;
      setWebviewError(errorMsg);
      console.error('[WebView] Failed to load:', e);
    };
    
    const handleDidNavigate = () => {
      if (webview) {
        try {
          const current = webview.getURL?.() || url;
          setCurrentUrl(current);
          setAddressBarValue(current);
          if (typeof webview.canGoBack === 'function') {
            setCanGoBack(webview.canGoBack());
          }
          if (typeof webview.canGoForward === 'function') {
            setCanGoForward(webview.canGoForward());
          }
        } catch (e) {
          // Ignore
        }
      }
    };
    
    // DOM ready event - webview is now fully initialized
    const handleDOMReady = () => {
      setIsWebviewReady(true);
      if (webview) {
        try {
          if (typeof webview.canGoBack === 'function') {
            setCanGoBack(webview.canGoBack());
          }
          if (typeof webview.canGoForward === 'function') {
            setCanGoForward(webview.canGoForward());
          }
        } catch (e) {
          // Ignore
        }
      }
    };
    
    webview.addEventListener('did-start-loading', handleDidStartLoading);
    webview.addEventListener('did-stop-loading', handleDidStopLoading);
    webview.addEventListener('did-finish-load', handleDidFinishLoad);
    webview.addEventListener('did-fail-load', handleDidFailLoad);
    webview.addEventListener('did-navigate', handleDidNavigate);
    webview.addEventListener('did-navigate-in-page', handleDidNavigate);
    webview.addEventListener('dom-ready', handleDOMReady);
    
    // Handle new window requests (open in external browser)
    const handleNewWindow = (e: any) => {
      e.preventDefault();
      const newUrl = e.url;
      if (newUrl) {
        const api = (window as any).electronAPI;
        if (api && api.openExternal) {
          api.openExternal(newUrl);
        }
      }
    };
    webview.addEventListener('new-window', handleNewWindow);
    
    return () => {
      webview.removeEventListener('did-start-loading', handleDidStartLoading);
      webview.removeEventListener('did-stop-loading', handleDidStopLoading);
      webview.removeEventListener('did-finish-load', handleDidFinishLoad);
      webview.removeEventListener('did-fail-load', handleDidFailLoad);
      webview.removeEventListener('did-navigate', handleDidNavigate);
      webview.removeEventListener('did-navigate-in-page', handleDidNavigate);
      webview.removeEventListener('dom-ready', handleDOMReady);
      webview.removeEventListener('new-window', handleNewWindow);
      if (containerRef.current && containerRef.current.contains(webview)) {
        containerRef.current.removeChild(webview);
      }
    };
  }, [url]);

  const handleReload = useCallback(() => {
    setIsLoading(true);
    setWebviewError(null);
    callWebviewMethod((webview) => {
      if (webview.reload) {
        webview.reload();
      } else {
        const currentSrc = webview.src || url;
        if (webview.loadURL) {
          webview.loadURL(currentSrc);
        } else {
          webview.src = currentSrc;
        }
      }
    });
  }, [callWebviewMethod, url]);

  const handleGoBack = useCallback(() => {
    callWebviewMethod((webview) => {
      if (typeof webview.canGoBack === 'function' && webview.canGoBack()) {
        webview.goBack();
      }
    });
  }, [callWebviewMethod]);

  const handleGoForward = useCallback(() => {
    callWebviewMethod((webview) => {
      if (typeof webview.canGoForward === 'function' && webview.canGoForward()) {
        webview.goForward();
      }
    });
  }, [callWebviewMethod]);

  const handleHome = useCallback(() => {
    setIsLoading(true);
    setWebviewError(null);
    callWebviewMethod((webview) => {
      if (webview.loadURL) {
        webview.loadURL(url);
      } else {
        webview.src = url;
      }
    });
  }, [callWebviewMethod, url]);

  // Handle address bar navigation
  const handleAddressBarSubmit = useCallback((e: FormEvent) => {
    e.preventDefault();
    const value = addressBarValue.trim();
    if (!value) return;
    
    setIsLoading(true);
    setWebviewError(null);
    
    // Add protocol if missing
    let urlToLoad = value;
    if (!/^https?:\/\//i.test(urlToLoad) && !/^[a-zA-Z]+:\/\//.test(urlToLoad)) {
      urlToLoad = `http://${urlToLoad}`;
    }
    
    callWebviewMethod((webview) => {
      if (webview.loadURL) {
        webview.loadURL(urlToLoad);
      } else {
        webview.src = urlToLoad;
      }
    });
    
    setIsAddressBarFocused(false);
    if (addressBarRef.current) {
      addressBarRef.current.blur();
    }
  }, [addressBarValue, callWebviewMethod]);

  const handleAddressBarFocus = useCallback(() => {
    setIsAddressBarFocused(true);
    if (addressBarRef.current) {
      addressBarRef.current.select();
    }
  }, []);

  const handleAddressBarBlur = useCallback(() => {
    setIsAddressBarFocused(false);
    if (!addressBarValue.trim()) {
      setAddressBarValue(currentUrl);
    }
  }, [addressBarValue, currentUrl]);

  // Keyboard shortcut for reload (Ctrl+R)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
        e.preventDefault();
        handleReload();
      }
      if (e.key === 'Escape' && isAddressBarFocused) {
        setIsAddressBarFocused(false);
        setAddressBarValue(currentUrl);
        if (addressBarRef.current) {
          addressBarRef.current.blur();
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleReload, isAddressBarFocused, currentUrl]);

  return (
    <div className="h-full flex flex-col" style={{ background: 'var(--ide-background, #1e1e1e)' }}>
      {/* Toolbar with editable address bar - Refresh button next to URL */}
      <div
        className="flex items-center gap-1.5 px-2 py-1 text-[11px] flex-shrink-0"
        style={{
          borderBottom: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
          color: 'var(--vsc-foreground)',
          background: 'var(--ide-topbar, #252526)',
        }}
      >
        <span className="opacity-60" title="Webview">🌐</span>
        
        {/* Navigation buttons - Left side */}
        <button
          onClick={handleGoBack}
          disabled={!canGoBack || !isWebviewReady}
          className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Go Back (Alt+Left)"
        >
          <ArrowLeft size={14} />
        </button>
        
        <button
          onClick={handleGoForward}
          disabled={!canGoForward || !isWebviewReady}
          className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Go Forward (Alt+Right)"
        >
          <ArrowRight size={14} />
        </button>
        
        <button
          onClick={handleHome}
          className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          title="Home"
        >
          <Home size={13} />
        </button>
        
        {/* Editable Address Bar with Refresh button inside */}
        <form onSubmit={handleAddressBarSubmit} className="flex-1 mx-1.5">
          <div
            className={`flex items-center rounded px-2 py-0.5 transition-all duration-200 ${
              isAddressBarFocused 
                ? 'ring-1 ring-[var(--vsc-accent-color)]' 
                : ''
            }`}
            style={{
              backgroundColor: isAddressBarFocused 
                ? 'var(--vsc-input-background, #2d2d2d)' 
                : 'var(--vsc-input-background, #2d2d2d)',
              border: '1px solid var(--vsc-input-border, #3a3a3a)',
            }}
          >
            {!isAddressBarFocused && !isLoading && (
              <span className="text-[10px] opacity-40 mr-1 flex-shrink-0">🔗</span>
            )}
            {isLoading && (
              <span className="text-[10px] opacity-60 mr-1 animate-spin flex-shrink-0">⟳</span>
            )}
            <input
              ref={addressBarRef}
              type="text"
              value={addressBarValue}
              onChange={(e) => setAddressBarValue(e.target.value)}
              onFocus={handleAddressBarFocus}
              onBlur={handleAddressBarBlur}
              className="flex-1 bg-transparent text-[11px] outline-none min-w-0"
              style={{
                color: 'var(--vsc-input-foreground)',
                fontFamily: 'inherit',
              }}
              placeholder="Enter URL..."
              spellCheck={false}
            />
            
            {/* Refresh button inside the address bar - right side */}
            <button
              onClick={handleReload}
              className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100 flex-shrink-0"
              title="Reload (Ctrl+R)"
              type="button"
            >
              <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
            </button>
            
            {addressBarValue && !isAddressBarFocused && !isLoading && (
              <span className="text-[9px] opacity-30 ml-1 flex-shrink-0">🔒</span>
            )}
          </div>
        </form>
        
        {/* External and Close buttons - Right side */}
        <button
          onClick={onOpenExternal}
          className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          title="Open in Browser"
        >
          <ExternalLink size={13} />
        </button>
        
        <button
          onClick={onClose}
          className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
          title="Close (Ctrl+W)"
        >
          <X size={14} />
        </button>
      </div>
      
      {/* Webview Container */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-hidden"
        style={{ 
          background: '#ffffff',
          position: 'relative'
        }}
      >
        {webviewError && (
          <div 
            className="absolute inset-0 flex items-center justify-center text-center p-4"
            style={{
              background: 'var(--ide-background, #1e1e1e)',
              color: 'var(--vsc-foreground)',
            }}
          >
            <div>
              <div className="text-3xl mb-2">🌐</div>
              <p className="text-sm font-medium">Failed to load page</p>
              <p className="text-xs opacity-60 mt-1">{webviewError}</p>
              <button
                onClick={handleReload}
                className="mt-3 px-3 py-1 rounded text-xs hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
              >
                Try Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WebView;