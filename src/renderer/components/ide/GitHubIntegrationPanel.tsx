import React, { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ExternalLink, Github, Globe, Lock, Plus, RefreshCw, Unplug } from "lucide-react";
import api from "../../services/api";
import { useAuth } from "../AuthContext";
import { useGitStore } from "../../store/gitStore";

interface GitHubConnection {
  connected: boolean;
  username?: string;
  avatarUrl?: string | null;
  connectedAt?: string;
  scopes?: string[];
}

interface GitHubRepository {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  description: string | null;
  defaultBranch: string | null;
  updatedAt: string | null;
  url: string;
  cloneUrl: string;
}

interface GitHubIntegrationPanelProps {
  workspacePath: string | null;
  onCloneRepository?: (repoUrl?: string) => void;
  compact?: boolean;
}

const messageForError = (error: any): string => {
  const code = error?.response?.data?.code;
  if (code === "GITHUB_NOT_CONFIGURED") {
    return "GitHub OAuth is not configured. Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_REDIRECT_URI, and GITHUB_TOKEN_ENCRYPTION_KEY in backend/.env, then restart the backend. For local development, use http://127.0.0.1:5000/api/github/oauth/callback as GITHUB_REDIRECT_URI.";
  }
  if (code === "GITHUB_NOT_CONNECTED") return "Connect GitHub to view repositories.";
  if (code === "GITHUB_REAUTH_REQUIRED") return "GitHub authorization expired or was revoked. Reconnect GitHub.";
  if (code === "GITHUB_RATE_LIMITED") return error.response.data.message;
  if (code === "GITHUB_INSUFFICIENT_PERMISSION") return error.response.data.message;
  if (code === "GITHUB_NETWORK_ERROR") return error.response.data.message;
  return error?.response?.data?.message || error?.message || "GitHub request failed. Try again.";
};

const oauthErrorMessage = (reason: string | null) => {
  if (!reason || reason === "cancelled") return "GitHub authorization was cancelled.";
  if (reason === "invalid_state") return "GitHub sign-in expired. Start the connection again.";
  if (reason === "github_not_configured") return "GitHub OAuth is not configured on the backend.";
  return "GitHub could not connect to C2X. Try again.";
};

const openGitHubUrl = async (value: string) => {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "github.com") throw new Error("Only GitHub HTTPS URLs can be opened.");
  if (window.electronAPI?.openExternal) await window.electronAPI.openExternal(url.toString());
  else window.open(url.toString(), "_blank", "noopener,noreferrer");
};

const getRemoteRepositoryName = (value?: string) => {
  if (!value) return null;
  const withoutSuffix = value.replace(/\.git$/i, "");
  const path = withoutSuffix.includes(":") && !withoutSuffix.includes("://")
    ? withoutSuffix.slice(withoutSuffix.indexOf(":") + 1)
    : (() => {
        try {
          return new URL(withoutSuffix).pathname;
        } catch {
          return "";
        }
      })();
  return path.split("/").filter(Boolean).pop() || null;
};

