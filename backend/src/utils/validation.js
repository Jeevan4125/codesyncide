import { z } from "zod";

// Password validation rules
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(
    /[^A-Za-z0-9]/,
    "Password must contain at least one special character",
  );

// User registration validation
export const registerSchema = z
  .object({
    fullName: z
      .string()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name cannot exceed 100 characters"),

    username: z
      .string()
      .optional()
      .refine((val) => !val || /^[a-zA-Z0-9_]{3,30}$/.test(val), {
        message:
          "Username must be 3-30 characters and contain only letters, numbers, and underscores",
      }),

    email: z.string().email("Please provide a valid email address"),

    password: passwordSchema,

    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

// Login validation
export const loginSchema = z.object({
  email: z.string().email("Please provide a valid email address"),
  password: z.string().min(1, "Password is required"),
});

// Forgot password validation
export const forgotPasswordSchema = z.object({
  email: z.string().email("Please provide a valid email address"),
});

// Reset password validation
export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

// Update profile validation
export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name cannot exceed 100 characters")
    .optional(),
  username: z
    .string()
    .optional()
    .refine((val) => !val || /^[a-zA-Z0-9_]{3,30}$/.test(val), {
      message:
        "Username must be 3-30 characters and contain only letters, numbers, and underscores",
    }),
});

// Validation middleware
export const validate = (schema) => {
  return (req, res, next) => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      const errors = error.errors.map((err) => ({
        field: err.path[0],
        message: err.message,
      }));
      return res.status(400).json({
        success: false,
        errors,
      });
    }
  };
};

// Sanitize user data (remove sensitive fields)
export const sanitizeUser = (user) => {
  if (!user) return null;
  const {
    password_hash,
    verification_token,
    reset_password_token,
    ...safeUser
  } = user;
  return safeUser;
};
