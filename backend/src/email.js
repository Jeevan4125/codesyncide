import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

// Production frontend URL
const FRONTEND_URL = "https://codesync-auth-web.vercel.app";

// Create transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Send verification email
export const sendVerificationEmail = async (email, name, token) => {
  try {
    const verificationUrl =
      `${FRONTEND_URL}/verify-email?token=${token}`;

    const mailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: "Verify Your Email - CodeSync IDE",

      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8" />
            <title>Verify Your Email</title>
          </head>

          <body
            style="
              font-family: Arial, sans-serif;
              max-width: 600px;
              margin: 0 auto;
              padding: 40px 20px;
              background-color: #f5f5f5;
            "
          >
            <div
              style="
                background-color: white;
                padding: 40px;
                border-radius: 12px;
              "
            >
              <h1 style="color: #4F46E5;">
                Welcome to CodeSync IDE!
              </h1>

              <p>Hello ${name},</p>

              <p>
                Thank you for registering with CodeSync IDE.
                Please click the button below to verify your
                email address.
              </p>

              <a
                href="${verificationUrl}"
                style="
                  display: inline-block;
                  background-color: #4F46E5;
                  color: white;
                  padding: 12px 24px;
                  text-decoration: none;
                  border-radius: 6px;
                  margin: 20px 0;
                "
              >
                Verify Email
              </a>

              <p>
                If the button doesn't work, copy and paste
                this link into your browser:
              </p>

              <p
                style="
                  color: #4F46E5;
                  word-break: break-all;
                "
              >
                ${verificationUrl}
              </p>

              <p>
                This link will expire in 24 hours.
              </p>

              <hr
                style="
                  border: 1px solid #E5E7EB;
                  margin: 20px 0;
                "
              />

              <p
                style="
                  color: #6B7280;
                  font-size: 14px;
                "
              >
                If you didn't create an account with CodeSync IDE,
                please ignore this email.
              </p>
            </div>
          </body>
        </html>
      `,
    };

    await transporter.sendMail(mailOptions);

    console.log("✅ Verification email sent to:", email);
    console.log("🔗 Verification URL:", verificationUrl);

    return {
      success: true,
    };
  } catch (error) {
    console.error("❌ Verification email error:", error);

    return {
      success: false,
      error: error.message,
    };
  }
};

// Send reset password email
export const sendResetPasswordEmail = async (
  email,
  name,
  token
) => {
  try {
    const resetUrl =
      `${FRONTEND_URL}/reset-password?token=${token}`;

    const mailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: "Reset Your Password - CodeSync IDE",

      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8" />
            <title>Reset Your Password</title>
          </head>

          <body
            style="
              font-family: Arial, sans-serif;
              max-width: 600px;
              margin: 0 auto;
              padding: 40px 20px;
              background-color: #f5f5f5;
            "
          >
            <div
              style="
                background-color: white;
                padding: 40px;
                border-radius: 12px;
              "
            >
              <h1 style="color: #4F46E5;">
                Reset Your Password
              </h1>

              <p>Hello ${name},</p>

              <p>
                We received a request to reset your password.
                Click the button below to set a new password.
              </p>

              <a
                href="${resetUrl}"
                style="
                  display: inline-block;
                  background-color: #4F46E5;
                  color: white;
                  padding: 12px 24px;
                  text-decoration: none;
                  border-radius: 6px;
                  margin: 20px 0;
                "
              >
                Reset Password
              </a>

              <p>
                If the button doesn't work, copy and paste
                this link into your browser:
              </p>

              <p
                style="
                  color: #4F46E5;
                  word-break: break-all;
                "
              >
                ${resetUrl}
              </p>

              <p>
                This reset link will expire in 1 hour.
              </p>

              <hr
                style="
                  border: 1px solid #E5E7EB;
                  margin: 20px 0;
                "
              />

              <p
                style="
                  color: #6B7280;
                  font-size: 14px;
                "
              >
                If you didn't request a password reset,
                please ignore this email.
              </p>
            </div>
          </body>
        </html>
      `,
    };

    await transporter.sendMail(mailOptions);

    console.log("✅ Password reset email sent to:", email);
    console.log("🔗 Reset URL:", resetUrl);

    return {
      success: true,
    };
  } catch (error) {
    console.error("❌ Password reset email error:", error);

    return {
      success: false,
      error: error.message,
    };
  }
};

