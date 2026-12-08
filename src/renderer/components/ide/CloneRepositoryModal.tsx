import React, { useState, useEffect, useRef, useCallback } from "react";
import type { FormEvent } from "react";
import { X, GitBranch, Folder, Loader2, CheckCircle, AlertCircle, Terminal } from "lucide-react";

interface CloneRepositoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClone: (repoUrl: string, targetPath: string) => void;
  isCloning?: boolean;
  cloneError?: string | null;
  cloneProgress?: string;
  initialRepoUrl?: string;
}

const CloneRepositoryModal: React.FC<CloneRepositoryModalProps> = ({
  isOpen,
  onClose,
  onClone,
  isCloning = false,
  cloneError = null,
  cloneProgress = "",
  initialRepoUrl = "",
}) => {
  const [repoUrl, setRepoUrl] = useState("");
  const [targetPath, setTargetPath] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  // Validate URL on change
  const validateUrl = useCallback((url: string) => {
    if (!url.trim()) {
      setUrlError(null);
      return;
    }
    
    // Simple URL validation for Git URLs
    const trimmed = url.trim();
    const isValid = /^https:\/\/[a-zA-Z0-9][a-zA-Z0-9-._]*\.[a-zA-Z]{2,}(?::\d+)?\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(?:\.git)?$/.test(trimmed) ||
                    /^git@[a-zA-Z0-9][a-zA-Z0-9-._]*:[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(?:\.git)?$/.test(trimmed);
    
    if (!isValid && url.trim()) {
      setUrlError("Please enter a valid Git repository URL (HTTPS or SSH)");
    } else {
      setUrlError(null);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setRepoUrl(initialRepoUrl);
      setTargetPath("");
      validateUrl(initialRepoUrl);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, initialRepoUrl, validateUrl]);

  // Auto-scroll progress to bottom
  useEffect(() => {
    if (progressRef.current && cloneProgress) {
      progressRef.current.scrollTop = progressRef.current.scrollHeight;
    }
  }, [cloneProgress]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (repoUrl.trim() && targetPath.trim() && !urlError) {
      onClone(repoUrl.trim(), targetPath.trim());
    }
  };

  const handleBrowseFolder = async () => {
    const api = window.electronAPI;
    if (!api) return;
    const folderPath = await api.openFolderDialog();
    if (folderPath) {
      setTargetPath(folderPath);
    }
  };

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setRepoUrl(value);
    validateUrl(value);
  };

  if (!isOpen) return null;

  // Check if it's a valid URL pattern for enabling the clone button
  const isValidUrl = repoUrl.trim() && !urlError;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="relative w-[540px] max-w-[92vw] rounded-lg shadow-2xl"
        style={{
          backgroundColor: "var(--vsc-quick-input-background, #252526)",
          border: "1px solid var(--vsc-quick-input-border, #454545)",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <GitBranch size={18} className="text-accent" />
            <span className="text-sm font-medium text-primary">Clone Repository</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors"
            disabled={isCloning}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Repository URL */}
          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">
              Repository URL
            </label>
            <input
              ref={inputRef}
              type="text"
              value={repoUrl}
              onChange={handleUrlChange}
              placeholder="https://github.com/user/repo.git"
              className={`w-full px-3 py-2 text-sm rounded border transition-colors bg-input-bg text-primary placeholder-secondary focus:outline-none focus:border-accent ${
                urlError ? 'border-red-500/50' : 'border-border'
              }`}
              style={{
                backgroundColor: "var(--vsc-input-background, #3c3c3c)",
                color: "var(--vsc-input-foreground, #d4d4d4)",
                borderColor: urlError ? "#ef4444" : "var(--vsc-input-border, #454545)",
              }}
              disabled={isCloning}
              autoFocus
            />
            {urlError && (
              <div className="mt-1 text-xs text-red-400 flex items-center gap-1">
                <AlertCircle size={12} />
                {urlError}
              </div>
            )}
            <div className="mt-1 text-xs text-secondary/50">
              Supports HTTPS and SSH URLs (e.g., https://github.com/user/repo.git)
            </div>
          </div>

          {/* Target Directory */}
          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">
              Target Directory
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                placeholder="~/projects/my-repo"
                className="flex-1 px-3 py-2 text-sm rounded border border-border bg-input-bg text-primary placeholder-secondary focus:outline-none focus:border-accent transition-colors"
                style={{
                  backgroundColor: "var(--vsc-input-background, #3c3c3c)",
                  color: "var(--vsc-input-foreground, #d4d4d4)",
                  borderColor: "var(--vsc-input-border, #454545)",
                }}
                disabled={isCloning}
              />
              <button
                type="button"
                onClick={handleBrowseFolder}
                className="px-3 py-2 rounded border border-border bg-btn hover:bg-btn-hover text-secondary hover:text-primary transition-colors flex items-center gap-1.5"
                disabled={isCloning}
              >
                <Folder size={16} />
                <span className="text-sm">Browse</span>
              </button>
            </div>
          </div>

          {/* Clone Progress / Output */}
          {isCloning && (
            <div className="space-y-2">
              <div className="flex items-center gap-3 py-1 text-sm text-secondary">
                <Loader2 size={16} className="animate-spin text-accent" />
                <span>Cloning repository...</span>
              </div>
              {cloneProgress && (
                <div
                  ref={progressRef}
                  className="max-h-32 overflow-y-auto p-2 rounded bg-black/30 border border-border/50 text-xs font-mono text-secondary/80"
                  style={{
                    backgroundColor: "var(--vsc-input-background, #1e1e1e)",
                  }}
                >
                  <pre className="whitespace-pre-wrap break-all">{cloneProgress}</pre>
                </div>
              )}
            </div>
          )}

          {cloneError && !isCloning && (
            <div className="flex items-start gap-2 p-2 rounded bg-red-500/10 border border-red-500/20">
              <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              <span className="text-sm text-red-300">{cloneError}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded border border-border text-sm text-secondary hover:bg-btn-hover hover:text-primary transition-colors"
              disabled={isCloning}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-accent text-white text-sm hover:bg-accent/80 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isCloning || !isValidUrl || !targetPath.trim()}
              style={{
                backgroundColor: "var(--vsc-button-background, #0e639c)",
                color: "var(--vsc-button-foreground, #ffffff)",
              }}
            >
              {isCloning ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Cloning...
                </>
              ) : (
                <>
                  <CheckCircle size={14} />
                  Clone
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CloneRepositoryModal;