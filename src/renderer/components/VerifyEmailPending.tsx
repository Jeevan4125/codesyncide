import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, RefreshCw, ArrowRight } from "lucide-react";
import { useAuth } from "./AuthContext";

const VerifyEmailPending: React.FC = () => {
  const { user } = useAuth();

  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [resendError, setResendError] = useState("");

  const handleResend = async () => {
    setResending(true);
    setResendError("");
    setResendSuccess(false);

    try {
      /*
       * Add your resend verification API here.
       *
       * Example:
       *
       * await api.post("/auth/resend-verification", {
       *   email: user?.email,
       * });
       */

      // Temporary success state
      setResendSuccess(true);

      setTimeout(() => {
        setResendSuccess(false);
      }, 5000);
    } catch (error: any) {
      setResendError(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to resend verification email"
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-primary overflow-hidden">
      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[440px] text-center animate-fadeIn">

          {/* Email Icon */}
          <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-6">
            <Mail
              size={40}
              className="text-primary"
            />
          </div>

          {/* Heading */}
          <h1 className="text-2xl font-bold text-primary tracking-tight mb-3">
            Verify Your Email
          </h1>

          {/* Description */}
          <p className="text-secondary text-sm mb-2">
            We've sent a verification link to
          </p>

          {/* Email */}
          <p className="text-primary font-medium mb-6 break-all">
            {user?.email || "your email address"}
          </p>

          {/* Information Box */}
          <div className="bg-card/50 rounded-md p-4 mb-6 border border-border">
            <p className="text-sm text-secondary/80">
              Please check your inbox and click the verification link to
              activate your account.
            </p>
          </div>

          {/* Resend Success */}
          {resendSuccess && (
            <div className="mb-4 p-3 rounded-md bg-green-500/10 border border-green-500/20">
              <p className="text-sm text-green-500">
                Verification email resent successfully!
              </p>
            </div>
          )}

          {/* Resend Error */}
          {resendError && (
            <div className="mb-4 p-3 rounded-md bg-red-500/10 border border-red-500/20">
              <p className="text-sm text-red-500">
                {resendError}
              </p>
            </div>
          )}

          {/* Buttons */}
          <div className="space-y-3">

            {/* Resend Verification Email */}
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="w-full h-11 rounded-md bg-card border border-border hover:bg-btn-hover text-primary text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resending ? (
                <>
                  <RefreshCw
                    size={16}
                    className="animate-spin"
                  />
                  Sending...
                </>
              ) : (
                <>
                  <RefreshCw size={16} />
                  Resend Verification Email
                </>
              )}
            </button>

            {/* Redirect to Sign In */}
            <Link
              to="/login"
              className="block w-full h-11 rounded-md bg-primary hover:bg-primary/90 text-background text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-150 hover:scale-[1.02] active:scale-[0.99]"
            >
              Redirect to Sign In
              <ArrowRight size={16} />
            </Link>

            {/* Sign Out */}
            <Link
              to="/logout"
              className="block text-sm text-secondary/70 hover:text-secondary transition-colors duration-150"
            >
              Sign out
            </Link>

          </div>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailPending;