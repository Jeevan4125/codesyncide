import React, { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  Download,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  ListTree,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { GitOperationResult, GitStatusFile } from "../../electron.d";
import { useGitStore } from "../../store/gitStore";
import { useWorkspaceStore } from "../../store/workspaceStore";
import GitHubIntegrationPanel from "./GitHubIntegrationPanel";
import { getFileIcon } from "../../utils/fileIcons";
import LoadingIndicator from "../LoadingIndicator";

interface SourceControlPanelProps {
  workspacePath: string | null;
  onOpenDiff?: (filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => void;
  onOpenFile?: (filePath: string) => void;
  onCloneRepository?: (repoUrl?: string) => void;
}

type SourceControlView = "changes" | "history" | "graph" | "output";
type FileMenuState = { file: GitStatusFile; staged: boolean; x: number; y: number } | null;

const quote = (value: string) => `"${value.replace(/"/g, '\\"')}"`;
const sanitizeUrl = (value: string) => value.replace(/(https?:\/\/)[^/@]+:[^/@]+@/i, "$1***@");
const iconButtonClass =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center text-[var(--vsc-descriptionForeground)] transition-colors hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--vsc-focusBorder)] disabled:cursor-not-allowed disabled:opacity-40";
const quietButtonClass =
  "inline-flex items-center justify-center gap-1 border border-[var(--vsc-sideBar-border)] px-2 py-1 text-[10px] text-[var(--vsc-foreground)] transition-colors hover:bg-[var(--vsc-toolbar-hoverBackground)] disabled:cursor-not-allowed disabled:opacity-40";

const getStatusCode = (file: GitStatusFile, staged: boolean) => {
  const code = staged ? file.stagedStatus : file.unstagedStatus;
  if (!staged && file.untracked) return "U";
  if (code === "R") return "R";
  if (code === "C") return "C";
  if (code === "A") return "A";
  if (code === "D") return "D";
  return code === " " ? file.stagedStatus : code;
};

