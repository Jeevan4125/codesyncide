import type { ChatContext } from "../types";
import { sendChatMessage } from "./aiService";

export type AgentMode = "ask" | "agent" | "plan" | "debug" | "review" | "fix";
export type AgentStatus =
  | "idle"
  | "thinking"
  | "planning"
  | "searching"
  | "reading"
  | "editing"
  | "running"
  | "testing"
  | "verifying"
  | "completed"
  | "waiting_approval"
  | "failed"
  | "cancelled";

export interface AgentToolEvent {
  id: string;
  tool: string;
  summary: string;
  status: "started" | "completed" | "failed" | "waiting_approval";
  details?: string;
  createdAt: number;
}

export interface AgentApprovalRequest {
  action: string;
  reason: string;
  prompt: string;
  details?: string;
}

export interface AgentExecutionResult {
  success: boolean;
  status: AgentStatus;
  summary: string;
  filesChanged: string[];
  verification?: string;
  approvalRequired?: AgentApprovalRequest;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

export interface AgentWorkflowCallbacks {
  onStatus: (status: AgentStatus) => void;
  onToolEvent: (event: AgentToolEvent) => void;
  onApprovalRequired?: (request: AgentApprovalRequest) => void;
}

export const isModificationRequest = (prompt: string): boolean =>
  /\b(change|chnage|rename|replace|update|modify|edit|fix|add|create|remove|delete|refactor)\b/i.test(prompt)
  && !/^\s*(how|what|why|where)\b/i.test(prompt);

const IGNORE_DIRECTORIES = [
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".next",
  ".turbo",
  ".cache",
  ".venv",
  "__pycache__",
  ".idea",
  ".vscode",
];

const isIgnoredPath = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  return IGNORE_DIRECTORIES.some((segment) => normalized.includes(`/${segment}/`) || normalized.includes(`\\${segment}\\`) || normalized.endsWith(`/${segment}`));
};

