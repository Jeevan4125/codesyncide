import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
  useRef,
  useEffect,
} from "react";
import {
  ChatMessage,
  ChatContext,
  AIConfig,
  ChatHistory,
  AIActionType,
  CodeBlock,
  Suggestion,
  Reference,
  MessageMetadata,
} from "../types";
import { sendChatMessage } from "../services/aiService";
import {
  executeAgentWorkflow,
  toolRegistry,
  type AgentMode,
  type AgentStatus,
  type AgentToolEvent,
  type AgentApprovalRequest,
} from "../services/agentService";
import { generateId } from "../utils/formatters";

const CHAT_HISTORY_KEY = "ai_chat_history";
const CHAT_SESSIONS_KEY = "ai_chat_sessions";

interface AgentTaskRecord {
  id: string;
  title: string;
  timestamp: Date;
  summary: string;
  filesChanged: string[];
}

interface AIContextType {
  messages: ChatMessage[];
  isGenerating: boolean;
  config: AIConfig;
  sessions: ChatHistory[];
  currentSessionId: string | null;
  agentMode: AgentMode;
  agentStatus: AgentStatus;
  toolActivity: AgentToolEvent[];
  agentHistory: AgentTaskRecord[];
  approvalRequired: AgentApprovalRequest | null;
  lastApprovedAction: string | null;
  lastApprovedActionMeta: {
    path: string;
    action: "edit_file" | "delete_file";
    beforeText: string;
    afterText: string;
  } | null;
  sendMessage: (content: string, context?: ChatContext) => Promise<void>;
  runAgentTask: (content: string, context?: ChatContext, mode?: AgentMode, allowUnsafeDelete?: boolean) => Promise<void>;
  approvePendingAction: () => Promise<void>;
  rejectPendingAction: () => void;
  undoLastApprovedAction: () => Promise<void>;
  regenerateLastMessage: () => Promise<void>;
  clearChat: () => void;
  updateConfig: (config: Partial<AIConfig>) => void;
  setContext: (context: ChatContext) => void;
  setMessages: (messages: ChatMessage[]) => void;
  loadSession: (sessionId: string) => void;
  saveSession: () => void;
  deleteSession: (sessionId: string) => void;
  createNewSession: (title?: string) => string;
  exportChat: () => string;
  importChat: (data: string) => void;
  getMessageCount: () => number;
  getTokenCount: () => number;
  getCodeBlocks: () => CodeBlock[];
  getSuggestions: () => Suggestion[];
  isContextMode: boolean;
  setContextMode: (mode: boolean) => void;
  getLastAssistantMessage: () => ChatMessage | null;
  getLastUserMessage: () => ChatMessage | null;
  renameSession: (sessionId: string, newTitle: string) => void;
  duplicateSession: (sessionId: string) => void;
  getSessionById: (sessionId: string) => ChatHistory | null;
  refreshSessions: () => void;
  setAgentMode: (mode: AgentMode) => void;
}

const AIContext = createContext<AIContextType | undefined>(undefined);

interface AIProviderProps {
  children: ReactNode;
  initialConfig?: Partial<AIConfig>;
  persistHistory?: boolean;
}

const welcomeMessage: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "👋 Hello! I'm your AI coding assistant. I can help you with code explanation, debugging, optimization, and more. What can I help you with today?",
  timestamp: new Date(),
  metadata: {
    model: "default",
    confidence: 1,
  },
};

