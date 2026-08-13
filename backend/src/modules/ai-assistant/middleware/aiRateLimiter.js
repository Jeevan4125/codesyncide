import rateLimit from "express-rate-limit";

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: {
    success: false,
    message: "Too many AI requests. Please wait a moment.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const guestAILimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: {
    success: false,
    message:
      "Guest AI usage limit reached. Please create an account for unlimited access.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export default { aiRateLimiter, guestAILimiter };
