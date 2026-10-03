import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { UserModel } from "../models/User.js";
import { RefreshTokenModel } from "../models/RefreshToken.js";
import { 
  sendVerificationEmail, 
  sendResetPasswordEmail, 
  sendWelcomeEmail,
  sendLoginAlertEmail
} from "../email.js";
import { generateToken } from "../middleware/auth.js";
import { query } from "../config/database.js";

// Register new user
export const register = async (req, res) => {
  try {
    console.log("📝 Register request received:", {
      fullName: req.body.fullName,
      email: req.body.email,
      username: req.body.username,
    });

    const { fullName, username, email, password, confirmPassword } = req.body;

    // Validate input
    if (!fullName || !email || !password || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long",
      });
    }

    // Check if user already exists
    const existingUser = await UserModel.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "User with this email already exists",
      });
    }

    if (username) {
      const existingUsername = await UserModel.findByUsername(username);
      if (existingUsername) {
        return res.status(400).json({
          success: false,
          message: "Username is already taken",
        });
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Generate verification token
    const verificationToken = jwt.sign(
      { email, fullName },
      process.env.JWT_SECRET,
      { expiresIn: "24h" },
    );

    // Create user
    console.log("📝 Creating user in database...");
    const user = await UserModel.create({
      full_name: fullName,
      username: username || null,
      email,
      password_hash: hashedPassword,
      verification_token: verificationToken,
    });

    console.log("✅ User created:", user);

    // Send verification email — fire-and-forget so registration doesn't
    // hang waiting on SMTP if the mail server is slow/unreachable.
    sendVerificationEmail(email, fullName, verificationToken).catch(
      (emailError) => {
        console.error("Failed to send verification email:", emailError);
      },
    );

    return res.status(201).json({
      success: true,
      message:
        "User registered successfully. Please check your email for verification.",
      data: {
        user: {
          id: user.id,
          full_name: user.full_name,
          username: user.username,
          email: user.email,
          is_verified: user.is_verified,
        },
      },
    });
  } catch (error) {
    console.error("❌ Registration error:", error);
    console.error("Stack trace:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Failed to register user: " + error.message,
    });
  }
};

// Login user
export const login = async (req, res) => {
  try {
    console.log("📝 Login request received for email:", req.body.email);

    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide email and password",
      });
    }

    // Find user by email
    console.log("🔍 Looking for user with email:", email);
    const user = await UserModel.findByEmail(email);
    console.log("📊 User found:", user ? "Yes" : "No");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    // Check password - using password_hash field
    console.log("🔑 Checking password...");
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    console.log("📊 Password valid:", isPasswordValid ? "Yes" : "No");

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    // ============ WELCOME EMAIL (ONLY FIRST LOGIN) ============
    const wasFirstLogin = !user.last_login_at;

    // Send welcome email ONLY on first login
    if (user.is_verified && wasFirstLogin) {
      sendWelcomeEmail(user.email, user.full_name).catch((emailError) => {
        console.error("Failed to send welcome email:", emailError);
      });
    }
    // ============ END WELCOME EMAIL ============

    // ============ LOGIN ALERT EMAIL (EVERY LOGIN) ============
    // Send login alert for EVERY login (including first login)
    if (user.is_verified) {
      // Format timestamp only (IP and device removed)
      const timestamp = new Date().toLocaleString('en-US', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'full',
        timeStyle: 'medium'
      });

      // Fire-and-forget: don't await, don't block login response
      sendLoginAlertEmail(user.email, user.full_name, timestamp).catch((emailError) => {
        console.error("Failed to send login alert email:", emailError);
      });
    }
    // ============ END LOGIN ALERT ============

    // Generate tokens
    console.log("🎫 Generating tokens...");
    const token = generateToken(user);

    // Generate refresh token
    const refreshToken = jwt.sign(
      { id: user.id },
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    // Store refresh token in database
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    try {
      await RefreshTokenModel.create(
        user.id,
        refreshToken,
        expiresAt.toISOString(),
      );
      console.log("✅ Refresh token stored");
    } catch (error) {
      console.log("⚠️ Refresh token storage skipped:", error.message);
    }

    // Update last login (this runs regardless of email success)
    await UserModel.updateLastLogin(user.id);
    await query('INSERT INTO analytics_sessions (user_id) VALUES ($1)', [user.id]);
    console.log("✅ Last login updated");

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        token,
        refreshToken,
        user: {
          id: user.id,
          full_name: user.full_name,
          username: user.username,
          email: user.email,
          is_verified: user.is_verified,
        },
      },
    });
  } catch (error) {
    console.error("❌ Login error:", error);
    console.error("Stack trace:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Failed to login: " + error.message,
    });
  }
};

