import rateLimit from "express-rate-limit";

export const collaborationRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute
  message: {
    success: false,
    message: "Too many collaboration requests, please try again later",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const messageRateLimiter = rateLimit({
  windowMs: 10 * 1000, // 10 seconds
  max: 30, // 30 messages per 10 seconds
  message: {
    success: false,
    message: "Too many messages, please slow down",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const taskRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 50, // 50 tasks per minute
  message: {
    success: false,
    message: "Too many task operations, please try again later",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const guestCollaborationRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20, // 20 requests per minute for guests
  message: {
    success: false,
    message:
      "Guest rate limit exceeded, please create an account for more features",
  },
  standardHeaders: true,
  legacyHeaders: false,
});
