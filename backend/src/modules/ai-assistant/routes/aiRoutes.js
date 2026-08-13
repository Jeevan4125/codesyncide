import express from "express";
import {
  chat,
  chatSync,
  explainCode,
  fixCode,
  generateCode,
  optimizeCode,
} from "../controllers/aiController.js";
import { aiRateLimiter } from "../middleware/aiRateLimiter.js";

const router = express.Router();

// Health check for AI routes
router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AI API is healthy",
  });
});

// AI Routes with rate limiting
router.post("/chat", aiRateLimiter, chat);
router.post("/chat-sync", aiRateLimiter, chatSync);
router.post("/explain", aiRateLimiter, explainCode);
router.post("/fix", aiRateLimiter, fixCode);
router.post("/generate", aiRateLimiter, generateCode);
router.post("/optimize", aiRateLimiter, optimizeCode);

export default router;