// Get user profile
export const getProfile = async (req, res) => {
  try {
    console.log("📝 Profile request for user ID:", req.user.id);

    const user = await UserModel.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: user.id,
          full_name: user.full_name,
          username: user.username,
          email: user.email,
          is_verified: user.is_verified,
          created_at: user.created_at,
        },
      },
    });
  } catch (error) {
    console.error("❌ Get profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get user profile",
    });
  }
};

// Verify email
export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Verification token is required",
      });
    }

    const user = await UserModel.findByVerificationToken(token);
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired verification token",
      });
    }

    await UserModel.updateVerificationStatus(user.id, true);

    return res.status(200).json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    console.error("Verify email error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to verify email",
    });
  }
};

// Forgot password
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const user = await UserModel.findByEmail(email);
    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If an account with this email exists, a reset link has been sent.",
      });
    }

    const resetToken = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" },
    );

    const expiryDate = new Date(Date.now() + 60 * 60 * 1000);
    await UserModel.update(user.id, {
      reset_token: resetToken,
      reset_token_expires_at: expiryDate.toISOString(),
    });

    // Respond immediately instead of waiting on the SMTP round trip —
    // if the mail server is slow/unreachable, the request no longer hangs.
    sendResetPasswordEmail(email, user.full_name, resetToken).catch(
      (emailError) => {
        console.error("Failed to send reset email:", emailError);
      },
    );

    return res.status(200).json({
      success: true,
      message:
        "If an account with this email exists, a reset link has been sent.",
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to process forgot password request",
    });
  }
};

// Reset password
export const resetPassword = async (req, res) => {
  try {
    const { token } = req.query;
    const { password } = req.body;

    if (!token || !password) {
      return res.status(400).json({
        success: false,
        message: "Token and new password are required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long",
      });
    }

    const user = await UserModel.findByResetToken(token);
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await UserModel.updatePassword(user.id, hashedPassword);

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to reset password",
    });
  }
};

// Logout
export const logout = async (req, res) => {
  try {
    const refreshToken =
      req.body.refreshToken || req.headers["x-refresh-token"];

    if (refreshToken) {
      try {
        await RefreshTokenModel.revoke(refreshToken);
      } catch (error) {
        console.log("Refresh token revocation skipped:", error.message);
      }
    }

    await query(
      `UPDATE analytics_sessions
       SET ended_at = CURRENT_TIMESTAMP, last_activity_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND ended_at IS NULL`,
      [req.user.id],
    );

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to logout",
    });
  }
};

// Refresh token
export const refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: "Refresh token is required",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(
        refreshToken,
        process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      );
    } catch (error) {
      try {
        await RefreshTokenModel.revoke(refreshToken);
      } catch (e) {}
      return res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token",
      });
    }

    const user = await UserModel.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      data: {
        token,
      },
    });
  } catch (error) {
    console.error("Refresh token error:", error);
    return res.status(401).json({
      success: false,
      message: "Invalid or expired refresh token",
    });
  }
};

// Check auth status
export const checkAuth = async (req, res) => {
  try {
    const user = await UserModel.findById(req.user.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: user.id,
          full_name: user.full_name,
          username: user.username,
          email: user.email,
          is_verified: user.is_verified,
        },
      },
    });
  } catch (error) {
    console.error("Check auth error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to check authentication",
    });
  }
};

export default {
  register,
  login,
  getProfile,
  verifyEmail,
  forgotPassword,
  resetPassword,
  logout,
  refreshToken,
  checkAuth,
};