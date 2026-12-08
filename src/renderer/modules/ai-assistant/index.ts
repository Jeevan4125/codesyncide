// Main exports - Components
export { default as AISidebar } from "./components/AISidebar";
export { default as ChatMessageComponent } from "./components/ChatMessage";
export { default as ChatInput } from "./components/ChatInput";
export { default as MarkdownRenderer } from "./components/MarkdownRenderer";
export { default as CodeBlock } from "./components/CodeBlock";
export { default as LoadingDots } from "./components/LoadingDots";

// Context - Export both the provider and the hook
export { default as AIProvider, useAI } from "./context/AIContext";

// Types - Export types with explicit names to avoid conflicts
export type {
  ChatMessage as ChatMessageType,
  ChatContext,
  AIConfig,
  AIResponse,
  AIRequest,
  AIAction,
  AIActionType,
} from "./types";

// Hooks
export { useChatHistory } from "./hooks/useChatHistory";

// Services - Export functions
export {
  sendChatMessage,
  explainCode,
  fixCode,
  generateCode,
  optimizeCode,
} from "./services/aiService";

// Utils - Export functions
export {
  formatTimestamp,
  truncateText,
  extractCodeBlocks,
  stripMarkdown,
  generateId,
} from "./utils/formatters";

export {
  toolRegistry,
  executeAgentWorkflow,
  buildQueryFromPrompt,
} from "./services/agentService";

export type { AgentMode, AgentStatus, AgentToolEvent, AgentApprovalRequest } from "./services/agentService";

export {
  isValidMessage,
  isValidCode,
  isValidLanguage,
  sanitizeInput,
  validateMessageLength,
} from "./utils/validators";
