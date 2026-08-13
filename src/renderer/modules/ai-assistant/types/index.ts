export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  error?: boolean;
  codeBlocks?: CodeBlock[];
  suggestions?: Suggestion[];
  references?: Reference[];
  metadata?: MessageMetadata;
}

export interface CodeBlock {
  language: string;
  code: string;
  startLine?: number;
  endLine?: number;
  fileName?: string;
}

export interface Suggestion {
  type: "inline" | "block" | "fix" | "completion";
  content: string;
  description?: string;
  priority?: number;
}

export interface Reference {
  type: "file" | "symbol" | "line" | "external";
  value: string;
  description?: string;
  url?: string;
}

export interface MessageMetadata {
  tokensUsed?: number;
  model?: string;
  processingTime?: number;
  confidence?: number;
}

export interface ChatContext {
  fileName?: string;
  language?: string;
  selectedCode?: string;
  fullContent?: string;
  cursorPosition?: number;
  selectedLines?: { start: number; end: number };
  projectFiles?: string[];
  dependencies?: string[];
}

export interface AIConfig {
  maxTokens: number;
  temperature: number;
  model: string;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
}

export interface AIResponse {
  success: boolean;
  response: string;
  codeBlocks?: CodeBlock[];
  suggestions?: Suggestion[];
  error?: string;
  metadata?: MessageMetadata;
}

export interface AIRequest {
  messages: { role: "user" | "assistant" | "system"; content: string }[];
  context?: ChatContext;
  config?: Partial<AIConfig>;
  action?: AIActionType;
}

export type AIActionType =
  | "chat"
  | "explain"
  | "fix"
  | "generate"
  | "optimize"
  | "refactor"
  | "document"
  | "debug"
  | "review"
  | "test"
  | "security"
  | "performance"
  | "migrate"
  | "inline_suggestion";

// Alias for backward compatibility
export type AIAction = AIActionType;

export interface ChatHistory {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: Date;
  updatedAt: Date;
  context?: ChatContext;
}

export interface AIShortcut {
  id: string;
  trigger: string;
  action: AIActionType;
  description: string;
}
