import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const createTransporter = () => {
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

export const sendVerificationEmail = async (email, fullName, token) => {
  try {
    const transporter = createTransporter();
    const verificationUrl =
      `https://codesync-auth-web.vercel.app/verify-email?token=${token}`;

    await transporter.sendMail({
     from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: "Verify Your Email - Collaborative Cloud IDE",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; background: #1B1B1B; color: #D4D4D4; padding: 40px; }
              .container { max-width: 600px; margin: 0 auto; background: #2D2D2D; border-radius: 12px; padding: 40px; }
              h1 { color: #D4D4D4; font-size: 24px; }
              p { color: #9CA3AF; line-height: 1.6; }
              .button { display: inline-block; background: #3B82F6; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; margin: 20px 0; }
              .footer { color: #6B7280; font-size: 12px; margin-top: 30px; }
            </style>
          </head>
          <body>
            <div class="container">
              <h1>Welcome to Collaborative Cloud IDE!</h1>
              <p>Hello ${fullName},</p>
              <p>Please verify your email address by clicking the button below:</p>
              <a href="${verificationUrl}" class="button">Verify Email Address</a>
              <p>This verification link will expire in 24 hours.</p>
              <p>If you didn't create an account, you can safely ignore this email.</p>
              <div class="footer">
                <p>Collaborative Cloud IDE - Code Together. Build Faster.</p>
              </div>
            </div>
          </body>
        </html>
      `,
    });

    console.log("✅ Verification email sent to:", email);
    return { success: true };
  } catch (error) {
    console.error("❌ Email send error:", error);
    console.log("📧 Falling back to console logging...");
    return { success: false, error: error.message };
  }
};

export const sendPasswordResetEmail = async (email, fullName, token) => {
  try {
    const transporter = createTransporter();
    const resetUrl =
      `https://codesync-auth-web.vercel.app/reset-password?token=${token}`;

    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: "Reset Your Password - Collaborative Cloud IDE",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; background: #1B1B1B; color: #D4D4D4; padding: 40px; }
              .container { max-width: 600px; margin: 0 auto; background: #2D2D2D; border-radius: 12px; padding: 40px; }
              h1 { color: #D4D4D4; font-size: 24px; }
              p { color: #9CA3AF; line-height: 1.6; }
              .button { display: inline-block; background: #3B82F6; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; margin: 20px 0; }
              .footer { color: #6B7280; font-size: 12px; margin-top: 30px; }
            </style>
          </head>
          <body>
            <div class="container">
              <h1>Password Reset Request</h1>
              <p>Hello ${fullName},</p>
              <p>We received a request to reset your password. Click the button below to create a new password:</p>
              <a href="${resetUrl}" class="button">Reset Password</a>
              <p>This reset link will expire in 1 hour.</p>
              <p>If you didn't request a password reset, you can safely ignore this email.</p>
              <div class="footer">
                <p>Collaborative Cloud IDE - Code Together. Build Faster.</p>
              </div>
            </div>
          </body>
        </html>
      `,
    });

    console.log("✅ Password reset email sent to:", email);
    return { success: true };
  } catch (error) {
    console.error("❌ Email send error:", error);
    console.log("📧 Falling back to console logging...");
    return { success: false, error: error.message };
  }
};

export default { sendVerificationEmail, sendPasswordResetEmail };