export const AI_CONFIG = {
  DEFAULT_MODEL: "llama-3.3-70b-versatile",
  MAX_TOKENS: 4096,
  TEMPERATURE: 0.7,
  TOP_P: 0.9,
};

export const AI_ERRORS = {
  API_KEY_MISSING: "GROQ_API_KEY is not configured",
  INVALID_REQUEST: "Invalid request",
  NO_MESSAGES: "Messages are required",
  TOO_MANY_REQUESTS: "Too many requests",
  RESPONSE_FAILED: "Failed to generate response",
};

export const AI_LIMITS = {
  MAX_MESSAGES: 100,
  MAX_MESSAGE_LENGTH: 10000,
  MAX_CODE_LENGTH: 50000,
  DEFAULT_RATE_LIMIT: 30,
  GUEST_RATE_LIMIT: 10,
};

export default { AI_CONFIG, AI_ERRORS, AI_LIMITS };
