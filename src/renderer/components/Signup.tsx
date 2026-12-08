import React, { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { useAuth } from "./AuthContext";

const Signup: React.FC = () => {
  const navigate = useNavigate();
  const { register, isLoading } = useAuth();

  const [formData, setFormData] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Password validation
  const [passwordChecks, setPasswordChecks] = useState({
    minLength: false,
    hasUppercase: false,
    hasLowercase: false,
    hasNumber: false,
    hasSpecial: false,
  });

  const validatePassword = (password: string) => {
    setPasswordChecks({
      minLength: password.length >= 8,
      hasUppercase: /[A-Z]/.test(password),
      hasLowercase: /[a-z]/.test(password),
      hasNumber: /[0-9]/.test(password),
      hasSpecial: /[^A-Za-z0-9]/.test(password),
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === "password") {
      validatePassword(value);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    const { fullName, username, email, password, confirmPassword } = formData;

    // Validation
    if (!fullName || !email || !password || !confirmPassword) {
      setError("Please fill in all required fields");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    // Check all password requirements
    const allChecksPassed = Object.values(passwordChecks).every(
      (check) => check,
    );
    if (!allChecksPassed) {
      setError("Please meet all password requirements");
      return;
    }

    try {
      await register({ fullName, username, email, password, confirmPassword });
      setSuccess(true);
      // Navigate to verification pending page after 2 seconds
      setTimeout(() => {
        navigate("/verify-email-pending");
      }, 2000);
    } catch (err: any) {
      setError(err.message || "Registration failed. Please try again.");
    }
  };

  const getCheckIcon = (passed: boolean) => {
    if (passed) {
      return <CheckCircle size={14} className="text-green-500" />;
    }
    return <XCircle size={14} className="text-red-500" />;
  };

  if (success) {
    return (
      <div className="h-screen w-screen flex flex-col bg-background text-primary overflow-hidden">
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="text-center animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={32} className="text-green-500" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Account Created!</h2>
            <p className="text-secondary text-sm">
              Please check your email to verify your account.
            </p>
            <p className="text-secondary/60 text-xs mt-4">
              Redirecting to verification page...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-primary overflow-hidden">

      <div className="flex-1 flex items-center justify-center px-4 py-8 overflow-y-auto">
        <div className="w-full max-w-[420px] animate-fadeIn">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-primary tracking-tight mb-2">
              Create Account
            </h1>
            <p className="text-sm text-secondary">
              Start coding together with your team
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 rounded-md bg-red-500/10 border border-red-500/20 flex items-start gap-2">
              <AlertCircle
                size={16}
                className="text-red-500 flex-shrink-0 mt-0.5"
              />
              <span className="text-sm text-red-500">{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            {/* Full Name */}
            <div>
              <label
                htmlFor="fullName"
                className="block text-sm font-medium text-secondary mb-1.5"
              >
                Full Name *
              </label>
              <div className="relative">
                <User
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                />
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  value={formData.fullName}
                  onChange={handleInputChange}
                  placeholder="John Doe"
                  className="w-full h-11 pl-10 pr-3 rounded-md bg-card border border-border text-primary text-sm placeholder:text-secondary/50 focus:outline-none focus:border-primary transition-colors duration-150"
                  disabled={isLoading}
                />
              </div>
            </div>

            {/* Username (Optional) */}
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-medium text-secondary mb-1.5"
              >
                Username <span className="text-secondary/50">(optional)</span>
              </label>
              <div className="relative">
                <User
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                />
                <input
                  id="username"
                  name="username"
                  type="text"
                  value={formData.username}
                  onChange={handleInputChange}
                  placeholder="johndoe"
                  className="w-full h-11 pl-10 pr-3 rounded-md bg-card border border-border text-primary text-sm placeholder:text-secondary/50 focus:outline-none focus:border-primary transition-colors duration-150"
                  disabled={isLoading}
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-secondary mb-1.5"
              >
                Email Address *
              </label>
              <div className="relative">
                <Mail
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-10 pr-3 rounded-md bg-card border border-border text-primary text-sm placeholder:text-secondary/50 focus:outline-none focus:border-primary transition-colors duration-150"
                  disabled={isLoading}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-secondary mb-1.5"
              >
                Password *
              </label>
              <div className="relative">
                <Lock
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder="Create a strong password"
                  className="w-full h-11 pl-10 pr-10 rounded-md bg-card border border-border text-primary text-sm placeholder:text-secondary/50 focus:outline-none focus:border-primary transition-colors duration-150"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary transition-colors duration-150"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Password Requirements */}
            {formData.password && (
              <div className="bg-card/50 rounded-md p-3 space-y-1.5">
                <p className="text-xs font-medium text-secondary mb-1">
                  Password Requirements:
                </p>
                <div className="flex items-center gap-2 text-xs">
                  {getCheckIcon(passwordChecks.minLength)}
                  <span
                    className={
                      passwordChecks.minLength
                        ? "text-green-500"
                        : "text-secondary/70"
                    }
                  >
                    At least 8 characters
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {getCheckIcon(passwordChecks.hasUppercase)}
                  <span
                    className={
                      passwordChecks.hasUppercase
                        ? "text-green-500"
                        : "text-secondary/70"
                    }
                  >
                    One uppercase letter
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {getCheckIcon(passwordChecks.hasLowercase)}
                  <span
                    className={
                      passwordChecks.hasLowercase
                        ? "text-green-500"
                        : "text-secondary/70"
                    }
                  >
                    One lowercase letter
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {getCheckIcon(passwordChecks.hasNumber)}
                  <span
                    className={
                      passwordChecks.hasNumber
                        ? "text-green-500"
                        : "text-secondary/70"
                    }
                  >
                    One number
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {getCheckIcon(passwordChecks.hasSpecial)}
                  <span
                    className={
                      passwordChecks.hasSpecial
                        ? "text-green-500"
                        : "text-secondary/70"
                    }
                  >
                    One special character
                  </span>
                </div>
              </div>
            )}

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-secondary mb-1.5"
              >
                Confirm Password *
              </label>
              <div className="relative">
                <Lock
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                />
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                  placeholder="Confirm your password"
                  className="w-full h-11 pl-10 pr-10 rounded-md bg-card border border-border text-primary text-sm placeholder:text-secondary/50 focus:outline-none focus:border-primary transition-colors duration-150"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary transition-colors duration-150"
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
              {formData.confirmPassword &&
                formData.password !== formData.confirmPassword && (
                  <p className="text-xs text-red-500 mt-1">
                    Passwords do not match
                  </p>
                )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 rounded-md bg-primary hover:bg-primary/90 text-background font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-150 hover:scale-[1.02] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-background border-t-transparent rounded-full animate-spin" />
                  Creating account...
                </>
              ) : (
                <>
                  Create Account
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* Sign In Link */}
          <div className="mt-6 text-center">
            <span className="text-sm text-secondary">
              Already have an account?{" "}
              <Link
                to="/login"
                className="text-primary hover:text-primary/80 font-medium transition-colors duration-150"
              >
                Sign in
              </Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;
