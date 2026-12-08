import { useEffect } from "react";
import {
  Download,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  History,
  Plus,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { CommandRegistry } from "./CommandRegistry";
import type { Command } from "../types/command";
import { useGitStore } from "../store/gitStore";

interface GitCommandCallbacks {
  workspacePath: string | null;
  activeFilePath: string | null;
  gitDisabled?: boolean;
  openSourceControl: () => void;
  onOpenDiff: (filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => void;
  onCloneRepository: () => void;
}

const quote = (value: string) => `"${value.replace(/"/g, '\\"')}"`;
const redact = (value: string) => value.replace(/(https?:\/\/)[^/@\s]+(?::[^/@\s]*)?@/gi, "$1***@");

export function useRegisterGitCommands({
  workspacePath,
  activeFilePath,
  gitDisabled = false,
  openSourceControl,
  onOpenDiff,
  onCloneRepository,
}: GitCommandCallbacks) {
  useEffect(() => {
    const ensureGitEnabled = () => {
      if (gitDisabled) throw new Error("Git operations are disabled in Focus Mode.");
    };
    const api = () => window.electronAPI?.git;
    const requireWorkspace = () => {
      if (!workspacePath) throw new Error("Open a workspace before using Git commands.");
      const git = api();
      if (!git) throw new Error("Git commands require the C2X desktop app.");
      return git;
    };
    const showPanel = (view?: "history" | "output") => {
      openSourceControl();
      if (view) window.setTimeout(() => window.dispatchEvent(new CustomEvent(`git:show-${view}`)), 80);
    };
    const execute = async (
      command: string,
      operation: () => Promise<{ success: boolean; error?: string; output?: string; confirmationRequired?: boolean }>,
    ) => {
      try {
        const result = await operation();
        const output = redact(result.output || result.error || (result.confirmationRequired ? "Confirmation required." : "Completed with no output."));
        useGitStore.getState().addOutput(command, output, result.success);
        if (result.success && workspacePath) await useGitStore.getState().refresh(workspacePath);
        if (!result.success && !result.confirmationRequired && result.error) window.alert(result.error);
        showPanel();
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Git operation failed.";
        useGitStore.getState().addOutput(command, redact(message), false);
        window.alert(message);
        showPanel("output");
        return { success: false, error: message };
      }
    };
    const activeRelativePath = async () => {
      if (!activeFilePath) throw new Error("Open a file before running this Git command.");
      const git = requireWorkspace();
      const status = await git.status(workspacePath!);
      if (!status.success || !status.repositoryRoot) throw new Error(status.error || "No Git repository was found.");
      const normalizedRoot = status.repositoryRoot.replace(/\\/g, "/").replace(/\/$/, "");
      const normalizedFile = activeFilePath.replace(/\\/g, "/");
      if (!normalizedFile.toLowerCase().startsWith(`${normalizedRoot}/`.toLowerCase())) {
        throw new Error("The active file is outside the current Git repository.");
      }
      return normalizedFile.slice(normalizedRoot.length + 1);
    };
    const commitWithMessage = async (all: boolean) => {
      const message = window.prompt("Commit message")?.trim();
      if (!message) return;
      const git = requireWorkspace();
      if (all && !window.confirm("Stage and commit all changes in this repository?")) return;
      const command = all ? `git add -A && git commit -m ${quote(message)}` : `git commit -m ${quote(message)}`;
      await execute(command, () => all ? git.commitAll(workspacePath!, message) : git.commit(workspacePath!, message));
    };

    const commands: Command[] = [
      { id: "git.initialize", title: "Initialize Repository", category: "Git", icon: GitBranch, run: async () => {
        const git = requireWorkspace();
        const result = await git.initialize(workspacePath!);
        useGitStore.getState().addOutput("git init", result.success ? `Initialized repository at ${result.repositoryRoot || workspacePath}` : result.error || "Git init failed.", result.success);
        await useGitStore.getState().refresh(workspacePath!);
        if (!result.success) window.alert(result.error || "Git init failed.");
        showPanel();
      } },
      { id: "git.clone", title: "Clone Repository", category: "Git", icon: Download, run: onCloneRepository },
      { id: "git.refresh", title: "Refresh", category: "Git", icon: RefreshCw, run: async () => {
        requireWorkspace();
        await useGitStore.getState().refresh(workspacePath!);
        showPanel();
      } },
      { id: "git.stage", title: "Stage Active File", category: "Git", icon: Plus, run: async () => {
        const git = requireWorkspace();
        const file = await activeRelativePath();
        await execute(`git add -- ${quote(file)}`, () => git.stage(workspacePath!, [file]));
      } },
      { id: "git.stageAll", title: "Stage All", category: "Git", icon: Plus, run: async () => {
        const git = requireWorkspace();
        await execute("git add -A", () => git.stageAll(workspacePath!));
      } },
      { id: "git.unstage", title: "Unstage Active File", category: "Git", icon: Trash2, run: async () => {
        const git = requireWorkspace();
        const file = await activeRelativePath();
        await execute(`git restore --staged -- ${quote(file)}`, () => git.unstage(workspacePath!, file));
      } },
      { id: "git.unstageAll", title: "Unstage All", category: "Git", icon: Trash2, run: async () => {
        const git = requireWorkspace();
        await execute("git restore --staged .", () => git.unstageAll(workspacePath!));
      } },
      { id: "git.commit", title: "Commit", category: "Git", icon: GitCommitHorizontal, run: () => commitWithMessage(false) },
      { id: "git.commitAll", title: "Commit All", category: "Git", icon: GitCommitHorizontal, run: () => commitWithMessage(true) },
      { id: "git.fetch", title: "Fetch", category: "Git", icon: Download, run: async () => {
        const git = requireWorkspace();
        await execute("git fetch", () => git.fetch(workspacePath!));
      } },
      { id: "git.pull", title: "Pull", category: "Git", icon: GitPullRequest, run: async () => {
        const git = requireWorkspace();
        let result = await execute("git pull", () => git.pull(workspacePath!));
        if (result.confirmationRequired && window.confirm("There are uncommitted changes. Pull may conflict with them. Continue?")) {
          await execute("git pull", () => git.pull(workspacePath!, { confirmDirty: true }));
        }
      } },
      { id: "git.push", title: "Push", category: "Git", icon: Upload, run: async () => {
        const git = requireWorkspace();
        await execute("git push", () => git.push(workspacePath!));
      } },
      { id: "git.sync", title: "Sync Changes", category: "Git", icon: RefreshCw, run: async () => {
        const git = requireWorkspace();
        let result = await execute("git fetch && git pull && git push", () => git.sync(workspacePath!));
        if (result.confirmationRequired && window.confirm("There are uncommitted changes. Sync may conflict with them. Continue?")) {
          await execute("git fetch && git pull && git push", () => git.sync(workspacePath!, { confirmDirty: true }));
        }
      } },
      { id: "git.createBranch", title: "Create Branch", category: "Git", icon: GitBranch, run: async () => {
        const git = requireWorkspace();
        const name = window.prompt("Branch name")?.trim();
        if (name) await execute(`git switch -c ${quote(name)}`, () => git.createBranch(workspacePath!, name));
      } },
      { id: "git.renameBranch", title: "Rename Branch", category: "Git", icon: Pencil, run: async () => {
        const git = requireWorkspace();
        const branches = await git.branches(workspacePath!);
        const oldName = window.prompt(`Branch to rename:\n${branches.branches?.map((branch) => branch.name).join("\n") || ""}`)?.trim();
        const newName = oldName ? window.prompt("New branch name", oldName)?.trim() : "";
        if (oldName && newName) await execute(`git branch -m ${quote(oldName)} ${quote(newName)}`, () => git.renameBranch(workspacePath!, oldName, newName));
      } },
      { id: "git.checkoutBranch", title: "Checkout Branch", category: "Git", icon: GitBranch, run: async () => {
        const git = requireWorkspace();
        const branchResult = await git.branches(workspacePath!);
        if (!branchResult.success) throw new Error(branchResult.error || "Unable to list branches.");
        const branch = window.prompt(`Branch to checkout:\n${branchResult.branches?.map((item) => item.name).join("\n") || ""}`)?.trim();
        if (!branch) return;
        let result = await execute(`git switch ${quote(branch)}`, () => git.switchBranch(workspacePath!, branch));
        if (result.confirmationRequired && window.confirm("There are uncommitted changes. Continue switching branches?")) {
          await execute(`git switch ${quote(branch)}`, () => git.switchBranch(workspacePath!, branch, true));
        }
      } },
      { id: "git.deleteBranch", title: "Delete Branch", category: "Git", icon: Trash2, run: async () => {
        const git = requireWorkspace();
        const branch = window.prompt("Local branch to delete")?.trim();
        if (!branch || !window.confirm(`Delete local branch ${branch}?`)) return;
        const result = await execute(`git branch -d ${quote(branch)}`, () => git.deleteBranch(workspacePath!, branch));
        if (!result.success && /not fully merged|not an ancestor/i.test(result.error || "")
          && window.confirm(`Branch ${branch} contains unmerged commits. Force-delete it?`)) {
          await execute(`git branch -D ${quote(branch)}`, () => git.deleteBranch(workspacePath!, branch, true));
        }
      } },
      { id: "git.addRemote", title: "Add Remote", category: "Git", icon: Plus, run: async () => {
        const git = requireWorkspace();
        const name = window.prompt("Remote name", "origin")?.trim();
        const url = window.prompt("Repository URL")?.trim();
        if (name && url) await execute(`git remote add ${quote(name)} [redacted URL]`, () => git.addRemote(workspacePath!, name, url));
      } },
      { id: "git.removeRemote", title: "Remove Remote", category: "Git", icon: Trash2, run: async () => {
        const git = requireWorkspace();
        const result = await git.remotes(workspacePath!);
        const name = window.prompt(`Remote to remove:\n${result.remotes?.map((remote) => remote.name).join("\n") || ""}`)?.trim();
        if (name && window.confirm(`Remove remote ${name}?`)) await execute(`git remote remove ${quote(name)}`, () => git.removeRemote(workspacePath!, name));
      } },
      { id: "git.renameRemote", title: "Rename Remote", category: "Git", icon: Pencil, run: async () => {
        const git = requireWorkspace();
        const result = await git.remotes(workspacePath!);
        const oldName = window.prompt(`Remote to rename:\n${result.remotes?.map((remote) => remote.name).join("\n") || ""}`)?.trim();
        const newName = oldName ? window.prompt("New remote name", oldName)?.trim() : "";
        if (oldName && newName) await execute(`git remote rename ${quote(oldName)} ${quote(newName)}`, () => git.renameRemote(workspacePath!, oldName, newName));
      } },
      { id: "git.history", title: "View History", category: "Git", icon: History, run: () => showPanel("history") },
      { id: "git.diff", title: "View Active File Diff", category: "Git", icon: GitCommitHorizontal, run: async () => {
        const git = requireWorkspace();
        const file = await activeRelativePath();
        const result = await git.diff(workspacePath!, file, false);
        if (!result.success) throw new Error(result.error || "Unable to read Git diff.");
        onOpenDiff(activeFilePath!, file.split(/[\\/]/).pop() || file, result.oldContent || "", result.newContent || "", "Git Changes");
      } },
      { id: "git.blame", title: "Blame Active File", category: "Git", icon: History, run: async () => {
        const git = requireWorkspace();
        const file = await activeRelativePath();
        await execute(`git blame -- ${quote(file)}`, () => git.blame(workspacePath!, file));
        showPanel("output");
      } },
    ];

    return CommandRegistry.registerMany(commands.map((command) => ({
      ...command,
      run: async () => {
        ensureGitEnabled();
        await command.run();
      },
    })));
  }, [workspacePath, activeFilePath, gitDisabled, openSourceControl, onOpenDiff, onCloneRepository]);
}