const fallbackContext: AIContextType = {
  messages: [welcomeMessage],
  isGenerating: false,
  config: {
    maxTokens: 4096,
    temperature: 0.7,
    model: "openai/gpt-oss-20b",
    topP: 0.9,
    frequencyPenalty: 0,
    presencePenalty: 0,
  },
  sessions: [],
  currentSessionId: null,
  agentMode: "ask",
  agentStatus: "idle",
  toolActivity: [],
  agentHistory: [],
  approvalRequired: null,
  lastApprovedAction: null,
  lastApprovedActionMeta: null,
  sendMessage: async () => undefined,
  runAgentTask: async () => undefined,
  approvePendingAction: async () => undefined,
  rejectPendingAction: () => undefined,
  undoLastApprovedAction: async () => undefined,
  regenerateLastMessage: async () => undefined,
  clearChat: () => undefined,
  updateConfig: () => undefined,
  setContext: () => undefined,
  setMessages: () => undefined,
  loadSession: () => undefined,
  saveSession: () => undefined,
  deleteSession: () => undefined,
  createNewSession: () => "new-session",
  exportChat: () => "",
  importChat: () => undefined,
  getMessageCount: () => 0,
  getTokenCount: () => 0,
  getCodeBlocks: () => [],
  getSuggestions: () => [],
  isContextMode: false,
  setContextMode: () => undefined,
  getLastAssistantMessage: () => null,
  getLastUserMessage: () => null,
  renameSession: () => undefined,
  duplicateSession: () => undefined,
  getSessionById: () => null,
  refreshSessions: () => undefined,
  setAgentMode: () => undefined,
};

export const useAI = () => {
  const context = useContext(AIContext);
  return context ?? fallbackContext;
};