const SourceControlPanel: React.FC<SourceControlPanelProps> = ({ workspacePath: workspacePathProp, onOpenDiff, onOpenFile, onCloneRepository }) => {
  const storeWorkspacePath = useWorkspaceStore((state) => state.workspacePath);
  const workspacePath = workspacePathProp || storeWorkspacePath;
  const status = useGitStore((state) => state.status);
  const isRefreshing = useGitStore((state) => state.isRefreshing);
  const storeError = useGitStore((state) => state.error);
  const output = useGitStore((state) => state.output);
  const refresh = useGitStore((state) => state.refresh);
  const addOutput = useGitStore((state) => state.addOutput);

  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<SourceControlView>("changes");
  const [commitMessage, setCommitMessage] = useState("");
  const [branches, setBranches] = useState<Array<{ name: string; current: boolean; upstream: string | null; hash: string }>>([]);
  const [commits, setCommits] = useState<Array<{ hash: string; shortHash: string; author: string; date: string; message: string }>>([]);
  const [expandedCommitHash, setExpandedCommitHash] = useState<string | null>(null);
  const [commitFiles, setCommitFiles] = useState<Array<{ status: string; path: string; originalPath?: string }>>([]);
  const [historyFilePath, setHistoryFilePath] = useState<string | null>(null);
  const [graph, setGraph] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [branchNameToRename, setBranchNameToRename] = useState("");
  const [newRemoteName, setNewRemoteName] = useState("");
  const [newRemoteUrl, setNewRemoteUrl] = useState("");
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [branchFormMode, setBranchFormMode] = useState<"create" | "rename">("create");
  const [showRemoteForm, setShowRemoteForm] = useState(false);
  const [editingRemote, setEditingRemote] = useState<string | null>(null);
  const [remoteMenu, setRemoteMenu] = useState<string | null>(null);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const headerMenuRef = React.useRef<HTMLDivElement>(null);
  const [isChangesExpanded, setIsChangesExpanded] = useState(true);
  const [isStagedExpanded, setIsStagedExpanded] = useState(true);
  const [isRemotesExpanded, setIsRemotesExpanded] = useState(true);
  const [isGraphLoading, setIsGraphLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [copiedCommitHash, setCopiedCommitHash] = useState<string | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [fileMenu, setFileMenu] = useState<FileMenuState>(null);

  const unstagedFiles = useMemo(() => status?.files?.filter((file) => file.changed) || [], [status]);
  const stagedFiles = useMemo(() => status?.files?.filter((file) => file.staged) || [], [status]);
  const git = window.electronAPI?.git;

  const refreshBranches = async () => {
    if (!workspacePath || !git) return;
    try {
      const result = await git.branches(workspacePath);
      if (result.success && result.branches) setBranches(result.branches);
      else setError(result.error || "Unable to load branches.");
    } catch (branchError) {
      setError(branchError instanceof Error ? branchError.message : "Unable to load branches.");
    }
  };

  useEffect(() => {
    if (workspacePath) {
      void refresh(workspacePath);
    }
  }, [workspacePath, refresh]);

  // Auto-refresh Git status on window focus
  useEffect(() => {
    const handleFocus = () => {
      if (workspacePath) {
        void refresh(workspacePath);
      }
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [workspacePath, refresh]);

  useEffect(() => {
    if (status?.isRepository) void refreshBranches();
    else setBranches([]);
  }, [workspacePath, status?.isRepository, status?.branch]);

  useEffect(() => {
    if (!fileMenu) return;
    const closeMenu = () => setFileMenu(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [fileMenu]);

  useEffect(() => {
    if (!remoteMenu) return;
    const closeMenu = () => setRemoteMenu(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [remoteMenu]);

  useEffect(() => {
    if (!isHeaderMenuOpen) return;
    const closeMenu = (event: PointerEvent) => {
      if (!headerMenuRef.current?.contains(event.target as Node)) setIsHeaderMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsHeaderMenuOpen(false);
    };
    window.addEventListener("pointerdown", closeMenu);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeMenu);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isHeaderMenuOpen]);

  const runOperation = async (
    command: string,
    operation: () => Promise<GitOperationResult>,
    refreshAfter = true,
  ): Promise<GitOperationResult> => {
    setBusy(true);
    setBusyLabel(`Running ${command}...`);
    setError(null);
    setNotice(null);
    try {
      const result = await operation();
      const detail = result.output || result.error || (result.confirmationRequired ? "Confirmation required." : "Completed with no output.");
      addOutput(command, sanitizeUrl(detail), result.success);
      if (!result.success && !result.confirmationRequired) setError(result.error || "Git operation failed.");
      if (result.success) setNotice(sanitizeUrl(result.output?.trim() || "Git operation completed."));
      if (result.success && workspacePath && refreshAfter) await refresh(workspacePath);
      return result;
    } catch (operationError) {
      const message = operationError instanceof Error ? operationError.message : "Git operation failed.";
      setError(message);
      addOutput(command, sanitizeUrl(message), false);
      return { success: false, error: message };
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  const handleInitialize = async () => {
    if (!workspacePath || !git) return;
    setBusy(true);
    setBusyLabel("Initializing Git repository...");
    setError(null);
    try {
      const result = await git.initialize(workspacePath);
      addOutput("git init", result.success ? `Initialized repository at ${result.repositoryRoot || workspacePath}` : result.error || "Git init failed.", result.success);
      if (!result.success) setError(result.error || "Git init failed.");
      else {
        setNotice("Git repository initialized.");
        await refresh(workspacePath);
      }
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : "Git init failed.");
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  const refreshRepository = async () => {
    if (!workspacePath) return;
    setError(null);
    setNotice(null);
    try {
      const result = await refresh(workspacePath);
      const statusOutput = result?.isRepository
        ? (result.porcelain || "").replace(/\0/g, "\n").trim() || "Working tree clean."
        : result ? "No Git repository found." : useGitStore.getState().error || "Git status failed.";
      addOutput("git status --porcelain=v1", statusOutput, !!result);
      if (result?.isRepository) await refreshBranches();
      else setBranches([]);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Could not refresh Git status.");
    }
  };

  const openDiff = async (file: GitStatusFile, staged: boolean) => {
    if (!workspacePath || !git) return;
    try {
      const result = await git.diff(workspacePath, file.path, staged);
      if (!result.success) {
        setError(result.error || "Unable to read Git diff.");
        addOutput(`git diff${staged ? " --cached" : ""} -- ${quote(file.path)}`, result.error || "Diff failed.", false);
        return;
      }
      addOutput(`git diff${staged ? " --cached" : ""} -- ${quote(file.path)}`, result.diff || "No textual diff.", true);
      onOpenDiff?.(file.path, file.path.split(/[\\/]/).pop() || file.path, result.oldContent || "", result.newContent || "", staged ? "Staged Changes" : "Changes");
    } catch (diffError) {
      setError(diffError instanceof Error ? diffError.message : "Unable to read Git diff.");
    }
  };

  const handleSwitchBranch = async (branchName: string) => {
    if (!workspacePath || !git || !branchName) return;
    const command = `git switch ${quote(branchName)}`;
    let result = await runOperation(command, () => git.switchBranch(workspacePath, branchName));
    if (result.confirmationRequired && window.confirm("There are uncommitted changes. Switching branches may affect them. Continue?")) {
      result = await runOperation(command, () => git.switchBranch(workspacePath, branchName, true));
    }
    if (result.success) await refreshBranches();
  };

  const handleCreateBranch = async (event: FormEvent) => {
    event.preventDefault();
    if (!workspacePath || !git || !newBranchName.trim()) return;
    const command = branchFormMode === "create"
      ? `git switch -c ${quote(newBranchName.trim())}`
      : `git branch -m ${quote(branchNameToRename)} ${quote(newBranchName.trim())}`;
    const result = await runOperation(command, () => branchFormMode === "create"
      ? git.createBranch(workspacePath, newBranchName.trim())
      : git.renameBranch(workspacePath, branchNameToRename, newBranchName.trim()));
    if (result.success) {
      setNewBranchName("");
      setShowBranchForm(false);
      await refreshBranches();
    }
  };

  const handleStageAll = () => workspacePath && git
    ? runOperation("git add -A", () => git.stageAll(workspacePath))
    : undefined;

  const handleUnstageAll = () => workspacePath && git
    ? runOperation("git restore --staged .", () => git.unstageAll(workspacePath))
    : undefined;

  const handleCommit = async (all = false) => {
    if (!workspacePath || !git || !commitMessage.trim()) {
      setError("Enter a commit message.");
      return;
    }
    if (all && !window.confirm("Stage and commit all changes in this repository?")) return;
    if (!all && !stagedFiles.length) {
      setError("Stage at least one change before committing.");
      return;
    }
    const command = all ? `git add -A && git commit -m ${quote(commitMessage.trim())}` : `git commit -m ${quote(commitMessage.trim())}`;
    const result = await runOperation(command, () => all
      ? git.commitAll(workspacePath, commitMessage.trim())
      : git.commit(workspacePath, commitMessage.trim()));
    if (result.success) {
      setCommitMessage("");
      await refreshBranches();
    }
  };

  const handlePull = async () => {
    if (!workspacePath || !git) return;
    let result = await runOperation("git pull", () => git.pull(workspacePath));
    if (result.confirmationRequired && window.confirm("There are uncommitted changes. Pull may conflict with them. Continue?")) {
      result = await runOperation("git pull", () => git.pull(workspacePath, { confirmDirty: true }));
    }
  };

  const handlePush = async () => {
    if (!workspacePath || !git) return;
    if (status?.changesCount && status.changesCount > 0) {
      const msg = window.prompt(`You have ${status.changesCount} uncommitted change(s). Enter a commit message to commit & push:`, commitMessage.trim() || "Update files");
      if (msg === null) return;
      const finalMsg = msg.trim() || "Update files";
      const commitRes = await runOperation(`git add -A && git commit -m ${quote(finalMsg)}`, () => git.commitAll(workspacePath, finalMsg));
      if (!commitRes.success) return;
    }
    await runOperation("git push", () => git.push(workspacePath));
  };

  const handleSync = async () => {
    if (!workspacePath || !git) return;
    if (status?.changesCount && status.changesCount > 0) {
      const msg = window.prompt(`You have ${status.changesCount} uncommitted change(s). Enter a commit message to commit & sync:`, commitMessage.trim() || "Sync update");
      if (msg === null) return;
      const finalMsg = msg.trim() || "Sync update";
      const commitRes = await runOperation(`git add -A && git commit -m ${quote(finalMsg)}`, () => git.commitAll(workspacePath, finalMsg));
      if (!commitRes.success) return;
    }
    await runOperation("git fetch && git pull && git push", () => git.sync(workspacePath, { confirmDirty: true }));
  };

  const handleDeleteBranch = async () => {
    const deletableBranches = branches.filter((item) => !item.current);
    if (!workspacePath || !git || !deletableBranches.length) return;
    const branchName = window.prompt(`Local branch to delete:\n${deletableBranches.map((item) => item.name).join("\n")}`, deletableBranches[0].name)?.trim();
    const branch = deletableBranches.find((item) => item.name === branchName);
    if (!branch) return;
    if (!window.confirm(`Delete local branch ${branch.name}? Git will refuse if it has unmerged commits.`)) return;
    let result = await runOperation(`git branch -d ${quote(branch.name)}`, () => git.deleteBranch(workspacePath, branch.name));
    if (!result.success && /not fully merged|not an ancestor/i.test(result.error || "")
      && window.confirm(`Branch ${branch.name} contains unmerged commits. Force-delete it permanently?`)) {
      result = await runOperation(`git branch -D ${quote(branch.name)}`, () => git.deleteBranch(workspacePath, branch.name, true));
    }
    if (result.success) await refreshBranches();
  };

  const selectedBranchName = branches.find((branch) => branch.current)?.name || status?.branch || "(no branch)";

  const handleAddRemote = async (event: FormEvent) => {
    event.preventDefault();
    if (!workspacePath || !git || !newRemoteName.trim() || !newRemoteUrl.trim()) return;
    const safeUrl = sanitizeUrl(newRemoteUrl.trim());
    const result = await runOperation(`git remote add ${quote(newRemoteName.trim())} ${quote(safeUrl)}`, () => git.addRemote(workspacePath, newRemoteName.trim(), newRemoteUrl.trim()));
    if (result.success) {
      setNewRemoteName("");
      setNewRemoteUrl("");
      setShowRemoteForm(false);
      await refresh(workspacePath);
    }
  };

  const handleEditRemote = async (event: FormEvent) => {
    event.preventDefault();
    if (!workspacePath || !git || !editingRemote || !newRemoteUrl.trim()) return;
    const result = await runOperation(
      `git remote set-url ${quote(editingRemote)} ${quote(sanitizeUrl(newRemoteUrl.trim()))}`,
      () => git.setRemoteUrl(workspacePath, editingRemote, newRemoteUrl.trim()),
    );
    if (result.success) {
      setEditingRemote(null);
      setNewRemoteUrl("");
    }
  };

  const loadHistory = async () => {
    if (!workspacePath || !git) return;
    setHistoryFilePath(null);
    setIsHistoryLoading(true);
    try {
      const historyResult = await git.history(workspacePath, 50);
      if (historyResult.success) setCommits(historyResult.commits || []);
      else setError(historyResult.error || "Unable to read commit history.");
      addOutput("git log", historyResult.success ? `${historyResult.commits?.length || 0} commits loaded.` : historyResult.error || "History failed.", historyResult.success);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to read commit history.");
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const loadGraph = async () => {
    if (!workspacePath || !git) return;
    setIsGraphLoading(true);
    try {
      const result = await git.graph(workspacePath, 100);
      if (result.success) setGraph(result.output || "");
      else setError(result.error || "Unable to read Git graph.");
      addOutput("git log --all --graph", result.output || result.error || "No graph data.", result.success);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to read Git graph.");
    } finally {
      setIsGraphLoading(false);
    }
  };

  const loadFileHistory = async (filePath: string) => {
    if (!workspacePath || !git) return;
    try {
      const result = await git.fileHistory(workspacePath, filePath, 100);
      if (!result.success) {
        setError(result.error || "Unable to read file history.");
        return;
      }
      setHistoryFilePath(filePath);
      setCommits(result.commits || []);
      setGraph("");
      setView("history");
      addOutput(`git log --follow -- ${quote(filePath)}`, `${result.commits?.length || 0} file commits loaded.`, true);
    } catch (historyError) {
      setError(historyError instanceof Error ? historyError.message : "Unable to read file history.");
    }
  };

  const openFileCommitDiff = async (commit: { hash: string; shortHash: string }, filePath: string) => {
    if (!workspacePath || !git) return;
    try {
      const result = await git.commitFileDiff(workspacePath, commit.hash, filePath);
      if (!result.success) {
        setError(result.error || "Unable to read commit diff.");
        return;
      }
      onOpenDiff?.(filePath, filePath.split(/[\\/]/).pop() || filePath, result.oldContent || "", result.newContent || "", `Git ${commit.shortHash}`);
    } catch (diffError) {
      setError(diffError instanceof Error ? diffError.message : "Unable to read commit diff.");
    }
  };

  const toggleCommitDetails = async (commit: { hash: string; shortHash: string }) => {
    if (historyFilePath) {
      await openFileCommitDiff(commit, historyFilePath);
      return;
    }
    if (expandedCommitHash === commit.hash) {
      setExpandedCommitHash(null);
      return;
    }
    if (!workspacePath || !git) return;
    setExpandedCommitHash(commit.hash);
    setCommitFiles([]);
    try {
      const result = await git.commitDetails(workspacePath, commit.hash);
      if (result.success) setCommitFiles(result.files || []);
      else setError(result.error || "Unable to read commit details.");
    } catch (detailsError) {
      setError(detailsError instanceof Error ? detailsError.message : "Unable to read commit details.");
    }
  };

  const copyCommitHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedCommitHash(hash);
      setNotice(`Copied commit ${hash.slice(0, 7)}.`);
      window.setTimeout(() => setCopiedCommitHash(null), 1500);
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : "Could not copy commit hash.");
    }
  };

  const loadView = (nextView: SourceControlView) => {
    setView(nextView);
    if (nextView === "history") void loadHistory();
    if (nextView === "graph") void loadGraph();
  };

  useEffect(() => {
    const showHistory = () => loadView("history");
    const showOutput = () => setView("output");
    const showTimeline = (event: Event) => {
      const filePath = (event as CustomEvent<{ filePath?: string }>).detail?.filePath;
      if (filePath) void loadFileHistory(filePath);
    };
    window.addEventListener("git:show-history", showHistory);
    window.addEventListener("git:show-output", showOutput);
    window.addEventListener("git:show-timeline", showTimeline);
    return () => {
      window.removeEventListener("git:show-history", showHistory);
      window.removeEventListener("git:show-output", showOutput);
      window.removeEventListener("git:show-timeline", showTimeline);
    };
  }, [workspacePath]);

  const handleFileAction = async (file: GitStatusFile, staged: boolean, action: "stage" | "unstage" | "discard" | "open" | "openDiff" | "copy" | "timeline" | "blame") => {
    if (!workspacePath || !git) return;
    setFileMenu(null);
    if (action === "open") {
      onOpenFile?.(file.path);
      return;
    }
    if (action === "copy") {
      try {
        await navigator.clipboard.writeText(file.path);
        setNotice("File path copied.");
      } catch (copyError) {
        setError(copyError instanceof Error ? copyError.message : "Could not copy file path.");
      }
      return;
    }
    if (action === "timeline") {
      await loadFileHistory(file.path);
      return;
    }
    if (action === "blame") {
      const result = await runOperation(`git blame -- ${quote(file.path)}`, () => git.blame(workspacePath, file.path));
      if (result.success) setView("output");
      return;
    }
    if (action === "stage") {
      await runOperation(`git add -- ${quote(file.path)}`, () => git.stage(workspacePath, [file.path]));
      return;
    }
    if (action === "unstage") {
      await runOperation(`git restore --staged -- ${quote(file.path)}`, () => git.unstage(workspacePath, file.path));
      return;
    }
    if (action === "discard") {
      const warning = file.untracked
        ? `Delete untracked file ${file.path}? This cannot be undone.`
        : `Discard working-tree changes to ${file.path}? This cannot be undone.`;
      if (!window.confirm(warning)) return;
      await runOperation(file.untracked ? `git clean -f -- ${quote(file.path)}` : `git restore -- ${quote(file.path)}`,
        () => git.discard(workspacePath, file.path, true));
      return;
    }
    await openDiff(file, staged);
  };

  const handleResolveConflict = (filePath: string, choice: "current" | "incoming" | "both") => {
    if (!workspacePath || !git) return;
    void runOperation(`Resolve conflict (${choice}) and stage ${quote(filePath)}`, () => git.resolveConflict(workspacePath, filePath, choice));
  };

  const renderFile = (file: GitStatusFile, staged: boolean) => {
    const code = getStatusCode(file, staged);
    const indicatorColor =
      code === "D"
        ? "text-[var(--vsc-gitDecoration-deletedResourceForeground,#f14c4c)]"
        : code === "U"
        ? "text-[var(--vsc-gitDecoration-untrackedResourceForeground,#73c991)]"
        : code === "A"
        ? "text-[var(--vsc-gitDecoration-addedResourceForeground,#81b88b)]"
        : code === "R"
        ? "text-[var(--vsc-gitDecoration-renamedResourceForeground,#75beff)]"
        : "text-[var(--vsc-gitDecoration-modifiedResourceForeground,#cca700)]";

    return (
      <div
        key={`${staged ? "staged" : "worktree"}-${file.path}`}
          className={`group flex w-full max-w-full cursor-pointer select-none items-center gap-1.5 overflow-hidden px-2 py-1 text-xs transition-colors hover:bg-[var(--vsc-list-hoverBackground)] ${selectedFilePath === file.path ? "bg-[var(--vsc-list-activeSelectionBackground)]" : ""}`}
          onClick={() => setSelectedFilePath(file.path)}
          onContextMenu={(event) => {
          event.preventDefault();
          setFileMenu({ file, staged, x: event.clientX, y: event.clientY });
        }}
      >
        <span className={`w-3.5 shrink-0 font-mono text-[13px] font-bold ${indicatorColor}`} title={file.status}>
          {code}
        </span>
        <span className="flex shrink-0 items-center" aria-hidden="true">
          {getFileIcon(file.path.split(/[\\/]/).pop() || file.path, undefined, 14)}
        </span>
        <button
          className="min-w-0 flex-1 truncate text-left font-mono text-[10px] text-[var(--vsc-foreground)]"
          title={file.path}
          onClick={(event) => { event.stopPropagation(); setSelectedFilePath(file.path); void openDiff(file, staged); }}
        >
          {file.originalPath ? `${file.originalPath} → ${file.path}` : file.path}
        </button>
        {staged ? (
          <button
            className="p-1 text-[var(--vsc-descriptionForeground)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[var(--vsc-foreground)]"
            title="Unstage Changes"
            onClick={(e) => { e.stopPropagation(); void handleFileAction(file, true, "unstage"); }}
          >
            <Minus size={13} />
          </button>
        ) : (
          <>
            <button
              className="p-1 text-[var(--vsc-descriptionForeground)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[var(--vsc-foreground)]"
              title="Stage Changes"
              onClick={(e) => { e.stopPropagation(); void handleFileAction(file, false, "stage"); }}
            >
              <Plus size={13} />
            </button>
            <button
              className="p-1 text-[var(--vsc-descriptionForeground)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[var(--vsc-foreground)]"
              title="Discard Changes"
              onClick={(e) => { e.stopPropagation(); void handleFileAction(file, false, "discard"); }}
            >
              <RotateCcw size={13} />
            </button>
          </>
        )}
        <button
          className="p-1 text-[var(--vsc-descriptionForeground)] opacity-0 group-hover:opacity-100 focus:opacity-100"
          title="More File Actions"
          onClick={(event) => {
            event.stopPropagation();
            setFileMenu({ file, staged, x: event.currentTarget.getBoundingClientRect().right, y: event.currentTarget.getBoundingClientRect().bottom });
          }}
        >
          <MoreHorizontal size={13} />
        </button>
      </div>
    );
  };

  if (!workspacePath) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-xs text-[var(--vsc-descriptionForeground)] bg-[var(--vsc-sideBar-background)]">
        <GitBranch size={20} className="text-[var(--vsc-descriptionForeground)]" />
        <p>Open a workspace folder to use Source Control.</p>
      </div>
    );
  }

  if (storeError && !status) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center text-xs text-[var(--vsc-errorForeground,#f14c4c)] bg-[var(--vsc-sideBar-background)]">
        <CircleAlert size={18} />
        <span>{storeError}</span>
        <button
          onClick={() => void refresh(workspacePath)}
          className={quietButtonClass}
        >
          Retry Git Status
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col text-[var(--vsc-foreground)] bg-[var(--vsc-sideBar-background)] w-full max-w-full overflow-hidden">
      {/* Top Header Controls */}
      <header className="flex min-h-10 shrink-0 items-center justify-between gap-1 border-b border-[var(--vsc-sideBar-border)] px-2">
        <div className="flex min-w-0 items-center gap-2">
          <GitBranch size={14} className="shrink-0 text-[var(--vsc-descriptionForeground)]" />
          <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--vsc-descriptionForeground)]">
            Source Control
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            title="Fetch"
            aria-label="Fetch from remote"
            disabled={busy || !git || !status?.isRepository}
            onClick={() => workspacePath && git && void runOperation("git fetch", () => git.fetch(workspacePath))}
            className={iconButtonClass}
          >
            <Download size={13} />
          </button>
          <button
            title="Pull"
            aria-label="Pull from remote"
            disabled={busy || !git || !status?.isRepository}
            onClick={() => void handlePull()}
            className={iconButtonClass}
          >
            <GitPullRequest size={13} />
          </button>
          <button
            title="Branches"
            aria-label="Focus branch selector"
            onClick={() => document.getElementById("source-control-branch-select")?.focus()}
            className={iconButtonClass}
          >
            <GitBranch size={13} />
          </button>
          <button
            title="Push"
            aria-label="Push to remote"
            disabled={busy || !git || !status?.isRepository}
            onClick={() => void handlePush()}
            className={iconButtonClass}
          >
            <Upload size={13} />
          </button>
          <button
            title="Refresh Git status"
            aria-label="Refresh Git status"
            disabled={busy || isRefreshing}
            onClick={() => void refreshRepository()}
            className={iconButtonClass}
          >
            <RefreshCw size={13} className={isRefreshing ? "animate-spin" : ""} />
          </button>
          <div className="relative" ref={headerMenuRef}>
            <button type="button" title="More Source Control actions" aria-label="More Source Control actions" aria-haspopup="menu" aria-expanded={isHeaderMenuOpen} onClick={() => setIsHeaderMenuOpen((open) => !open)} className={iconButtonClass}>
              <MoreHorizontal size={13} />
            </button>
            {isHeaderMenuOpen && (
              <div role="menu" className="absolute right-0 top-full z-40 mt-1 min-w-40 border border-[var(--vsc-menu-border,#454545)] bg-[var(--vsc-menu-background,#252526)] py-1 text-[10px] text-[var(--vsc-menu-foreground,#cccccc)]">
                <button type="button" role="menuitem" disabled={busy} className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))] disabled:opacity-40" onClick={() => { setIsHeaderMenuOpen(false); void handleSync(); }}>
                  <RefreshCw size={12} /> Sync Changes
                </button>
                <button type="button" role="menuitem" className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => { setIsHeaderMenuOpen(false); setView("output"); }}>
                  <ListTree size={12} /> Git Output
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <LoadingIndicator
        message={busy ? busyLabel : isRefreshing ? "Refreshing Git status..." : error || notice || ""}
        status={busy || isRefreshing ? "loading" : error ? "error" : notice ? "success" : "idle"}
        compact
        className="shrink-0 border-b border-[var(--vsc-sideBar-border)]"
      />

      {/* GitHub Integration optional banner */}
      <GitHubIntegrationPanel workspacePath={workspacePath} compact />

      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden w-full max-w-full">
        {(error || storeError && status) && (
          <div role="alert" className="mx-2 mt-2 flex items-start gap-2 border border-[var(--vsc-errorForeground,#f14c4c)]/30 bg-[var(--vsc-errorForeground,#f14c4c)]/5 px-2 py-1.5 text-[10px] text-[var(--vsc-errorForeground,#f14c4c)]">
            <CircleAlert size={13} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{error || storeError}</span>
            <button type="button" className="shrink-0 underline" onClick={() => { setError(null); }}>
              Dismiss
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="mx-2 mt-2 border border-[var(--vsc-sideBar-border)] px-2 py-1.5 text-[10px] text-[var(--vsc-descriptionForeground)]">
            <span className="line-clamp-2">{notice}</span>
          </div>
        )}
        {/* Branch Selector Bar */}
        <div className="flex min-w-0 items-center gap-1 border-b border-[var(--vsc-sideBar-border)] px-2 py-1.5 text-xs">
          <GitBranch size={14} className="shrink-0 text-[var(--vsc-descriptionForeground)]" />
          <select
            id="source-control-branch-select"
            aria-label="Current Git branch"
            className="min-w-0 flex-1 cursor-pointer truncate bg-transparent py-1 text-[11px] font-medium text-[var(--vsc-foreground)] outline-none focus-visible:text-[var(--vsc-focusBorder,#007acc)]"
            value={selectedBranchName}
            onChange={(event) => void handleSwitchBranch(event.target.value)}
            disabled={busy}
          >
            {branches.length ? (
              branches.map((branch) => (
                <option key={branch.name} value={branch.name} className="bg-[var(--vsc-sideBar-background)] text-[var(--vsc-foreground)]">
                  {branch.name}
                </option>
              ))
            ) : (
              <option value={selectedBranchName || "(no branch)"} className="bg-[var(--vsc-sideBar-background)] text-[var(--vsc-foreground)]">
                {selectedBranchName || "(no branch)"}
              </option>
            )}
          </select>
          <button
            title="Create Branch"
            disabled={busy || !git || !status?.isRepository}
            onClick={() => { setBranchFormMode("create"); setShowBranchForm((value) => !value); }}
            className={iconButtonClass}
          >
            <Plus size={14} />
          </button>
          <button
            title="Rename Branch"
            disabled={busy || !git || !status?.isRepository || !branches.length}
            onClick={() => {
              const oldName = window.prompt(`Branch to rename:\n${branches.map((branch) => branch.name).join("\n")}`, selectedBranchName)?.trim();
              if (!oldName || !branches.some((branch) => branch.name === oldName)) return;
              setBranchFormMode("rename");
              setBranchNameToRename(oldName);
              setNewBranchName(oldName);
              setShowBranchForm(true);
            }}
            className={iconButtonClass}
          >
            <Pencil size={13} />
          </button>
          <button
            title="Delete Branch"
            disabled={busy || !git || !status?.isRepository || !branches.some((branch) => !branch.current)}
            onClick={() => void handleDeleteBranch()}
            className={iconButtonClass}
          >
            <Trash2 size={13} />
          </button>
          <span className="ml-auto shrink-0 font-mono text-[9px] text-[var(--vsc-descriptionForeground)]" title="Outgoing / incoming commits">
            ↑{status?.outgoing || 0} ↓{status?.incoming || 0}
          </span>
        </div>

        {/* Branch Creation/Rename Inline Form */}
        {showBranchForm && (
          <form onSubmit={handleCreateBranch} className="flex gap-1 border-b border-[var(--vsc-sideBar-border)] p-2">
            <input
              autoFocus
              value={newBranchName}
              onChange={(event) => setNewBranchName(event.target.value)}
              placeholder={branchFormMode === "create" ? "feature/name" : "New branch name"}
              className="min-w-0 flex-1 border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-2 py-1 text-xs text-[var(--vsc-foreground)] outline-none focus:border-[var(--vsc-focusBorder)]"
            />
            <button disabled={busy || !newBranchName.trim()} title={branchFormMode === "create" ? "Create and switch" : "Rename branch"} className="px-2 text-xs hover:bg-[var(--vsc-toolbar-hoverBackground)] disabled:opacity-50">
              <Check size={14} />
            </button>
            <button type="button" onClick={() => setShowBranchForm(false)} title="Cancel" className="px-1">
              <X size={14} />
            </button>
          </form>
        )}

        {/* Commit Input Box */}
        <div className="border-b border-[var(--vsc-sideBar-border)] p-2">
          <textarea
            value={commitMessage}
            onChange={(event) => setCommitMessage(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") void handleCommit();
            }}
            placeholder="Message (Ctrl+Enter to commit)"
            rows={2}
            className="w-full resize-y border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-2 py-1.5 text-[11px] text-[var(--vsc-foreground)] outline-none placeholder:text-[var(--vsc-descriptionForeground)] focus:border-[var(--vsc-focusBorder,#007acc)]"
          />
          <div className="mt-2 flex gap-1.5">
            <button
              disabled={busy || !commitMessage.trim() || !stagedFiles.length}
              onClick={() => void handleCommit()}
              className="flex flex-1 items-center justify-center gap-1.5 bg-[var(--vsc-button-background,#007acc)] px-3 py-1.5 text-[11px] font-medium text-[var(--vsc-button-foreground,#ffffff)] hover:bg-[var(--vsc-button-hoverBackground,#0062a3)] disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
            >
              <GitCommitHorizontal size={14} />
              {busy ? "Working..." : "Commit"}
            </button>
            <button
              disabled={busy || !commitMessage.trim() || !(unstagedFiles.length || stagedFiles.length)}
              onClick={() => void handleCommit(true)}
              title="Stage all changes and commit"
              className={quietButtonClass}
            >
              Commit All
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="sticky top-0 z-10 flex shrink-0 items-center border-b border-[var(--vsc-sideBar-border)] bg-[var(--vsc-sideBar-background)]">
          {(["changes", "history", "graph"] as const).map((item) => (
            <button
              key={item}
              onClick={() => loadView(item)}
              className={`relative px-3 py-2 text-[10px] font-medium capitalize transition-colors ${
                view === item
                  ? "text-[var(--vsc-foreground)] after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-[var(--vsc-focusBorder,#007acc)]"
                  : "text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)]"
              }`}
            >
              {item}
            </button>
          ))}
          {view === "changes" && (
            <span className="ml-auto mr-2 flex min-w-5 items-center justify-center border border-[var(--vsc-sideBar-border)] px-1 font-mono text-[9px] text-[var(--vsc-descriptionForeground)]" title="Changed files">
              {status?.changesCount || 0}
            </span>
          )}
        </nav>

        {/* Changes View */}
        {view === "changes" && (
          <div className="pb-3">
            {/* Not a repository banner notice */}
            {status && !status.isRepository && (
              <div className="m-2 flex flex-col gap-2 border border-[var(--vsc-sideBar-border)] p-3 text-center text-xs">
                <p className="text-[var(--vsc-descriptionForeground)]">This folder isn&apos;t a Git repository.</p>
                <button
                  disabled={busy}
                  onClick={() => void handleInitialize()}
                  className="bg-[var(--vsc-button-background,#007acc)] px-3 py-1.5 text-xs font-medium text-[var(--vsc-button-foreground,#ffffff)] hover:bg-[var(--vsc-button-hoverBackground,#0062a3)] disabled:opacity-50"
                >
                  Initialize Repository
                </button>
              </div>
            )}

            {/* Merge Conflicts Section */}
            {!!status?.conflicts?.length && (
              <section className="border-b border-red-900/50">
                <div className="px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--vsc-errorForeground,#f14c4c)]">
                  Merge Conflicts ({status.conflicts.length})
                </div>
                {status.conflicts.map((filePath) => {
                  const file = status.files?.find((entry) => entry.path === filePath);
                  if (!file) return null;
                  return (
                    <div key={`conflict-${filePath}`} className="border-t border-[var(--vsc-sideBar-border)] px-2 py-2">
                      <button className="mb-2 block w-full truncate text-left font-mono text-[11px] text-[var(--vsc-foreground)] hover:underline" title="Open conflict markers" onClick={() => onOpenFile?.(filePath)}>
                        {filePath}
                      </button>
                      <div className="flex flex-wrap gap-1">
                        <button className={quietButtonClass} onClick={() => handleResolveConflict(filePath, "current")}>Accept Current</button>
                        <button className={quietButtonClass} onClick={() => handleResolveConflict(filePath, "incoming")}>Accept Incoming</button>
                        <button className={quietButtonClass} onClick={() => handleResolveConflict(filePath, "both")}>Accept Both</button>
                        <button className={quietButtonClass} onClick={() => void openDiff(file, false)}>Compare</button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Unstaged Changes Section */}
            <section>
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button type="button" onClick={() => setIsChangesExpanded((expanded) => !expanded)} className="flex min-w-0 flex-1 items-center gap-1 text-left text-[10px] font-semibold uppercase tracking-wide text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]">
                  {isChangesExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>Changes</span>
                  <span className="font-normal">({unstagedFiles.length})</span>
                </button>
                <button type="button" disabled={busy || !unstagedFiles.length} title="Stage All Changes" aria-label="Stage all changes" onClick={() => void handleStageAll()} className={iconButtonClass}>
                  <Plus size={13} />
                </button>
              </div>
              {isChangesExpanded && (
                unstagedFiles.length ? (
                  unstagedFiles.map((file) => renderFile(file, false))
                ) : (
                  <p className="px-6 py-1.5 text-[10px] text-[var(--vsc-descriptionForeground)]">No changes</p>
                )
              )}
            </section>

            {/* Staged Changes Section */}
            <section className="mt-1 border-t border-[var(--vsc-sideBar-border)]">
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button type="button" onClick={() => setIsStagedExpanded((expanded) => !expanded)} className="flex min-w-0 flex-1 items-center gap-1 text-left text-[10px] font-semibold uppercase tracking-wide text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]">
                  {isStagedExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>Staged Changes</span>
                  <span className="font-normal">({stagedFiles.length})</span>
                </button>
                <button type="button" disabled={busy || !stagedFiles.length} title="Unstage All Changes" aria-label="Unstage all changes" onClick={() => void handleUnstageAll()} className={iconButtonClass}>
                  <Minus size={13} />
                </button>
              </div>
              {isStagedExpanded && stagedFiles.length ? (
                stagedFiles.map((file) => renderFile(file, true))
              ) : isStagedExpanded ? (
                <p className="px-6 py-1.5 text-[10px] text-[var(--vsc-descriptionForeground)]">No staged changes</p>
              ) : null}
            </section>
            {/* Remotes Section */}
            <section className="mt-2 border-t border-[var(--vsc-sideBar-border)]">
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button type="button" onClick={() => setIsRemotesExpanded((expanded) => !expanded)} className="flex min-w-0 flex-1 items-center gap-1 text-left text-[10px] font-semibold uppercase tracking-wide text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]">
                  {isRemotesExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>Remotes</span>
                  {status?.remotes?.length ? <span className="font-normal">({status.remotes.length})</span> : null}
                </button>
                <button
                  type="button"
                  title="Add Remote"
                  aria-label="Add remote"
                  onClick={() => {
                    setEditingRemote(null);
                    setNewRemoteName("");
                    setNewRemoteUrl("");
                    setShowRemoteForm((value) => !value);
                  }}
                  className={iconButtonClass}
                >
                  <Plus size={13} />
                </button>
              </div>
              {isRemotesExpanded && (status?.remotes?.length ? (
                status.remotes.map((remote) => (
                  <div key={remote.name} className="group relative flex min-w-0 items-center gap-1 px-2 py-1 text-[10px]">
                    <GitBranch size={12} className="shrink-0 text-[var(--vsc-descriptionForeground)]" />
                    <span className="shrink-0 font-medium text-[var(--vsc-foreground)]">{remote.name}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[9px] text-[var(--vsc-descriptionForeground)]" title={remote.fetchUrl}>
                      {remote.fetchUrl}
                    </span>
                    <button
                      type="button"
                      title={`Fetch ${remote.name}`}
                      aria-label={`Fetch ${remote.name}`}
                      disabled={busy}
                      className={`${iconButtonClass} opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`}
                      onClick={() => void runOperation(`git fetch ${quote(remote.name)}`, () => git!.fetch(workspacePath!, remote.name))}
                    >
                      <Download size={12} />
                    </button>
                    <button
                      type="button"
                      title={`More actions for ${remote.name}`}
                      aria-label={`More actions for ${remote.name}`}
                      className={`${iconButtonClass} opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setRemoteMenu((current) => current === remote.name ? null : remote.name);
                      }}
                    >
                      <MoreHorizontal size={13} />
                    </button>
                    {remoteMenu === remote.name && (
                      <div className="absolute right-1 top-full z-30 min-w-36 border border-[var(--vsc-menu-border,#454545)] bg-[var(--vsc-menu-background,#252526)] py-1 text-[10px] text-[var(--vsc-menu-foreground,#cccccc)]" onClick={(event) => event.stopPropagation()}>
                        <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => { setRemoteMenu(null); setEditingRemote(remote.name); setNewRemoteUrl(""); setShowRemoteForm(false); }}>
                          <Pencil size={12} /> Edit URL
                        </button>
                        <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => {
                          setRemoteMenu(null);
                          const newName = window.prompt("Rename remote", remote.name)?.trim();
                          if (newName && newName !== remote.name && workspacePath && git) {
                            void runOperation(`git remote rename ${quote(remote.name)} ${quote(newName)}`, () => git.renameRemote(workspacePath, remote.name, newName));
                          }
                        }}>
                          <GitBranch size={12} /> Rename
                        </button>
                        <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[var(--vsc-errorForeground,#f14c4c)] hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => {
                          setRemoteMenu(null);
                          if (window.confirm(`Remove remote ${remote.name}?`)) {
                            void runOperation(`git remote remove ${quote(remote.name)}`, () => git!.removeRemote(workspacePath!, remote.name));
                          }
                        }}>
                          <Trash2 size={12} /> Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="px-6 py-1.5 text-[10px] text-[var(--vsc-descriptionForeground)]">No remotes configured</p>
              ))}
              {isRemotesExpanded && showRemoteForm && (
                <form onSubmit={handleAddRemote} className="space-y-1.5 border-t border-[var(--vsc-sideBar-border)] p-2">
                  <input
                    value={newRemoteName}
                    onChange={(event) => setNewRemoteName(event.target.value)}
                    placeholder="Remote name (e.g. origin)"
                    className="w-full border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-2 py-1.5 text-[10px] text-[var(--vsc-foreground)] outline-none focus:border-[var(--vsc-focusBorder)]"
                  />
                  <input
                    value={newRemoteUrl}
                    onChange={(event) => setNewRemoteUrl(event.target.value)}
                    placeholder="Repository URL"
                    className="w-full border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-2 py-1.5 text-[10px] text-[var(--vsc-foreground)] outline-none focus:border-[var(--vsc-focusBorder)]"
                  />
                  <button
                    disabled={busy || !newRemoteName.trim() || !newRemoteUrl.trim()}
                    className="bg-[var(--vsc-button-background,#007acc)] px-2.5 py-1.5 text-[10px] font-medium text-[var(--vsc-button-foreground,#ffffff)] hover:bg-[var(--vsc-button-hoverBackground,#0062a3)] disabled:opacity-50"
                  >
                    Add Remote
                  </button>
                </form>
              )}
              {isRemotesExpanded && editingRemote && (
                <form onSubmit={handleEditRemote} className="space-y-1.5 border-t border-[var(--vsc-sideBar-border)] p-2">
                  <div className="text-[10px] text-[var(--vsc-descriptionForeground)]">Update URL for {editingRemote}</div>
                  <input autoFocus value={newRemoteUrl} onChange={(event) => setNewRemoteUrl(event.target.value)} placeholder="New repository URL" className="w-full border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-2 py-1.5 text-[10px] text-[var(--vsc-foreground)] outline-none focus:border-[var(--vsc-focusBorder)]" />
                  <div className="flex gap-1">
                    <button disabled={busy || !newRemoteUrl.trim()} className={quietButtonClass}>Save URL</button>
                    <button type="button" onClick={() => { setEditingRemote(null); setNewRemoteUrl(""); }} className={quietButtonClass}>Cancel</button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {/* Commit History View */}
        {view === "history" && (
          <div className="min-h-0 flex-1 overflow-auto">
            {historyFilePath && (
              <div className="flex items-center justify-between gap-2 border-b border-[var(--vsc-sideBar-border)] px-2 py-2 text-[10px]">
                <span className="min-w-0 truncate font-mono text-[var(--vsc-descriptionForeground)]" title={historyFilePath}>Timeline · {historyFilePath}</span>
                <button className="shrink-0 text-[var(--vsc-focusBorder,#007acc)] hover:underline" onClick={() => void loadHistory()}>Show All</button>
              </div>
            )}
            {isHistoryLoading ? (
              <p className="px-3 py-4 text-[10px] text-[var(--vsc-descriptionForeground)]">Loading commit history...</p>
            ) : commits.length ? (
              <div className="divide-y divide-[var(--vsc-sideBar-border)]">
                {!historyFilePath && status?.branch && (
                  <div className="flex items-center gap-1.5 px-2 py-2 text-[9px] text-[var(--vsc-descriptionForeground)]">
                    <GitBranch size={11} />
                    Current branch: <span className="truncate text-[var(--vsc-foreground)]">{status.branch}</span>
                  </div>
                )}
                {commits.map((commit) => (
                  <article key={commit.hash} className="px-2 py-2">
                    <div className="flex min-w-0 items-center gap-1">
                      <button type="button" className="min-w-0 flex-1 truncate text-left text-[11px] text-[var(--vsc-foreground)] hover:text-[var(--vsc-focusBorder,#007acc)]" title={commit.message} onClick={() => void toggleCommitDetails(commit)}>
                        {commit.message}
                      </button>
                      <button type="button" title={`Copy commit hash ${commit.hash}`} aria-label={`Copy commit hash ${commit.hash}`} className={iconButtonClass} onClick={() => void copyCommitHash(commit.hash)}>
                        {copiedCommitHash === commit.hash ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    </div>
                    <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[9px] text-[var(--vsc-descriptionForeground)]">
                      <span className="shrink-0 font-mono text-[var(--vsc-focusBorder,#007acc)]">{commit.shortHash}</span>
                      <span className="min-w-0 flex-1 truncate" title={commit.author}>{commit.author}</span>
                      <time className="shrink-0" dateTime={commit.date}>{new Date(commit.date).toLocaleDateString()}</time>
                    </div>
                    {expandedCommitHash === commit.hash && (
                      <div className="mt-2 space-y-0.5 border-l border-[var(--vsc-focusBorder,#007acc)] pl-2">
                        {commitFiles.length ? commitFiles.map((file) => (
                          <button key={`${file.status}-${file.path}`} type="button" className="flex w-full min-w-0 items-center gap-2 py-1 text-left font-mono text-[9px] hover:bg-[var(--vsc-list-hoverBackground)]" onClick={() => void openFileCommitDiff(commit, file.path)}>
                            <span className="w-4 shrink-0 text-[var(--vsc-descriptionForeground)]">{file.status}</span>
                            <span className="min-w-0 flex-1 truncate text-[var(--vsc-foreground)]" title={file.originalPath ? `${file.originalPath} → ${file.path}` : file.path}>{file.originalPath ? `${file.originalPath} → ${file.path}` : file.path}</span>
                          </button>
                        )) : (
                          <p className="py-1 text-[9px] text-[var(--vsc-descriptionForeground)]">No changed files reported.</p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="px-3 py-4 text-[10px] text-[var(--vsc-descriptionForeground)]">No commit history available.</p>
            )}
          </div>
        )}

        {/* Commit Graph View */}
        {view === "graph" && (
          <div className="min-h-0 flex-1 overflow-auto">
            {isGraphLoading ? (
              <p className="px-3 py-4 text-[10px] text-[var(--vsc-descriptionForeground)]">Loading commit graph...</p>
            ) : graph.trim() ? (
              <pre className="m-0 overflow-x-auto px-2 py-2 font-mono text-[10px] leading-5 text-[var(--vsc-descriptionForeground)]">{graph}</pre>
            ) : (
              <p className="px-3 py-4 text-[10px] text-[var(--vsc-descriptionForeground)]">No commit graph data available.</p>
            )}
          </div>
        )}

        {/* Output View */}
        {view === "output" && (
          <div className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[11px] text-[var(--vsc-descriptionForeground)] space-y-2">
            {output.length ? (
              output.map((entry) => (
                <div key={entry.id} className="border-b border-[var(--vsc-sideBar-border)] pb-2">
                  <div className="flex items-center justify-between font-semibold text-[var(--vsc-foreground)]">
                    <span>$ {entry.command}</span>
                    <span className={entry.success ? "text-[var(--vsc-gitDecoration-addedResourceForeground,#81b88b)]" : "text-[var(--vsc-errorForeground,#f14c4c)]"}>{entry.success ? "SUCCESS" : "FAILED"}</span>
                  </div>
                  <pre className="mt-1 whitespace-pre-wrap text-[10px] text-[var(--vsc-descriptionForeground)]">{entry.output}</pre>
                </div>
              ))
            ) : (
              <p className="text-xs">No Git command output yet.</p>
            )}
          </div>
        )}
      </div>

      {/* Context Menu for Files */}
      {fileMenu && (
        <div
          style={{ top: fileMenu.y, left: fileMenu.x }}
          className="fixed z-50 min-w-[160px] border border-[var(--vsc-menu-border,#454545)] bg-[var(--vsc-menu-background,#252526)] py-1 text-xs text-[var(--vsc-foreground)]"
          onClick={(e) => e.stopPropagation()}
        >
          {fileMenu.staged ? (
            <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, true, "unstage")}>
              <Minus size={13} /> Unstage Changes
            </button>
          ) : (
            <>
              <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, false, "stage")}>
                <Plus size={13} /> Stage Changes
              </button>
              <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, false, "discard")}>
                <RotateCcw size={13} /> Discard Changes
              </button>
            </>
          )}
          <hr className="my-1 border-[var(--vsc-menu-border,#454545)]" />
          <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, fileMenu.staged, "openDiff")}>
            Open Diff
          </button>
          <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, fileMenu.staged, "open")}>
            Open File
          </button>
          <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, fileMenu.staged, "copy")}>
            Copy Path
          </button>
          <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.08))]" onClick={() => void handleFileAction(fileMenu.file, fileMenu.staged, "timeline")}>
            View File History
          </button>
        </div>
      )}
    </div>
  );
};

export default SourceControlPanel;