// Send welcome email (ONLY ON FIRST LOGIN)
export const sendWelcomeEmail = async (email, name) => {
  try {
    const mailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: "Welcome to CodeSync IDE 🎉",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8" />
            <title>Welcome</title>
          </head>

          <body
            style="
              font-family: Arial, sans-serif;
              max-width: 600px;
              margin: 0 auto;
              padding: 40px 20px;
              background-color: #f5f5f5;
            "
          >
            <div
              style="
                background-color: white;
                padding: 40px;
                border-radius: 12px;
              "
            >
              <h1 style="color: #4F46E5;">
                Welcome aboard, ${name}! 🚀
              </h1>

              <p style="font-size: 16px; line-height: 1.6;">
                Your email is verified and your account is ready to go.
                We're excited to have you as part of the CodeSync IDE community!
              </p>

              <p style="font-size: 16px; line-height: 1.6;">
                Here's what you can do next:
              </p>

              <ul style="font-size: 16px; line-height: 1.8; padding-left: 20px;">
                <li>✨ Create your first project</li>
                <li>💻 Start coding in your browser</li>
                <li>👥 Collaborate with teammates</li>
                <li>📁 Manage your files and folders</li>
              </ul>

              <p style="font-size: 16px; line-height: 1.6; margin-top: 20px;">
                We're here to help you build amazing things. If you have any
                questions, just reply to this email — we'd love to hear from you!
              </p>

              <hr
                style="
                  border: 1px solid #E5E7EB;
                  margin: 30px 0 20px 0;
                "
              />

              <p
                style="
                  color: #6B7280;
                  font-size: 14px;
                  line-height: 1.6;
                "
              >
                Happy coding!<br />
                <strong style="color: #4F46E5;">The CodeSync IDE Team</strong>
              </p>
            </div>
          </body>
        </html>
      `,
    };

    await transporter.sendMail(mailOptions);

    console.log("✅ Welcome email sent to:", email);

    return {
      success: true,
    };
  } catch (error) {
    console.error("❌ Welcome email error:", error);

    return {
      success: false,
      error: error.message,
    };
  }
};

// ============ UPDATED: Send login alert email ============
// IP removed | Reset Password link removed | Red Alert kept as plain text
export const sendLoginAlertEmail = async (email, name, timestamp) => {
  try {
    const mailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: "🔐 New Login to Your CodeSync IDE Account",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8" />
            <title>New Login Alert</title>
          </head>

          <body
            style="
              font-family: Arial, sans-serif;
              max-width: 600px;
              margin: 0 auto;
              padding: 40px 20px;
              background-color: #f5f5f5;
            "
          >
            <div
              style="
                background-color: white;
                padding: 40px;
                border-radius: 12px;
              "
            >
              <h1 style="color: #4F46E5;">
                🔐 New Login Detected
              </h1>

              <p>Hello ${name},</p>

              <p style="font-size: 16px; line-height: 1.6;">
                We noticed a new login to your CodeSync IDE account.
              </p>

              <div
                style="
                  background-color: #F3F4F6;
                  padding: 16px;
                  border-radius: 8px;
                  margin: 20px 0;
                "
              >
                <p style="margin: 4px 0;">
                  <strong>📅 Time:</strong> ${timestamp}
                </p>
              </div>

              <p style="font-size: 16px; line-height: 1.6;">
                If this was you, you can safely ignore this email.
              </p>

              <!-- RED ALERT - WITHOUT LINK -->
              <p style="font-size: 16px; line-height: 1.6; color: #DC2626; font-weight: 500;">
                ⚠️ If you didn't log in, please reset your password immediately and contact our support team.
              </p>
              <!-- END RED ALERT -->

              <hr
                style="
                  border: 1px solid #E5E7EB;
                  margin: 30px 0 20px 0;
                "
              />

              <p
                style="
                  color: #6B7280;
                  font-size: 14px;
                  line-height: 1.6;
                "
              >
                Stay safe,<br />
                <strong style="color: #4F46E5;">The CodeSync IDE Team</strong>
              </p>
            </div>
          </body>
        </html>
      `,
    };

    await transporter.sendMail(mailOptions);

    console.log("✅ Login alert email sent to:", email);

    return {
      success: true,
    };
  } catch (error) {
    console.error("❌ Login alert email error:", error);

    return {
      success: false,
      error: error.message,
    };
  }
};
// ============ END UPDATED ============

// ============ UPDATED DEFAULT EXPORT ============
export default {
  sendVerificationEmail,
  sendResetPasswordEmail,
  sendWelcomeEmail,
  sendLoginAlertEmail,
};
// ============ END UPDATED ============