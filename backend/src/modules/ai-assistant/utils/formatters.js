export const formatStreamChunk = (content) => {
  return `data: ${JSON.stringify({ content })}\n\n`;
};

export const formatErrorResponse = (message, code = 500) => {
  return {
    success: false,
    message,
    code,
  };
};

export const extractCodeBlocks = (text) => {
  const regex = /```[\s\S]*?```/g;
  const matches = text.match(regex);
  return matches || [];
};

export const cleanResponse = (text) => {
  if (!text) return "";
  let cleaned = text.replace(/\n{3,}/g, "\n\n");
  cleaned = cleaned.trim();
  return cleaned;
};

export const detectLanguage = (code) => {
  if (!code) return "plaintext";

  if (
    code.includes("import React") ||
    code.includes("export default") ||
    (code.includes("function") && code.includes("=>"))
  ) {
    if (code.includes(":") && code.includes("interface")) {
      return "typescript";
    }
    return "javascript";
  }

  if (
    code.includes("def ") ||
    (code.includes("import ") && !code.includes(";"))
  ) {
    return "python";
  }

  if (code.includes("public class") || code.includes("private static")) {
    return "java";
  }

  if (code.includes("#include") || code.includes("std::")) {
    return "cpp";
  }

  return "plaintext";
};

export default {
  formatStreamChunk,
  formatErrorResponse,
  extractCodeBlocks,
  cleanResponse,
  detectLanguage,
};