export const AIProvider: React.FC<AIProviderProps> = ({
  children,
  initialConfig = {},
  persistHistory = true,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeMessage]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [context, setContextState] = useState<ChatContext>({});
  const [isContextMode, setIsContextMode] = useState(false);
  const [sessions, setSessions] = useState<ChatHistory[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [sessionTitleSet, setSessionTitleSet] = useState<boolean>(false);
  const [agentMode, setAgentMode] = useState<AgentMode>("ask");
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("idle");
  const [toolActivity, setToolActivity] = useState<AgentToolEvent[]>([]);
  const [agentHistory, setAgentHistory] = useState<AgentTaskRecord[]>([]);
  const [approvalRequired, setApprovalRequired] = useState<AgentApprovalRequest | null>(null);
  const [lastApprovedAction, setLastApprovedAction] = useState<string | null>(null);
  const [lastApprovedActionMeta, setLastApprovedActionMeta] = useState<{
    path: string;
    action: "edit_file" | "delete_file";
    beforeText: string;
    afterText: string;
  } | null>(null);

  const [config, setConfig] = useState<AIConfig>({
    maxTokens: 4096,
    temperature: 0.7,
    model: "llama-3.3-70b-versatile",
    topP: 0.9,
    frequencyPenalty: 0,
    presencePenalty: 0,
    ...initialConfig,
  });

  // Load sessions on mount
  useEffect(() => {
    if (persistHistory) {
      loadSessions();
    }
  }, []);

  const refreshSessions = useCallback(() => {
    loadSessions();
  }, []);

  const loadSessions = () => {
    try {
      const stored = localStorage.getItem(CHAT_SESSIONS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const loadedSessions = parsed.map((s: any) => ({
          ...s,
          createdAt: new Date(s.createdAt),
          updatedAt: new Date(s.updatedAt),
          messages: s.messages.map((m: any) => ({
            ...m,
            timestamp: new Date(m.timestamp),
          })),
        }));
        setSessions(loadedSessions);
        if (loadedSessions.length > 0) {
          const lastSession = loadedSessions[loadedSessions.length - 1];
          setCurrentSessionId(lastSession.id);
          setMessages(lastSession.messages);
        } else {
          createNewSession("New Chat");
        }
      } else {
        createNewSession("New Chat");
      }
    } catch (error) {
      console.error("Failed to load sessions:", error);
      createNewSession("New Chat");
    }
  };

  const saveSessions = useCallback(() => {
    try {
      localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(sessions));
    } catch (error) {
      console.error("Failed to save sessions:", error);
    }
  }, [sessions]);

  const getSessionById = (sessionId: string): ChatHistory | null => {
    return sessions.find((s) => s.id === sessionId) || null;
  };

  const createNewSession = (title: string = "New Chat"): string => {
    const newSession: ChatHistory = {
      id: generateId(),
      title: title,
      messages: [welcomeMessage],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    setSessions((prev) => [...prev, newSession]);
    setCurrentSessionId(newSession.id);
    setMessages([welcomeMessage]);
    setSessionTitleSet(false);
    saveSessions();
    return newSession.id;
  };

  const loadSession = (sessionId: string) => {
    const session = getSessionById(sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setSessionTitleSet(true);
    }
  };

  const saveSession = useCallback(() => {
    if (currentSessionId) {
      setSessions((prev) =>
        prev.map((session) =>
          session.id === currentSessionId
            ? {
                ...session,
                messages,
                updatedAt: new Date(),
                title:
                  session.title === "New Chat" &&
                  messages.length > 2 &&
                  !sessionTitleSet
                    ? generateTitle(messages)
                    : session.title,
              }
            : session,
        ),
      );
      saveSessions();
    }
  }, [messages, currentSessionId, sessionTitleSet]);

  const generateTitle = (msgs: ChatMessage[]): string => {
    const firstUserMsg = msgs.find((m) => m.role === "user");
    if (firstUserMsg) {
      const text = firstUserMsg.content;
      // Limit title to 50 characters
      if (text.length > 50) {
        return text.slice(0, 50) + "...";
      }
      return text;
    }
    return "New Chat";
  };

  const deleteSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (currentSessionId === sessionId) {
      const remaining = sessions.filter((s) => s.id !== sessionId);
      if (remaining.length > 0) {
        loadSession(remaining[remaining.length - 1].id);
      } else {
        createNewSession("New Chat");
      }
    }
    saveSessions();
  };

  const renameSession = (sessionId: string, newTitle: string) => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === sessionId ? { ...session, title: newTitle } : session,
      ),
    );
    if (currentSessionId === sessionId) {
      setSessionTitleSet(true);
    }
    saveSessions();
  };

  const duplicateSession = (sessionId: string) => {
    const original = getSessionById(sessionId);
    if (original) {
      const newSession: ChatHistory = {
        ...original,
        id: generateId(),
        title: `${original.title} (Copy)`,
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: original.messages.map((m) => ({
          ...m,
          id: generateId(),
          timestamp: new Date(),
        })),
      };
      setSessions((prev) => [...prev, newSession]);
      setCurrentSessionId(newSession.id);
      setMessages(newSession.messages);
      saveSessions();
    }
  };

  const pushToolEvent = useCallback((event: AgentToolEvent) => {
    setToolActivity((prev) => [event, ...prev].slice(0, 20));
  }, []);

  const runAgentTask = useCallback(
    async (
      content: string,
      chatContext?: ChatContext,
      mode: AgentMode = agentMode,
      allowUnsafeDelete = false,
    ) => {
      const hasUserMessages = messages.filter((m) => m.role === "user").length > 0;
      const userMessage: ChatMessage = {
        id: generateId(),
        role: "user",
        content,
        timestamp: new Date(),
        metadata: { model: mode },
      };
      setMessages((prev) => [...prev, userMessage]);

      if (!hasUserMessages && messages.length <= 2) {
        const title = content.length > 50 ? content.slice(0, 50) + "..." : content;
        setSessions((prev) =>
          prev.map((session) =>
            session.id === currentSessionId ? { ...session, title, updatedAt: new Date() } : session,
          ),
        );
        setSessionTitleSet(true);
        saveSessions();
      }

      setToolActivity([]);
      setApprovalRequired(null);
      setIsGenerating(true);
      setAgentStatus("thinking");

      const assistantId = generateId();
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          timestamp: new Date(),
          isStreaming: true,
          metadata: { model: mode },
        },
      ]);

      try {
        const executionResult = await executeAgentWorkflow(content, mode, { ...context, ...chatContext }, {
          onStatus: setAgentStatus,
          onToolEvent: pushToolEvent,
          onApprovalRequired: setApprovalRequired,
        }, allowUnsafeDelete);

        setMessages((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;
          if (updated[lastIndex] && updated[lastIndex].id === assistantId) {
            updated[lastIndex] = {
              ...updated[lastIndex],
              content: executionResult.summary,
              isStreaming: false,
              metadata: { model: mode, confidence: executionResult.success ? 1 : 0.4 },
            };
          }
          return updated;
        });

        if (executionResult.approvalRequired) {
          setApprovalRequired(executionResult.approvalRequired);
        }

        setAgentHistory((prev) => [
          {
            id: generateId(),
            title: content.slice(0, 30) || "Agent task",
            timestamp: new Date(),
            summary: executionResult.summary,
            filesChanged: executionResult.filesChanged,
          },
          ...prev,
        ].slice(0, 12));

        setAgentStatus(executionResult.status);
        saveSession();
      } catch (error: any) {
        setAgentStatus("failed");
        setMessages((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;
          if (updated[lastIndex] && updated[lastIndex].id === assistantId) {
            updated[lastIndex] = {
              ...updated[lastIndex],
              content: `❌ ${error.message || "Agent task failed."}`,
              isStreaming: false,
              error: true,
            };
          }
          return updated;
        });
      } finally {
        setIsGenerating(false);
      }
    },
    [agentMode, context, currentSessionId, messages, pushToolEvent, saveSession],
  );

  const sendMessage = useCallback(
    async (content: string, chatContext?: ChatContext) => {
      // If this is the first user message in a "New Chat" session, set title flag
      const hasUserMessages =
        messages.filter((m) => m.role === "user").length > 0;

      const userMessage: ChatMessage = {
        id: generateId(),
        role: "user",
        content,
        timestamp: new Date(),
        metadata: {},
      };
      setMessages((prev) => [...prev, userMessage]);

      // If this is the first user message, auto-generate session title
      if (!hasUserMessages && messages.length <= 2) {
        const title =
          content.length > 50 ? content.slice(0, 50) + "..." : content;
        setSessions((prev) =>
          prev.map((session) =>
            session.id === currentSessionId
              ? { ...session, title, updatedAt: new Date() }
              : session,
          ),
        );
        setSessionTitleSet(true);
        saveSessions();
      }

      // Filter messages for API - only include user and assistant messages (exclude system and welcome)
      const apiMessages = messages
        .filter(
          (m) =>
            m.id !== "welcome" &&
            !m.error &&
            m.role !== "system" &&
            typeof m.content === "string" &&
            m.content.trim().length > 0,
        )
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));
      apiMessages.push({ role: "user", content });

      const finalContext = { ...context, ...chatContext };
      setIsGenerating(true);

      const assistantId = generateId();
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          timestamp: new Date(),
          isStreaming: true,
          metadata: {},
        },
      ]);

      try {
        let fullContent = "";
        let codeBlocks: CodeBlock[] = [];
        let suggestions: Suggestion[] = [];
        let references: Reference[] = [];

        await sendChatMessage(
          apiMessages,
          finalContext,
          (chunk: string, meta?: any) => {
            fullContent += chunk;
            if (meta?.codeBlocks) codeBlocks = meta.codeBlocks;
            if (meta?.suggestions) suggestions = meta.suggestions;
            if (meta?.references) references = meta.references;

            setMessages((prev) => {
              const updated = [...prev];
              const lastIndex = updated.length - 1;
              if (updated[lastIndex] && updated[lastIndex].id === assistantId) {
                updated[lastIndex] = {
                  ...updated[lastIndex],
                  content: fullContent,
                  codeBlocks,
                  suggestions,
                  references,
                  metadata: {
                    ...updated[lastIndex].metadata,
                    tokensUsed: meta?.tokensUsed,
                    model: meta?.model,
                    processingTime: meta?.processingTime,
                  },
                };
              }
              return updated;
            });
          },
        );

        setMessages((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;
          if (updated[lastIndex] && updated[lastIndex].id === assistantId) {
            updated[lastIndex] = {
              ...updated[lastIndex],
              isStreaming: false,
            };
          }
          return updated;
        });

        // Auto-save after message
        saveSession();
      } catch (error: any) {
        setMessages((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;
          if (updated[lastIndex] && updated[lastIndex].id === assistantId) {
            updated[lastIndex] = {
              ...updated[lastIndex],
              content: `❌ ${error.message || "Failed to generate response. Please try again."}`,
              isStreaming: false,
              error: true,
            };
          }
          return updated;
        });
      } finally {
        setIsGenerating(false);
      }
    },
    [messages, context, config, currentSessionId],
  );

  const regenerateLastMessage = useCallback(async () => {
    const userMessages = messages.filter((m) => m.role === "user");
    if (userMessages.length === 0) return;

    const lastUserMessage = userMessages[userMessages.length - 1];
    const lastAssistantIndex = messages
      .map((m) => m.role)
      .lastIndexOf("assistant");
    if (lastAssistantIndex > 0) {
      setMessages((prev) => prev.slice(0, lastAssistantIndex));
    }
    await sendMessage(lastUserMessage.content);
  }, [messages, sendMessage]);

  const clearChat = useCallback(() => {
    setMessages([welcomeMessage]);
    setSessionTitleSet(false);
    if (currentSessionId) {
      setSessions((prev) =>
        prev.map((session) =>
          session.id === currentSessionId
            ? {
                ...session,
                messages: [welcomeMessage],
                updatedAt: new Date(),
                title: "New Chat",
              }
            : session,
        ),
      );
      saveSessions();
    }
  }, [currentSessionId]);

  const updateConfig = useCallback((newConfig: Partial<AIConfig>) => {
    setConfig((prev) => ({ ...prev, ...newConfig }));
  }, []);

  const setContext = useCallback((newContext: ChatContext) => {
    setContextState((prev) => ({ ...prev, ...newContext }));
  }, []);

  const exportChat = useCallback((): string => {
    const exportData = {
      sessionId: currentSessionId,
      exportedAt: new Date().toISOString(),
      messages: messages.map((m) => ({
        ...m,
        timestamp: m.timestamp.toISOString(),
      })),
      context,
      config,
    };
    return JSON.stringify(exportData, null, 2);
  }, [messages, context, config, currentSessionId]);

  const importChat = useCallback(
    (data: string) => {
      try {
        const parsed = JSON.parse(data);
        if (parsed.messages && Array.isArray(parsed.messages)) {
          const importedMessages = parsed.messages.map((msg: any) => ({
            ...msg,
            timestamp: new Date(msg.timestamp),
          }));
          setMessages(importedMessages);
          setSessionTitleSet(true);
          if (parsed.context) {
            setContextState(parsed.context);
          }
          if (parsed.config) {
            setConfig((prev) => ({ ...prev, ...parsed.config }));
          }
          // Create new session for imported chat
          const newSessionId = createNewSession("Imported Chat");
          setSessions((prev) =>
            prev.map((session) =>
              session.id === newSessionId
                ? {
                    ...session,
                    messages: importedMessages,
                    updatedAt: new Date(),
                    title:
                      parsed.messages[0]?.content?.slice(0, 50) + "..." ||
                      "Imported Chat",
                  }
                : session,
            ),
          );
          saveSessions();
        }
      } catch (error) {
        console.error("Failed to import chat:", error);
        throw new Error("Invalid chat data format");
      }
    },
    [createNewSession],
  );

  const getMessageCount = useCallback(() => {
    return messages.filter((m) => m.id !== "welcome").length;
  }, [messages]);

  const getTokenCount = useCallback(() => {
    const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    return Math.ceil(totalChars / 4);
  }, [messages]);

  const getCodeBlocks = useCallback(() => {
    const blocks: CodeBlock[] = [];
    messages.forEach((m) => {
      if (m.codeBlocks) {
        blocks.push(...m.codeBlocks);
      }
    });
    return blocks;
  }, [messages]);

  const getSuggestions = useCallback(() => {
    const allSuggestions: Suggestion[] = [];
    messages.forEach((m) => {
      if (m.suggestions) {
        allSuggestions.push(...m.suggestions);
      }
    });
    return allSuggestions;
  }, [messages]);

  const getLastAssistantMessage = useCallback(() => {
    const assistantMessages = messages.filter(
      (m) => m.role === "assistant" && m.id !== "welcome",
    );
    return assistantMessages[assistantMessages.length - 1] || null;
  }, [messages]);

  const getLastUserMessage = useCallback(() => {
    const userMessages = messages.filter((m) => m.role === "user");
    return userMessages[userMessages.length - 1] || null;
  }, [messages]);

  const approvePendingAction = useCallback(async () => {
    if (!approvalRequired) return;

    const details = approvalRequired.details ? JSON.parse(approvalRequired.details) : null;
    setApprovalRequired(null);

    const approvedAction = details?.path || approvalRequired.action || "agent action";
    setLastApprovedAction(approvedAction);
    setLastApprovedActionMeta(
      details && typeof details.path === "string"
        ? {
            path: details.path,
            action: details.action === "delete_file" ? "delete_file" : "edit_file",
            beforeText: typeof details.beforeText === "string" ? details.beforeText : "",
            afterText: typeof details.afterText === "string" ? details.afterText : "",
          }
        : null,
    );

    if (details?.action === "delete_file" && details?.path) {
      const deleteTool = toolRegistry.find((tool) => tool.name === "delete_file");
      await deleteTool?.execute({ path: details.path });
    }

    if (details?.action === "edit_file" && details?.path) {
      const patchTool = toolRegistry.find((tool) => tool.name === "edit_file");
      if (patchTool && typeof details.beforeText === "string" && typeof details.afterText === "string") {
        await patchTool.execute({
          path: details.path,
          oldText: details.beforeText,
          newText: details.afterText,
        });
      }
    }

    setAgentStatus("completed");
    const approvedEvent: AgentToolEvent = {
      id: `approved-${Date.now()}`,
      tool: "approval",
      summary: `Approved: ${approvedAction}`,
      status: "completed",
      createdAt: Date.now(),
    };
    setToolActivity((prev) => [approvedEvent, ...prev].slice(0, 20));
  }, [approvalRequired, context, agentMode, runAgentTask]);

  const rejectPendingAction = useCallback(() => {
    setApprovalRequired(null);
    setLastApprovedAction(null);
    setLastApprovedActionMeta(null);
    setAgentStatus("cancelled");
  }, []);

  const undoLastApprovedAction = useCallback(async () => {
    if (!lastApprovedActionMeta) return;

    const patchTool = toolRegistry.find((tool) => tool.name === "edit_file");
    if (lastApprovedActionMeta.action === "edit_file" && patchTool) {
      await patchTool.execute({
        path: lastApprovedActionMeta.path,
        oldText: lastApprovedActionMeta.afterText,
        newText: lastApprovedActionMeta.beforeText,
      });
    }

    setLastApprovedAction(null);
    setLastApprovedActionMeta(null);
    setAgentStatus("cancelled");
    const undoEvent: AgentToolEvent = {
      id: `undo-${Date.now()}`,
      tool: "undo",
      summary: `Undo completed for ${lastApprovedAction}`,
      status: "completed",
      createdAt: Date.now(),
    };
    setToolActivity((prev) => [undoEvent, ...prev].slice(0, 20));
  }, [lastApprovedAction, lastApprovedActionMeta]);

  const value = {
    messages,
    isGenerating,
    config,
    sessions,
    currentSessionId,
    agentMode,
    agentStatus,
    toolActivity,
    agentHistory,
    approvalRequired,
    lastApprovedAction,
    lastApprovedActionMeta,
    sendMessage,
    runAgentTask,
    approvePendingAction,
    rejectPendingAction,
    undoLastApprovedAction,
    regenerateLastMessage,
    clearChat,
    updateConfig,
    setContext,
    setMessages,
    loadSession,
    saveSession,
    deleteSession,
    createNewSession,
    exportChat,
    importChat,
    getMessageCount,
    getTokenCount,
    getCodeBlocks,
    getSuggestions,
    isContextMode,
    setContextMode: setIsContextMode,
    getLastAssistantMessage,
    getLastUserMessage,
    renameSession,
    duplicateSession,
    getSessionById,
    refreshSessions,
    setAgentMode,
  };

  return <AIContext.Provider value={value}>{children}</AIContext.Provider>;
};

export default AIProvider;