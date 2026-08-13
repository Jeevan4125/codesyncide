export const isValidMessage = (message) => {
  if (!message) return false;
  if (typeof message !== "string") return false;
  if (message.trim().length === 0) return false;
  if (message.trim().length > 10000) return false;
  return true;
};

export const isValidCode = (code) => {
  if (!code) return false;
  if (typeof code !== "string") return false;
  if (code.trim().length === 0) return false;
  if (code.trim().length > 50000) return false;
  return true;
};

export const isValidLanguage = (language) => {
  if (!language) return false;
  if (typeof language !== "string") return false;

  const validLanguages = [
    "javascript",
    "typescript",
    "python",
    "java",
    "csharp",
    "cpp",
    "go",
    "rust",
    "ruby",
    "php",
    "swift",
    "kotlin",
    "html",
    "css",
    "sql",
    "bash",
    "json",
    "yaml",
    "markdown",
    "jsx",
    "tsx",
  ];

  return validLanguages.includes(language.toLowerCase());
};

export const isValidMessages = (messages) => {
  if (!messages) return false;
  if (!Array.isArray(messages)) return false;
  if (messages.length === 0) return false;
  if (messages.length > 100) return false;

  for (const msg of messages) {
    if (!msg.role || !msg.content) return false;
    if (msg.role !== "user" && msg.role !== "assistant") return false;
    if (typeof msg.content !== "string") return false;
    if (msg.content.trim().length === 0) return false;
  }

  return true;
};

export const sanitizeInput = (input) => {
  if (!input) return "";
  if (typeof input !== "string") return "";
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

export default {
  isValidMessage,
  isValidCode,
  isValidLanguage,
  isValidMessages,
  sanitizeInput,
};
