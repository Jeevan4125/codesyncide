// src/modules/ai-assistant/components/AISidebar.tsx

import React, { useRef, useEffect, useState, useCallback } from "react";
import {
  Sparkles,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Zap,
  Code,
  Bug,
  Rocket,
  BookOpen,
  Wand2,
  Download,
  Upload,
  FileCode,
  Terminal,
  MessageSquare,
  Clock,
  ThumbsDown,
  X,
  GripVertical,
  ChevronDown,
  ChevronRight,
  User,
  Bot,
  Send,
} from "lucide-react";
import { useAI } from "../context/AIContext";
import { ChatContext } from "../types";
import { isModificationRequest } from "../services/agentService";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import LoadingIndicator from "../../../components/LoadingIndicator";

const AGENT_MODES = [
  { id: "ask", label: "Ask" },
  { id: "agent", label: "Agent" },
  { id: "plan", label: "Plan" },
  { id: "debug", label: "Debug" },
  { id: "review", label: "Review" },
  { id: "fix", label: "Fix" },
] as const;

interface AISidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  context?: ChatContext;
  isGuest?: boolean;
  isCollapsed?: boolean;
}

// Quick action buttons
const QUICK_ACTIONS = [
  {
    id: "explain",
    icon: BookOpen,
    label: "Explain Code",
    prompt: "Can you explain this code in detail?",
    color: "text-blue-400",
  },
  {
    id: "fix",
    icon: Bug,
    label: "Fix Bug",
    prompt: "Can you help me fix the bug in this code?",
    color: "text-red-400",
  },
  {
    id: "optimize",
    icon: Rocket,
    label: "Optimize",
    prompt: "Can you optimize this code for better performance?",
    color: "text-purple-400",
  },
  {
    id: "generate",
    icon: Wand2,
    label: "Generate",
    prompt: "Can you generate code for the following requirement:",
    color: "text-green-400",
  },
  {
    id: "document",
    icon: FileCode,
    label: "Document",
    prompt: "Can you write documentation for this code?",
    color: "text-yellow-400",
  },
  {
    id: "debug",
    icon: Bug,
    label: "Debug",
    prompt: "Can you help me debug this code?",
    color: "text-orange-400",
  },
];

const MIN_WIDTH = 280;
const MAX_WIDTH = 600;
const DEFAULT_WIDTH = 340;

