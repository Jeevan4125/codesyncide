export const isValidMessage = (message: string): boolean => {
  return (
    !!message && message.trim().length > 0 && message.trim().length <= 10000
  );
};

export const isValidCode = (code: string): boolean => {
  return !!code && code.trim().length > 0 && code.trim().length <= 50000;
};

export const isValidLanguage = (
  language: string | undefined | null,
): boolean => {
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

export const sanitizeInput = (input: string): string => {
  if (!input) return "";
  if (typeof input !== "string") return "";
  return input.replace(/[<>]/g, "").trim();
};

export const validateMessageLength = (message: string): boolean => {
  if (!message) return false;
  return message.length >= 1 && message.length <= 10000;
};