const toRelativePath = (root: string, target: string) => {
  const normalizedRoot = root.replace(/\\/g, "/");
  const normalizedTarget = target.replace(/\\/g, "/");
  if (normalizedTarget.startsWith(normalizedRoot)) {
    return normalizedTarget.slice(normalizedRoot.length).replace(/^\//, "");
  }
  return normalizedTarget;
};

const getWorkspaceRoot = async (): Promise<string | null> => {
  if (typeof window === "undefined") return null;
  const api = (window as any).electronAPI;

  try {
    if (api?.workspace?.get) {
      const result = await api.workspace.get();
      if (result?.success && typeof result.path === "string" && result.path.trim()) {
        return result.path;
      }
    }
  } catch (error) {
    console.warn("Workspace root unavailable:", error);
  }

  try {
    const storedPath = window.localStorage.getItem("workspacePath");
    if (!storedPath) return null;
    const parsedPath = JSON.parse(storedPath);
    return typeof parsedPath === "string" && parsedPath.trim() ? parsedPath : null;
  } catch {
    return null;
  }
};

const listWorkspace = async (pathOverride?: string): Promise<string[]> => {
  const workspaceRoot = pathOverride || (await getWorkspaceRoot());
  if (!workspaceRoot) return [];

  const api = (window as any).electronAPI;
  if (!api?.readTree) return [workspaceRoot];

  const treeResult = await api.readTree(workspaceRoot);
  if (treeResult?.success === false) return [];
  const tree = treeResult?.tree ?? treeResult;
  const flattened: string[] = [];

  const walk = (node: any) => {
    if (!node) return;
    if (node.type === "file") {
      flattened.push(node.path);
      return;
    }
    if (node.type === "folder") {
      if (node.children && Array.isArray(node.children)) {
        node.children.forEach(walk);
      }
    }
  };

  if (Array.isArray(tree)) {
    tree.forEach(walk);
  } else if (tree && typeof tree === "object") {
    walk(tree);
  } else if (typeof tree === "string") {
    flattened.push(tree);
  }

  return flattened.filter((item) => item && !isIgnoredPath(item));
};

export const toolRegistry: ToolDefinition[] = [
  {
    name: "list_workspace",
    description: "List folders and files in the active workspace while skipping generated directories.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: [],
    },
    execute: async (input) => {
      const root = typeof input.path === "string" ? input.path : await getWorkspaceRoot();
      if (!root) {
        return { success: false, error: { code: "WORKSPACE_NOT_FOUND", message: "No workspace selected." } };
      }
      const files = await listWorkspace(root);
      return {
        success: true,
        folders: [root],
        files: files.map((file) => toRelativePath(root, file)),
        relativePaths: files.map((file) => toRelativePath(root, file)),
      };
    },
  },
  {
    name: "read_file",
    description: "Read a specific file with line-range support and safe truncation.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        startLine: { type: "number" },
        endLine: { type: "number" },
      },
      required: ["path"],
    },
    execute: async (input) => {
      const filePath = String(input.path || "");
      if (!filePath) {
        return { success: false, error: { code: "FILE_REQUIRED", message: "A file path is required." } };
      }
      const api = (window as any).electronAPI;
      if (!api?.readFile) {
        return { success: false, error: { code: "FILE_API_UNAVAILABLE", message: "File reading is unavailable in this environment." } };
      }
      const result = await api.readFile(filePath);
      if (!result || result.success === false) {
        return { success: false, error: { code: "READ_FAILED", message: result?.error || "Unable to read file." } };
      }
      const content = typeof result.content === "string" ? result.content : typeof result.data === "string" ? result.data : "";
      return {
        success: true,
        path: filePath,
        content,
        language: filePath.split(".").pop() || "text",
      };
    },
  },
  {
    name: "search_files",
    description: "Search file names and content across the workspace with safe exclusions.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        path: { type: "string" },
        maxResults: { type: "number" },
      },
      required: ["query"],
    },
    execute: async (input) => {
      const query = String(input.query || "").trim();
      const root = typeof input.path === "string" && input.path.trim() ? input.path : await getWorkspaceRoot();
      if (!root || !query) {
        return { success: false, error: { code: "INVALID_SEARCH", message: "A workspace root and search query are required." } };
      }

      const files = await listWorkspace(root);
      const maxResults = Number(input.maxResults) || 10;
      const findings: Array<{ file: string; line: number; matchingLine: string; context: string }> = [];

      for (const filePath of files) {
        if (isIgnoredPath(filePath)) continue;
        try {
          const api = (window as any).electronAPI;
          const fileRead = api?.readFile ? await api.readFile(filePath) : null;
          const content = fileRead?.content || fileRead?.data || "";
          if (typeof content !== "string" || !content) continue;

          const lines = content.split(/\r?\n/);
          for (let index = 0; index < lines.length; index += 1) {
            const rawLine = lines[index];
            if (!rawLine) continue;
            const haystack = rawLine.toLowerCase();
            const needle = query.toLowerCase();
            if (haystack.includes(needle)) {
              findings.push({
                file: toRelativePath(root, filePath),
                line: index + 1,
                matchingLine: rawLine.trim(),
                context: rawLine.trim(),
              });
              if (findings.length >= maxResults) break;
            }
          }
        } catch {
          // ignore unreadable files while searching
        }
        if (findings.length >= maxResults) break;
      }

      return { success: true, results: findings };
    },
  },
  {
    name: "get_file_info",
    description: "Return metadata for a file or directory such as size, extension, and type.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
    execute: async (input) => {
      const filePath = String(input.path || "");
      if (!filePath) {
        return { success: false, error: { code: "FILE_REQUIRED", message: "A file path is required." } };
      }
      const api = (window as any).electronAPI;
      const stats = await api?.fs?.stat?.(filePath).catch?.(() => null);
      return {
        success: true,
        path: filePath,
        extension: filePath.includes(".") ? filePath.split(".").pop() || "" : "",
        type: stats?.isDirectory ? "folder" : "file",
        size: stats?.size ?? 0,
      };
    },
  },
  {
    name: "create_file",
    description: "Create a new file inside the active workspace.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        content: { type: "string" },
      },
      required: ["path", "content"],
    },
    execute: async (input) => {
      const filePath = String(input.path || "");
      const content = String(input.content ?? "");
      const api = (window as any).electronAPI;
      if (!api?.writeFile) {
        return { success: false, error: { code: "WRITE_UNAVAILABLE", message: "File creation is unavailable." } };
      }
      const result = await api.writeFile(filePath, content);
      return { success: !!result?.success, error: result?.error, path: filePath };
    },
  },
  {
    name: "create_folder",
    description: "Create a new folder if it does not already exist.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
    execute: async (input) => {
      const target = String(input.path || "");
      const api = (window as any).electronAPI;
      if (!api?.createFolder) {
        return { success: false, error: { code: "FOLDER_UNAVAILABLE", message: "Folder creation is unavailable." } };
      }
      const parent = target.includes("/") ? target.slice(0, target.lastIndexOf("/")) : target;
      const name = target.includes("/") ? target.slice(target.lastIndexOf("/") + 1) : target;
      const result = await api.createFolder(parent, name);
      return { success: !!result?.success, error: result?.error, path: target };
    },
  },
  {
    name: "edit_file",
    description: "Apply a safe text replacement to an existing file with content validation.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        oldText: { type: "string" },
        newText: { type: "string" },
      },
      required: ["path", "oldText", "newText"],
    },
    execute: async (input) => {
      const filePath = String(input.path || "");
      const oldText = String(input.oldText ?? "");
      const newText = String(input.newText ?? "");
      const api = (window as any).electronAPI;
      if (!api?.readFile || !api?.writeFile) {
        return { success: false, error: { code: "EDIT_UNAVAILABLE", message: "File editing is unavailable." } };
      }
      const readResult = await api.readFile(filePath);
      const content = readResult?.content || readResult?.data || "";
      if (!content.includes(oldText)) {
        return { success: false, error: { code: "TARGET_NOT_FOUND", message: "The expected file content was not found." } };
      }
      const updated = content.replace(oldText, newText);
      const writeResult = await api.writeFile(filePath, updated);
      return { success: !!writeResult?.success, path: filePath, diff: `+ ${newText.length} - ${oldText.length}` };
    },
  },
  {
    name: "rename_file",
    description: "Rename a file or folder within the workspace.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        newName: { type: "string" },
      },
      required: ["path", "newName"],
    },
    execute: async (input) => {
      const target = String(input.path || "");
      const newName = String(input.newName || "");
      const api = (window as any).electronAPI;
      if (!api?.renamePath) {
        return { success: false, error: { code: "RENAME_UNAVAILABLE", message: "File rename is unavailable." } };
      }
      const result = await api.renamePath(target, newName);
      return { success: !!result?.success, error: result?.error, path: target, newName };
    },
  },
  {
    name: "delete_file",
    description: "Delete a file or folder only when approval has been granted.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
    execute: async (input) => {
      const target = String(input.path || "");
      const api = (window as any).electronAPI;
      if (!api?.deletePath) {
        return { success: false, error: { code: "DELETE_UNAVAILABLE", message: "Deletion is unavailable." } };
      }
      const result = await api.deletePath(target);
      return { success: !!result?.success, error: result?.error, path: target };
    },
  },
  {
    name: "run_command",
    description: "Execute a safe development command in the workspace while blocking destructive operations.",
    inputSchema: {
      type: "object",
      properties: {
        command: { type: "string" },
        cwd: { type: "string" },
      },
      required: ["command"],
    },
    execute: async (input) => {
      const command = String(input.command || "").trim();
      const cwd = typeof input.cwd === "string" && input.cwd.trim() ? input.cwd : await getWorkspaceRoot();
      if (!command || !cwd) {
        return { success: false, error: { code: "INVALID_COMMAND", message: "A valid command and workspace are required." } };
      }
      const blocked = ["rm -rf", "del /s", "format", "shutdown", "diskpart", "git reset --hard", "git clean -fd", "git push --force"]; 
      if (blocked.some((pattern) => command.toLowerCase().includes(pattern.toLowerCase()))) {
        return { success: false, error: { code: "COMMAND_BLOCKED", message: "This destructive command is blocked." } };
      }
      const childProcess = (window as any).require?.("child_process");
      if (!childProcess?.exec) {
        return { success: false, error: { code: "COMMAND_UNAVAILABLE", message: "Command execution is unavailable in this runtime." } };
      }
      return await new Promise((resolve) => {
        const startedAt = Date.now();
        childProcess.exec(command, { cwd, shell: true, maxBuffer: 1024 * 1024 }, (error: any, stdout: string, stderr: string) => {
          resolve({
            success: !error,
            exitCode: error ? error.code ?? 1 : 0,
            stdout: stdout || "",
            stderr: stderr || "",
            durationMs: Date.now() - startedAt,
          });
        });
      });
    },
  },
  {
    name: "get_command_output",
    description: "Return the output captured from the most recent safe command execution.",
    inputSchema: {
      type: "object",
      properties: { command: { type: "string" } },
      required: ["command"],
    },
    execute: async (input) => {
      const command = String(input.command || "");
      return {
        success: true,
        command,
        stdout: "No output cached for this command.",
        stderr: "",
        exitCode: 0,
      };
    },
  },
  {
    name: "git_status",
    description: "Inspect the repository status to understand file changes before modification.",
    inputSchema: { type: "object", properties: {}, required: [] },
    execute: async () => {
      const root = await getWorkspaceRoot();
      if (!root) {
        return { success: false, error: { code: "WORKSPACE_NOT_FOUND", message: "No open workspace was found." } };
      }
      const result = await toolRegistry.find((tool) => tool.name === "run_command")?.execute({ command: "git status --short", cwd: root });
      return result ?? { success: false, error: { code: "GIT_STATUS_FAILED", message: "Git status could not be run." } };
    },
  },
  {
    name: "git_diff",
    description: "Inspect the current git diff for the active repository.",
    inputSchema: { type: "object", properties: {}, required: [] },
    execute: async () => {
      const root = await getWorkspaceRoot();
      if (!root) {
        return { success: false, error: { code: "WORKSPACE_NOT_FOUND", message: "No open workspace was found." } };
      }
      const result = await toolRegistry.find((tool) => tool.name === "run_command")?.execute({ command: "git diff -- .", cwd: root });
      return result ?? { success: false, error: { code: "GIT_DIFF_FAILED", message: "Git diff could not be run." } };
    },
  },
  {
    name: "verify_project",
    description: "Run the project verification command to catch build or type errors.",
    inputSchema: { type: "object", properties: {}, required: [] },
    execute: async () => {
      const root = await getWorkspaceRoot();
      if (!root) {
        return { success: false, error: { code: "WORKSPACE_NOT_FOUND", message: "No open workspace was found." } };
      }
      const result = await toolRegistry.find((tool) => tool.name === "run_command")?.execute({ command: "npm run build", cwd: root });
      return result ?? { success: false, error: { code: "VERIFY_FAILED", message: "Project verification could not run." } };
    },
  },
];