const GitHubIntegrationPanel: React.FC<GitHubIntegrationPanelProps> = ({ workspacePath, onCloneRepository, compact = false }) => {
  const { isAuthenticated, isGuest } = useAuth();
  const gitStatus = useGitStore((state) => state.status);
  const repositoryRemote = gitStatus?.remotes?.find((remote) => remote.name === "origin") || gitStatus?.remotes?.[0];
  const connectedRepositoryName = getRemoteRepositoryName(repositoryRemote?.fetchUrl);
  const [connection, setConnection] = useState<GitHubConnection | null>(null);
  const [repositories, setRepositories] = useState<GitHubRepository[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [repositoryName, setRepositoryName] = useState("");
  const [repositoryDescription, setRepositoryDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(true);
  const [creatingRepository, setCreatingRepository] = useState(false);

  const loadRepositories = useCallback(async () => {
    try {
      const response = await api.get("/github/repositories");
      setRepositories(response.data.repositories || []);
      setNeedsReconnect(false);
    } catch (requestError: any) {
      const code = requestError?.response?.data?.code;
      if (code === "GITHUB_REAUTH_REQUIRED" || code === "GITHUB_INSUFFICIENT_PERMISSION") setNeedsReconnect(true);
      throw requestError;
    }
  }, []);

  const loadConnection = useCallback(async (showLoading = true) => {
    if (!isAuthenticated || isGuest) {
      setConnection(null);
      setRepositories([]);
      setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    try {
      const response = await api.get("/github/connection");
      const current = response.data.connection as GitHubConnection;
      setConnection(current);
      setError("");
      if (current.connected && !compact) {
        try {
          await loadRepositories();
        } catch (repositoryError) {
          setError(messageForError(repositoryError));
        }
      } else {
        setRepositories([]);
      }
    } catch (requestError) {
      setError(messageForError(requestError));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated, isGuest, compact, loadRepositories]);

  useEffect(() => {
    void loadConnection();
    const handleFocus = () => void loadConnection(false);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void loadConnection(false);
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loadConnection]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onGitHubOAuthResult?.((result) => {
      setConnecting(false);
      if (result.status === "connected") {
        setNotice("GitHub connected.");
        setError("");
        void loadConnection();
      } else {
        setError(oauthErrorMessage(result.reason));
      }
    });
    return () => unsubscribe?.();
  }, [loadConnection]);

  useEffect(() => {
    const githubStatus = new URLSearchParams(window.location.search).get("github");
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (githubStatus === "connected") {
      setNotice("GitHub connected.");
      void loadConnection();
    } else if (githubStatus === "error") {
      setError(oauthErrorMessage(reason));
    }
  }, [loadConnection]);

  const handleConnect = async () => {
    setError("");
    setNotice("");
    setConnecting(true);
    setNeedsReconnect(false);
    try {
      const response = await api.post("/github/oauth/start", {
        returnOrigin: window.location.origin,
        isDesktop: Boolean(window.electronAPI),
      });
      const authorizationUrl = new URL(response.data.authorizationUrl);
      if (authorizationUrl.protocol !== "https:" || authorizationUrl.hostname !== "github.com") {
        throw new Error("The server returned an invalid GitHub authorization URL.");
      }
      if (window.electronAPI?.openExternal) {
        await window.electronAPI.openExternal(authorizationUrl.toString());
        setNotice("Finish authorizing C2X in your browser, then return here.");
      } else {
        window.location.assign(authorizationUrl.toString());
      }
    } catch (requestError) {
      setConnecting(false);
      setError(messageForError(requestError));
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");
    try {
      await loadConnection(false);
      setNotice("Repositories refreshed.");
    } catch (requestError) {
      setError(messageForError(requestError));
    } finally {
      setRefreshing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Disconnect GitHub from this C2X account?")) return;
    setDisconnecting(true);
    setError("");
    try {
      const response = await api.delete("/github/connection");
      setConnection({ connected: false });
      setRepositories([]);
      setNeedsReconnect(false);
      setNotice(response.data.revoked ? "GitHub disconnected and authorization revoked." : "GitHub disconnected from C2X.");
    } catch (requestError) {
      setError(messageForError(requestError));
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCreateRepository = async (event: FormEvent) => {
    event.preventDefault();
    if (!repositoryName.trim()) return;
    setCreatingRepository(true);
    setError("");
    try {
      const response = await api.post("/github/repositories", {
        name: repositoryName.trim(),
        description: repositoryDescription,
        isPrivate,
      });
      const created = response.data.repository as GitHubRepository;
      setRepositoryName("");
      setRepositoryDescription("");
      setShowCreateForm(false);
      setNotice(`Created ${created.fullName}.`);
      await loadRepositories();

      const git = window.electronAPI?.git;
      if (workspacePath && git) {
        const localStatus = await git.status(workspacePath);
        if (localStatus.success && localStatus.isRepository && !localStatus.remotes?.some((remote) => remote.name === "origin")) {
          if (window.confirm(`Add ${created.fullName} as origin and push the current branch? This uses Git's configured credential manager.`)) {
            const remoteResult = await git.addRemote(workspacePath, "origin", created.cloneUrl);
            if (!remoteResult.success) throw new Error(remoteResult.error || "Could not add the origin remote.");
            const pushResult = await git.push(workspacePath, "origin");
            if (!pushResult.success) throw new Error(pushResult.error || "Repository created, but Git push failed.");
            setNotice(`Published local branch to ${created.fullName}.`);
          }
        }
      }
    } catch (requestError) {
      setError(messageForError(requestError));
    } finally {
      setCreatingRepository(false);
    }
  };

  if (compact) {
    return (
      <div className="flex min-w-0 items-center gap-2 border-b border-[var(--vsc-sideBar-border)] px-2 py-2">
        <Github size={14} className="shrink-0 text-[var(--vsc-descriptionForeground)]" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-medium text-[var(--vsc-foreground)]">
            {loading ? "Checking GitHub connection..." : connection?.connected ? `Connected as @${connection.username}` : "GitHub not connected"}
          </div>
          <div className="truncate text-[9px] text-[var(--vsc-descriptionForeground)]" title={repositoryRemote?.fetchUrl}>
            {connection?.connected
              ? connectedRepositoryName ? `Repository · ${connectedRepositoryName}` : "No repository remote configured"
              : isGuest || !isAuthenticated ? "Sign in to C2X to connect GitHub" : error || "Connect an account to work with GitHub repositories"}
          </div>
        </div>
        {connection?.connected ? (
          <>
            <span className="shrink-0 text-[9px] text-[var(--vsc-descriptionForeground)]">Connected</span>
            <button type="button" disabled={disconnecting} onClick={() => void handleDisconnect()} title="Disconnect GitHub" aria-label="Disconnect GitHub" className="p-1 text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)] disabled:opacity-50">
              <Unplug size={13} />
            </button>
          </>
        ) : !loading && isAuthenticated && !isGuest ? (
          <button disabled={connecting} onClick={() => void handleConnect()} className="shrink-0 bg-[var(--vsc-button-background,#007acc)] px-2 py-1 text-[9px] font-medium text-[var(--vsc-button-foreground,#ffffff)] hover:bg-[var(--vsc-button-hoverBackground,#0062a3)] disabled:opacity-50">
            {connecting ? "Waiting..." : "Sign in"}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <section className="space-y-3 border-t border-[var(--vsc-sideBar-border)] pt-3">
      <div className="flex items-center gap-2 px-1">
        <Github size={15} />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--vsc-descriptionForeground)]">Integrations · GitHub</h3>
      </div>

      {loading ? (
        <p className="px-1 text-xs text-[var(--vsc-descriptionForeground)]">Checking GitHub connection...</p>
      ) : isGuest || !isAuthenticated ? (
        <div className="space-y-2 px-1 text-xs text-[var(--vsc-descriptionForeground)]">
          <p>Sign in to your C2X account to connect GitHub.</p>
        </div>
      ) : connection?.connected ? (
        <>
          <div className="flex items-center gap-3 rounded border border-[var(--vsc-sideBar-border)] p-3">
            {connection.avatarUrl ? <img src={connection.avatarUrl} alt="" className="h-9 w-9 rounded-full" /> : <Github size={24} />}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium">Connected</p>
              <p className="truncate text-xs text-[var(--vsc-descriptionForeground)]">@{connection.username}</p>
            </div>
            <button title="Open GitHub profile" className="p-1 hover:bg-[var(--vsc-toolbar-hoverBackground)]" onClick={() => void openGitHubUrl(`https://github.com/${connection.username}`)}><ExternalLink size={14} /></button>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-medium">Repositories ({repositories.length})</span>
            <button disabled={refreshing} title="Refresh repositories" onClick={() => void handleRefresh()} className="p-1 hover:bg-[var(--vsc-toolbar-hoverBackground)] disabled:opacity-50"><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /></button>
          </div>
          <div className="space-y-1">
            {repositories.map((repository) => (
              <article key={repository.id} className="border border-[var(--vsc-sideBar-border)] px-3 py-2">
                <div className="flex items-center gap-1.5">
                  {repository.private ? <Lock size={12} /> : <Globe size={12} />}
                  <span className="min-w-0 flex-1 truncate text-xs font-medium" title={repository.fullName}>{repository.fullName}</span>
                  <button title="Open repository on GitHub" className="p-1 hover:bg-[var(--vsc-toolbar-hoverBackground)]" onClick={() => void openGitHubUrl(repository.url)}><ExternalLink size={12} /></button>
                  <button title="Clone repository" className="p-1 hover:bg-[var(--vsc-toolbar-hoverBackground)]" onClick={() => onCloneRepository?.(repository.cloneUrl)}><Plus size={12} /></button>
                </div>
                {repository.description && <p className="mt-1 line-clamp-2 text-[11px] text-[var(--vsc-descriptionForeground)]">{repository.description}</p>}
                <p className="mt-1 text-[10px] text-[var(--vsc-descriptionForeground)]">{repository.private ? "Private" : "Public"} · {repository.defaultBranch || "No default branch"} · Updated {repository.updatedAt ? new Date(repository.updatedAt).toLocaleDateString() : "unknown"}</p>
              </article>
            ))}
          </div>
          <div className="flex gap-2 px-1">
            <button onClick={() => setShowCreateForm((open) => !open)} className="border border-[var(--vsc-sideBar-border)] px-2 py-1 text-xs hover:bg-[var(--vsc-toolbar-hoverBackground)]">Create Repository</button>
            {needsReconnect && <button disabled={connecting} onClick={() => void handleConnect()} className="border border-[var(--vsc-sideBar-border)] px-2 py-1 text-xs hover:bg-[var(--vsc-toolbar-hoverBackground)] disabled:opacity-50">Reconnect GitHub</button>}
            <button disabled={disconnecting} onClick={() => void handleDisconnect()} className="flex items-center gap-1 px-2 py-1 text-xs text-[var(--vsc-descriptionForeground)] hover:text-red-300 disabled:opacity-50"><Unplug size={13} />Disconnect</button>
          </div>
          {showCreateForm && (
            <form onSubmit={handleCreateRepository} className="space-y-2 border border-[var(--vsc-sideBar-border)] p-3">
              <input required maxLength={100} value={repositoryName} onChange={(event) => setRepositoryName(event.target.value)} placeholder="Repository name" className="w-full bg-[var(--vsc-input-background)] px-2 py-1.5 text-xs outline-none" />
              <input maxLength={350} value={repositoryDescription} onChange={(event) => setRepositoryDescription(event.target.value)} placeholder="Description (optional)" className="w-full bg-[var(--vsc-input-background)] px-2 py-1.5 text-xs outline-none" />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={isPrivate} onChange={(event) => setIsPrivate(event.target.checked)} />Private repository</label>
              <button disabled={creatingRepository} className="border border-[var(--vsc-sideBar-border)] px-2 py-1 text-xs disabled:opacity-50">{creatingRepository ? "Creating..." : "Create"}</button>
            </form>
          )}
        </>
      ) : (
        <div className="space-y-2 px-1">
          <p className="text-xs text-[var(--vsc-descriptionForeground)]">Connect your GitHub account to browse and create repositories.</p>
          <button disabled={connecting} onClick={() => void handleConnect()} className="flex items-center gap-2 border border-[var(--vsc-sideBar-border)] px-3 py-1.5 text-xs hover:bg-[var(--vsc-toolbar-hoverBackground)] disabled:cursor-not-allowed disabled:opacity-50">
            <Github size={14} />{connecting ? "Waiting for GitHub..." : "Connect GitHub"}
          </button>
        </div>
      )}

      {error && <p role="alert" className="px-1 text-xs text-red-300">{error}</p>}
      {notice && <p role="status" className="px-1 text-xs text-green-300">{notice}</p>}
    </section>
  );
};

export default GitHubIntegrationPanel;