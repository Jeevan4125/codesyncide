// backend/src/routes/authRoutes.js
import express from "express";
import {
  register,
  login,
  getProfile,
  verifyEmail,
  forgotPassword,
  resetPassword,
  logout,
  refreshToken,
  checkAuth,
} from "../controllers/authController.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

// Public routes
router.post("/register", register);
router.post("/login", login);
router.get("/verify-email", verifyEmail);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/refresh-token", refreshToken);

// Protected routes
router.get("/profile", authMiddleware, getProfile);
router.get("/check-auth", authMiddleware, checkAuth);
router.post("/logout", authMiddleware, logout);

export default router;