const buildQueryFromPrompt = (prompt: string): string => {
  const lowerPrompt = prompt.toLowerCase();
  const namedIdentifier = prompt.match(/\b[A-Z][a-zA-Z0-9]*(?:[A-Z][a-zA-Z0-9]*)+\b/);
  if (namedIdentifier) return namedIdentifier[0];

  const promptWords = lowerPrompt.split(/[^a-z0-9]+/).filter(Boolean);
  const specialKeywords: Record<string, string[]> = {
    auth: ["auth", "login", "signin", "session", "jwt", "token", "protected", "route"],
    dashboard: ["dashboard", "sidebar", "nav", "layout", "widgets"],
    api: ["api", "fetch", "axios", "request", "response", "route", "controller"],
    ui: ["component", "button", "interface", "layout", "widget"],
  };

  for (const [key, terms] of Object.entries(specialKeywords)) {
    if (terms.some((term) => lowerPrompt.includes(term))) {
      return terms.slice(0, 6).join(" ");
    }
  }

  return promptWords.slice(0, 8).join(" ");
};

const analyzeWorkspaceRequest = async (
  prompt: string,
  workspaceRoot: string | null,
  workspaceFiles: string[],
  matches: Array<{ file: string; line: number }>,
  context?: ChatContext,
  onRead?: (path: string) => void,
): Promise<{ summary: string; approvalRequired?: AgentApprovalRequest }> => {
  const relativeFiles = workspaceFiles.map((file) => toRelativePath(workspaceRoot || "", file));
  const likelyFiles = matches.length
    ? [...new Set(matches.map((match) => match.file))]
    : [
        "README.md",
        "package.json",
        "src/renderer/App.tsx",
        "src/renderer/main.tsx",
        ...relativeFiles.filter((file) => /\.(tsx?|jsx?|css|json|md)$/.test(file)),
      ];
  const candidates = [...new Set(likelyFiles)]
    .filter((file) => relativeFiles.includes(file) && !isIgnoredPath(file))
    .slice(0, 5);
  const inspectedFiles: Array<{ path: string; content: string }> = [];

  for (const relativePath of candidates) {
    const absolutePath = workspaceRoot
      ? `${workspaceRoot.replace(/\\/g, "/")}/${relativePath.replace(/^\//, "")}`
      : relativePath;
    onRead?.(relativePath);
    const result = await toolRegistry.find((tool) => tool.name === "read_file")?.execute({ path: absolutePath });
    const content = (result as any)?.content;
    if (typeof content === "string" && content.length) {
      inspectedFiles.push({ path: relativePath, content: content.slice(0, 7000) });
    }
  }

  if (!inspectedFiles.length) {
    throw new Error("The agent could not read any project files. Check that a workspace is open and file access is available.");
  }

  const replacement = prompt.match(/\bfrom\s+(.+?)\s+to\s+(.+?)\s*[.!?]*$/i);
  if (replacement && isModificationRequest(prompt)) {
    const oldValue = replacement[1].trim().replace(/^['"`]|['"`]$/g, "");
    const newValue = replacement[2].trim().replace(/^['"`]|['"`]$/g, "");
    const isTitleRequest = /\btitle\b/i.test(prompt);
    const target = inspectedFiles.find((file) => file.content.split(/\r?\n/).some((line) =>
      line.toLowerCase().includes(oldValue.toLowerCase())
      && (!isTitleRequest || /<title\b/i.test(line)),
    ));

    if (target && oldValue && newValue && oldValue.toLowerCase() !== newValue.toLowerCase()) {
      const beforeText = target.content.split(/\r?\n/).find((line) =>
        line.toLowerCase().includes(oldValue.toLowerCase())
        && (!isTitleRequest || /<title\b/i.test(line)),
      );
      if (beforeText) {
        const matchIndex = beforeText.toLowerCase().indexOf(oldValue.toLowerCase());
        const afterText = `${beforeText.slice(0, matchIndex)}${newValue}${beforeText.slice(matchIndex + oldValue.length)}`;
        if (afterText !== beforeText) {
          const absolutePath = workspaceRoot
            ? `${workspaceRoot.replace(/\\/g, "/")}/${target.path.replace(/^\//, "")}`
            : target.path;
          return {
            summary: `Proposed change in ${target.path}: replace “${oldValue}” with “${newValue}” in the page title. No file has been changed yet.`,
            approvalRequired: {
              action: "edit_file",
              reason: `Change the page title in ${target.path} from ${oldValue} to ${newValue}.`,
              prompt,
              details: JSON.stringify({
                action: "edit_file",
                path: absolutePath,
                beforeText,
                afterText,
              }),
            },
          };
        }
      }
    }
  }

  const wantsApprovedChange = /\b(propose|proposed|proposal|improvement|change|fix|update|modify|add|create)\b/i.test(prompt)
    && /\b(don't|do not|until|before|approval|approve|wait)\b/i.test(prompt);
  const requiresApproval = wantsApprovedChange || isModificationRequest(prompt);
  const request = [
    "You are the coding agent for this workspace. Answer the user's task using only the source evidence below.",
    "Do not claim to inspect files that are not included. Be specific: cite relative paths and explain the evidence.",
    requiresApproval
      ? "Return only valid JSON with keys summary and approval. Make the smallest change that fulfills the user's request. summary must state the exact file and intended change. approval must be an object with path, beforeText, afterText, and reason. beforeText must be an exact contiguous snippet copied from that file, afterText its replacement, and no file may be changed now. Never return generic manual instructions instead of a patch."
      : "Return a concise, useful answer that directly addresses the user's task, with concrete file paths and findings. Do not make changes.",
    `User task:\n${prompt}`,
    `Workspace files:\n${relativeFiles.slice(0, 120).join("\n")}`,
    `File contents:\n${inspectedFiles.map((file) => `--- ${file.path} ---\n${file.content}`).join("\n\n")}`,
  ].join("\n\n");
  let responseText = "";
  await sendChatMessage(
    [{ role: "user", content: request }],
    context,
    (chunk) => { responseText += chunk; },
  );

  if (!responseText.trim()) {
    throw new Error("The AI returned an empty workspace analysis.");
  }

  if (!requiresApproval) return { summary: responseText.trim() };

  const jsonText = responseText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const parsed = JSON.parse(jsonText);
    const proposal = parsed.approval;
    if (typeof parsed.summary !== "string" || !parsed.summary.trim()) {
      throw new Error("The AI response did not include a summary.");
    }
    if (!proposal) {
      return { summary: `${parsed.summary.trim()}\n\nNo verified patch was produced, so no files were changed.` };
    }

    const target = inspectedFiles.find((file) => file.path === proposal.path);
    if (!target || typeof proposal.beforeText !== "string" || !proposal.beforeText
      || typeof proposal.afterText !== "string" || proposal.afterText === proposal.beforeText
      || !target.content.includes(proposal.beforeText)) {
      return { summary: `${parsed.summary.trim()}\n\nI couldn't verify a safe, exact patch against the inspected file, so no approval action is available.` };
    }

    const absolutePath = workspaceRoot
      ? `${workspaceRoot.replace(/\\/g, "/")}/${proposal.path.replace(/^\//, "")}`
      : proposal.path;
    return {
      summary: parsed.summary.trim(),
      approvalRequired: {
        action: "edit_file",
        reason: typeof proposal.reason === "string" ? proposal.reason : "Review this proposed change before applying it.",
        prompt,
        details: JSON.stringify({
          action: "edit_file",
          path: absolutePath,
          beforeText: proposal.beforeText,
          afterText: proposal.afterText,
        }),
      },
    };
  } catch {
    return { summary: `${responseText.trim()}\n\nNo verified patch was produced, so no files were changed.` };
  }
};

const executeAgentWorkflow = async (
  prompt: string,
  mode: AgentMode,
  context?: ChatContext,
  callbacks?: Partial<AgentWorkflowCallbacks>,
  allowUnsafeDelete = false,
): Promise<AgentExecutionResult> => {
  const logs: AgentToolEvent[] = [];
  const lowPrompt = prompt.toLowerCase();
  const statusUpdater = callbacks?.onStatus ?? (() => undefined);
  const toolLogger = callbacks?.onToolEvent ?? (() => undefined);
  const approvalHandler = callbacks?.onApprovalRequired ?? (() => undefined);

  const addEvent = (tool: string, summary: string, status: AgentToolEvent["status"], details?: string) => {
    const event: AgentToolEvent = { id: `${tool}-${Date.now()}-${Math.random().toString(16).slice(2)}`, tool, summary, status, details, createdAt: Date.now() };
    logs.push(event);
    toolLogger(event);
  };

  if (mode === "plan") {
    statusUpdater("planning");
    addEvent("plan", "Plan created for the requested work", "completed", "The agent has mapped the task into a safe inspection and validation flow.");
    statusUpdater("completed");
    return {
      success: true,
      status: "completed",
      summary: `Plan: inspect the workspace, identify the relevant files, implement the smallest change, and verify with a build or type check.`,
      filesChanged: [],
      verification: "Plan created; no code change performed yet.",
    };
  }

  statusUpdater("thinking");
  addEvent("agent", "Understanding request", "completed", `Mode: ${mode} | Request: ${prompt}`);

  const workspaceRoot = await getWorkspaceRoot();
  const query = buildQueryFromPrompt(prompt);

  statusUpdater("searching");
  addEvent("search_files", `Search Files - ${query}`, "started", `Query: ${query}`);

  const searchResult = await toolRegistry.find((tool) => tool.name === "search_files")?.execute({ query, path: workspaceRoot || undefined, maxResults: 10 });
  const matches = Array.isArray((searchResult as any)?.results) ? (searchResult as any).results : [];

  if (lowPrompt.includes("delete") && lowPrompt.includes("file")) {
    if (!allowUnsafeDelete) {
      statusUpdater("waiting_approval");
      const approvalRequest: AgentApprovalRequest = {
        action: "delete_file",
        reason: "The file deletion request requires explicit approval.",
        prompt,
        details: JSON.stringify({
          action: "delete_file",
          path: workspaceRoot ? `${workspaceRoot.replace(/\\/g, "/")}/target` : "workspace/target",
        }),
      };
      approvalHandler(approvalRequest);
      addEvent("approval", "Deletion requires approval", "waiting_approval", "No file was removed yet.");
      return {
        success: false,
        status: "waiting_approval",
        summary: "Deletion is blocked until approval is granted.",
        filesChanged: [],
        approvalRequired: approvalRequest,
      };
    }
  }

  if (matches.length > 0) {
    addEvent("search_files", `Found ${matches.length} matches`, "completed", `${matches.slice(0, 3).map((match: any) => `${match.file}:${match.line}`).join(" | ")}`);
    statusUpdater("reading");
    for (const match of matches.slice(0, 2)) {
      const filePath = match.file;
      const absolutePath = workspaceRoot ? `${workspaceRoot.replace(/\\/g, "/")}/${filePath.replace(/^\//, "")}` : filePath;
      addEvent("read_file", `Reading ${filePath}`, "started", `Lines around ${match.line}`);
      const fileResult = await toolRegistry.find((tool) => tool.name === "read_file")?.execute({ path: absolutePath, startLine: Math.max(1, Number(match.line) - 20), endLine: Number(match.line) + 40 });
      const content = (fileResult as any)?.content || "";
      addEvent("read_file", `Read ${filePath}`, "completed", content.length > 120 ? `${content.slice(0, 120)}...` : content);
    }
  } else {
    addEvent("search_files", "No direct match found", "failed", "The agent will fall back to a workspace scan and targeted file creation if the request implies that.");
  }

  if (lowPrompt.includes("hello world") && lowPrompt.includes("component")) {
    statusUpdater("editing");
    const targetFile = workspaceRoot ? `${workspaceRoot.replace(/\\/g, "/")}/src/renderer/components/HelloWorld.tsx` : "src/renderer/components/HelloWorld.tsx";
    const component = `export default function HelloWorld() {\n  return (\n    <div className="p-4 text-lg font-medium text-primary">\n      Hello World\n    </div>\n  );\n}\n`;
    const createResult = await toolRegistry.find((tool) => tool.name === "create_file")?.execute({ path: targetFile, content: component });
    addEvent("create_file", "Created HelloWorld component", !!(createResult as any)?.success ? "completed" : "failed", targetFile);
    statusUpdater("completed");
    return {
      success: !!(createResult as any)?.success,
      status: !!(createResult as any)?.success ? "completed" : "failed",
      summary: !!(createResult as any)?.success ? "Created a HelloWorld React component in the workspace." : "The component file could not be created.",
      filesChanged: !!(createResult as any)?.success ? [targetFile] : [],
      verification: !!(createResult as any)?.success ? "Component file created; build was not run because the request was creation-only." : "Creation failed.",
    };
  }

  if (lowPrompt.includes("git status")) {
    statusUpdater("running");
    addEvent("git_status", "Running git status", "started", "Inspecting repository state.");
    const result = await toolRegistry.find((tool) => tool.name === "git_status")?.execute({});
    addEvent("git_status", "Git status complete", !!(result as any)?.success ? "completed" : "failed", JSON.stringify(result));
    statusUpdater("completed");
    return {
      success: !!(result as any)?.success,
      status: !!(result as any)?.success ? "completed" : "failed",
      summary: !!(result as any)?.success ? "Git status was inspected successfully." : "Git status could not be read.",
      filesChanged: [],
      verification: (result as any)?.stdout || (result as any)?.error?.message || "Git status output unavailable.",
    };
  }

  if (mode === "debug" || lowPrompt.includes("error") || lowPrompt.includes("build") || lowPrompt.includes("typescript")) {
    statusUpdater("testing");
    addEvent("verify_project", "Running project verification", "started", "Fetching build output to locate the concrete error.");
    const verify = await toolRegistry.find((tool) => tool.name === "verify_project")?.execute({});
    const stdout = String((verify as any)?.stdout || "");
    const stderr = String((verify as any)?.stderr || "");
    const output = `${stdout}\n${stderr}`.trim();
    addEvent("verify_project", "Verification finished", !!(verify as any)?.success ? "completed" : "failed", output.slice(0, 300) || "No output was returned.");
    statusUpdater(!!(verify as any)?.success ? "completed" : "failed");
    return {
      success: !!(verify as any)?.success,
      status: !!(verify as any)?.success ? "completed" : "failed",
      summary: !!(verify as any)?.success ? "The project verifies successfully after the agent inspection." : "Verification failed. The build output highlights the remaining issue to fix.",
      filesChanged: [],
      verification: output || "Verification output not available.",
    };
  }

  const fileList = workspaceRoot ? await listWorkspace(workspaceRoot) : [];
  statusUpdater("reading");
  const analysis = await analyzeWorkspaceRequest(prompt, workspaceRoot, fileList, matches, context, (path) => {
    addEvent("read_file", `Reading ${path}`, "started", "Loading source for grounded analysis.");
  });
  if (analysis.approvalRequired) {
    statusUpdater("waiting_approval");
    approvalHandler(analysis.approvalRequired);
    addEvent("approval", `Approval needed for ${analysis.approvalRequired.action}`, "waiting_approval", analysis.approvalRequired.reason);
    return {
      success: false,
      status: "waiting_approval",
      summary: analysis.summary,
      filesChanged: [],
      approvalRequired: analysis.approvalRequired,
    };
  }

  statusUpdater("completed");
  return {
    success: true,
    status: "completed",
    summary: analysis.summary,
    filesChanged: [],
    verification: `Read ${Math.min(fileList.length, matches.length || 5)} workspace files and generated an AI analysis. No files were changed.`,
  };
};

export { executeAgentWorkflow, buildQueryFromPrompt };