const AISidebar: React.FC<AISidebarProps> = ({
  isOpen,
  onToggle,
  context = {},
  isGuest = false,
  isCollapsed = false,
}) => {
  const {
    messages,
    isGenerating,
    sendMessage,
    runAgentTask,
    agentMode,
    setAgentMode,
    agentStatus,
    toolActivity,
    agentHistory,
    approvalRequired,
    lastApprovedAction,
    lastApprovedActionMeta,
    approvePendingAction,
    rejectPendingAction,
    undoLastApprovedAction,
    regenerateLastMessage,
    clearChat,
    setContext,
    exportChat,
    importChat,
    getMessageCount,
    getTokenCount,
  } = useAI();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [inputValue, setInputValue] = useState("");
  useEffect(() => {
    if (context) {
      setContext(context);
    }
  }, [context, setContext]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const handleRegenerate = (index: number) => {
    regenerateLastMessage();
  };

  const handleQuickAction = (prompt: string, actionLabel: string) => {
    let fullPrompt = prompt;

    if (context.selectedCode) {
      fullPrompt = `${prompt}\n\nHere is the code:\n\`\`\`${context.language || ""}\n${context.selectedCode}\n\`\`\``;
    } else if (context.fileName) {
      fullPrompt = `${prompt}\n\nFile: ${context.fileName} (${context.language || "unknown language"})`;
    }

    if (agentMode === "ask" && !isModificationRequest(fullPrompt)) {
      sendMessage(fullPrompt);
      return;
    }

    runAgentTask(fullPrompt, context, agentMode === "ask" ? "agent" : agentMode);
  };

  const handleReportIssue = () => {
    console.warn("AI Assistant issue reported by user", {
      messageCount: getMessageCount(),
      timestamp: new Date().toISOString(),
    });
  };

  const handleCopyAll = async () => {
    const allMessages = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => `${m.role === "user" ? "👤 User" : "🤖 AI"}: ${m.content}`)
      .join("\n\n---\n\n");

    await navigator.clipboard.writeText(allMessages);
    setCopiedMessageId("all");
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  const handleExportChat = () => {
    try {
      const data = exportChat();
      const blob = new Blob([data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ai-chat-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to export chat:", error);
    }
  };

  const handleImportChat = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        importChat(content);
        event.target.value = "";
      } catch (error) {
        console.error("Failed to import chat:", error);
        alert("Invalid chat file format.");
      }
    };
    reader.readAsText(file);
  };

  // ===== VS CODE STYLE RESIZE HANDLER =====
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
    document.body.style.pointerEvents = 'none';
  }, []);

  const handleResizeMove = useCallback((e: MouseEvent) => {
    if (!isResizing) return;
    const newWidth = window.innerWidth - e.clientX;
    const clampedWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, newWidth));
    setSidebarWidth(clampedWidth);
  }, [isResizing]);

  const handleResizeEnd = useCallback(() => {
    setIsResizing(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    document.body.style.pointerEvents = '';
  }, []);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', handleResizeMove);
      window.addEventListener('mouseup', handleResizeEnd);
      return () => {
        window.removeEventListener('mousemove', handleResizeMove);
        window.removeEventListener('mouseup', handleResizeEnd);
      };
    }
  }, [isResizing, handleResizeMove, handleResizeEnd]);

  const messageCount = getMessageCount();

  if (isCollapsed) {
    return null;
  }

  return (
    <div
      className="flex flex-col h-full transition-none flex-shrink-0 relative"
      style={{
        backgroundColor: "var(--vsc-side-bar-background)",
        color: "var(--vsc-foreground)",
        borderRadius: "8px",
        border: "1px solid var(--vsc-side-bar-border)",
        overflow: "hidden",
        boxShadow: "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)",
        margin: "4px",
        width: `${sidebarWidth}px`,
        // ✅ FIX: these three lines stop the sidebar (and its siblings, like the
        // editor panel) from growing/shifting upward when new messages or a
        // taller textarea change the content height inside.
        height: "calc(100% - 8px)",
        maxHeight: "calc(100% - 8px)",
        minHeight: 0,
        transition: isResizing ? 'none' : 'width 0.15s ease-out',
      }}
    >
      {/* VS Code Style Resize Handle - Left border */}
      <div
        className="absolute left-0 top-0 bottom-0 z-50"
        style={{
          width: "4px",
          marginLeft: "-2px",
          cursor: "ew-resize",
          backgroundColor: isResizing ? "var(--vsc-accent-color, #007acc)" : "transparent",
          transition: isResizing ? 'none' : 'background-color 0.15s ease',
        }}
        onMouseDown={handleResizeStart}
        onMouseEnter={(e) => {
          if (!isResizing) {
            e.currentTarget.style.backgroundColor = "var(--vsc-accent-color, #007acc)";
            e.currentTarget.style.opacity = "0.4";
          }
        }}
        onMouseLeave={(e) => {
          if (!isResizing) {
            e.currentTarget.style.backgroundColor = "transparent";
            e.currentTarget.style.opacity = "1";
          }
        }}
      />

      {/* Header - Matching FileExplorer header style */}
      <div
        className="flex items-center justify-between px-4 py-2 flex-shrink-0"
        style={{
          borderBottom: "1px solid var(--vsc-side-bar-border)",
          backgroundColor: "var(--vsc-side-bar-background)",
        }}
      >
        <div className="flex items-center gap-2">
          <Sparkles size={13} style={{ color: "var(--vsc-description-foreground)" }} />
          <span
            className="text-[11px] font-semibold tracking-wide uppercase"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            AI Assistant
          </span>
          {isGuest && (
            <span
              className="px-1.5 py-0.5 text-[7px] rounded-full font-medium"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                color: "var(--vsc-description-foreground)",
              }}
            >
              Guest
            </span>
          )}
          {messageCount > 0 && (
            <span
              className="px-1.5 py-0.5 text-[7px] rounded-full font-medium"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.05)",
                color: "var(--vsc-description-foreground)",
              }}
            >
              {messageCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleExportChat}
            className="p-1 rounded transition-colors duration-150"
            style={{
              color: "var(--vsc-description-foreground)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            title="Export chat"
          >
            <Download size={13} />
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-1 rounded transition-colors duration-150"
            style={{
              color: "var(--vsc-description-foreground)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            title="Import chat"
          >
            <Upload size={13} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportChat}
          />
          {messageCount > 0 && (
            <button
              onClick={handleCopyAll}
              className="p-1 rounded transition-colors duration-150"
              style={{
                color: "var(--vsc-description-foreground)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
              title="Copy all messages"
            >
              {copiedMessageId === "all" ? (
                <Check size={12} style={{ color: "var(--vsc-testing-iconPassed, #4ec9b0)" }} />
              ) : (
                <Copy size={12} />
              )}
            </button>
          )}
          <button
            onClick={handleReportIssue}
            className="p-1 rounded transition-colors duration-150"
            style={{
              color: "var(--vsc-description-foreground)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            title="Report a problem"
          >
            <ThumbsDown size={12} />
          </button>
          <button
            onClick={clearChat}
            className="p-1 rounded transition-colors duration-150"
            style={{
              color: "var(--vsc-description-foreground)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            title="Clear chat"
          >
            <Trash2 size={12} />
          </button>
          <button
            onClick={onToggle}
            className="p-1 rounded transition-colors duration-150"
            style={{
              color: "var(--vsc-description-foreground)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            title="Close AI Assistant"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Messages area - fixed height with flex:1 */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Welcome Message */}
        {messageCount === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center mb-4"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.05)",
                border: "1px solid var(--vsc-side-bar-border)",
              }}
            >
              <Sparkles size={28} style={{ color: "var(--vsc-foreground)" }} />
            </div>
            <h3
              className="text-sm font-medium mb-2"
              style={{ color: "var(--vsc-foreground)" }}
            >
              Hello! I'm your AI coding assistant.
            </h3>
            <p
              className="text-xs max-w-[240px] leading-relaxed"
              style={{ color: "var(--vsc-description-foreground)" }}
            >
              I can help you with code explanation, debugging, optimization, and more. What can I help you with today?
            </p>
          </div>
        )}

        {/* Quick Actions - Only show when no messages */}
        {messageCount === 0 && (
          <div
            className="px-3 py-2 flex-shrink-0"
            style={{
              borderTop: "1px solid var(--vsc-side-bar-border)",
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <p
                className="text-[8px] uppercase tracking-wider"
                style={{ color: "var(--vsc-description-foreground)" }}
              >
                C2X Agent
              </p>
              <div className="flex flex-wrap gap-1 justify-end">
                {AGENT_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setAgentMode(mode.id)}
                    className={`px-1.5 py-0.5 rounded border text-[8px] uppercase tracking-wide transition-colors ${
                      agentMode === mode.id
                        ? "border-primary/50 bg-primary/20 text-primary"
                        : "border-border bg-btn-hover text-secondary"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-2 px-1.5 py-1 rounded border border-border bg-btn-hover/50 text-[9px] text-secondary">
              <span className="font-medium text-primary">Status:</span> {agentStatus}
            </div>

            {toolActivity.length > 0 && (
              <div className="space-y-1 pb-2">
                {toolActivity.slice(0, 4).map((event) => (
                  <div key={event.id} className="rounded border border-border/70 bg-card/40 p-1.5">
                    <div className="flex items-center justify-between gap-2 text-[9px] text-secondary">
                      <span className="font-medium text-primary">{event.tool}</span>
                      <span className="uppercase">{event.status}</span>
                    </div>
                    <div className="mt-1 text-[9px] text-secondary/90">{event.summary}</div>
                  </div>
                ))}
              </div>
            )}

            {agentHistory.length > 0 && (
              <div className="mb-2">
                <div className="mb-1 text-[8px] uppercase tracking-wide text-secondary">Previous Agent Tasks</div>
                <div className="space-y-1">
                  {agentHistory.slice(0, 3).map((task) => (
                    <div key={task.id} className="rounded border border-border/70 bg-card/40 p-1.5 text-[8px] text-secondary/90">
                      <div className="font-medium text-primary">{task.title}</div>
                      <div className="mt-0.5">{task.summary}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {approvalRequired && (
              <div className="mb-2 rounded border border-yellow-500/40 bg-yellow-500/10 p-2 text-[9px] text-yellow-100">
                <div className="font-medium">Approval required</div>
                <div className="mt-1">{approvalRequired.reason}</div>
                <div className="mt-2 flex gap-2">
                  <button onClick={approvePendingAction} className="px-2 py-1 rounded bg-green-500/20 border border-green-500/50">Allow</button>
                  <button onClick={rejectPendingAction} className="px-2 py-1 rounded bg-red-500/20 border border-red-500/50">Reject</button>
                </div>
              </div>
            )}

            {lastApprovedAction && (
              <div className="mb-2 rounded border border-violet-500/40 bg-violet-500/10 p-2 text-[9px] text-violet-100">
                <div className="font-medium">Last approved action</div>
                <div className="mt-1">{lastApprovedAction}</div>
                <div className="mt-2">
                  <button onClick={undoLastApprovedAction} className="px-2 py-1 rounded bg-violet-500/20 border border-violet-500/50">Undo</button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    onClick={() => handleQuickAction(action.prompt, action.label)}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md ${action.color} text-[9px] transition-all duration-150`}
                    style={{
                      backgroundColor: "rgba(255, 255, 255, 0.04)",
                      border: "1px solid var(--vsc-side-bar-border)",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.08)";
                      e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.15)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.04)";
                      e.currentTarget.style.borderColor = "var(--vsc-side-bar-border)";
                    }}
                  >
                    <Icon size={10} />
                    {action.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Messages - scrollable area */}
        {messageCount > 0 && (
          <div
            className="flex-1 overflow-y-auto p-3 space-y-3"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: "var(--vsc-scrollbarSlider-background, #424242) transparent",
              minHeight: 0, // ✅ ensures this scroll region never forces the parent to grow
            }}
          >
            {messages.map((msg, index) => {
              const isUser = msg.role === "user";
              const isLastAssistant = msg.role === "assistant" && index === messages.length - 1;

              return (
                <div key={msg.id} className="flex flex-col gap-0.5">
                  {/* Message header with avatar and name */}
                  <div className="flex items-center gap-2">
                    <div
                      className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: isUser ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.05)",
                        border: "1px solid var(--vsc-side-bar-border)",
                      }}
                    >
                      {isUser ? (
                        <User size={10} style={{ color: "var(--vsc-foreground)" }} />
                      ) : (
                        <Bot size={10} style={{ color: "var(--vsc-foreground)" }} />
                      )}
                    </div>
                    <span
                      className="text-[10px] font-medium"
                      style={{ color: "var(--vsc-foreground)" }}
                    >
                      {isUser ? "You" : "AI Assistant"}
                    </span>
                    <span
                      className="text-[8px]"
                      style={{ color: "var(--vsc-description-foreground)" }}
                    >
                      {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                    {isUser && (
                      <span
                        className="text-[7px] px-1 py-0.5 rounded"
                        style={{
                          backgroundColor: "rgba(255, 255, 255, 0.04)",
                          color: "var(--vsc-description-foreground)",
                        }}
                      >
                        You
                      </span>
                    )}
                  </div>

                  {/* Message content */}
                  <div
                    className="text-xs leading-relaxed pl-7"
                    style={{ color: "var(--vsc-foreground)" }}
                  >
                    {msg.content}
                  </div>

                  {/* Action buttons for assistant messages */}
                  {!isUser && !msg.isStreaming && (
                    <div className="flex items-center gap-1 pl-7 mt-0.5">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(msg.content);
                          setCopiedMessageId(msg.id);
                          setTimeout(() => setCopiedMessageId(null), 2000);
                        }}
                        className="p-0.5 rounded transition-colors duration-150"
                        style={{
                          color: "var(--vsc-description-foreground)",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = "transparent";
                        }}
                        title="Copy message"
                      >
                        {copiedMessageId === msg.id ? (
                          <Check size={10} style={{ color: "var(--vsc-testing-iconPassed, #4ec9b0)" }} />
                        ) : (
                          <Copy size={10} />
                        )}
                      </button>
                      {isLastAssistant && (
                        <button
                          onClick={() => handleRegenerate(index)}
                          className="p-0.5 rounded transition-colors duration-150"
                          style={{
                            color: "var(--vsc-description-foreground)",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = "transparent";
                          }}
                          title="Regenerate"
                        >
                          <RefreshCw size={10} />
                        </button>
                      )}
                      <button
                        onClick={handleReportIssue}
                        className="p-0.5 rounded transition-colors duration-150"
                        style={{
                          color: "var(--vsc-description-foreground)",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = "var(--vsc-toolbar-hoverBackground)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = "transparent";
                        }}
                        title="Report issue"
                      >
                        <ThumbsDown size={10} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {isGenerating && (
              <LoadingIndicator
                message="AI is thinking..."
                status="loading"
                compact
                className="ml-5"
              />
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Footer - Context Info - Matching FileExplorer status bar style */}
      {context.fileName && (
        <div
          className="px-3 py-1 flex-shrink-0"
          style={{
            borderTop: "1px solid var(--vsc-side-bar-border)",
            backgroundColor: "rgba(255, 255, 255, 0.02)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-[8px]"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            <FileCode size={10} />
            <span className="font-mono truncate max-w-[100px]">{context.fileName}</span>
            {context.language && (
              <>
                <span style={{ color: "var(--vsc-side-bar-border)" }}>•</span>
                <span>{context.language}</span>
              </>
            )}
            {context.selectedCode && (
              <>
                <span style={{ color: "var(--vsc-side-bar-border)" }}>•</span>
                <span style={{ color: "var(--vsc-description-foreground)" }}>
                  {context.selectedCode.length} chars
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Input - Matching SearchPanel input style */}
      <div
        className="flex-shrink-0"
        style={{
          borderTop: "1px solid var(--vsc-side-bar-border)",
          backgroundColor: "rgba(255, 255, 255, 0.02)",
        }}
      >
        <ChatInput
          onSend={(content) => {
            if (agentMode === "ask" && !isModificationRequest(content)) {
              sendMessage(content, context);
              return;
            }
            runAgentTask(content, context, agentMode === "ask" ? "agent" : agentMode);
          }}
          isGenerating={isGenerating}
          disabled={false}
          placeholder={
            context.selectedCode
              ? "Ask about selected code..."
              : agentMode === "ask"
                ? "Ask me anything..."
                : `Run ${agentMode} mode...`
          }
        />
      </div>
    </div>
  );
};

export default AISidebar;