import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { useAuth } from "./AuthContext";

const VerifyEmail: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { verifyEmail, user } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get("token");

    if (!token) {
      setStatus("error");
      setMessage("Invalid verification link");
      return;
    }

    const handleVerification = async () => {
      try {
        await verifyEmail(token);
        setStatus("success");
        setMessage("Email verified successfully!");
        setTimeout(() => {
          navigate("/");
        }, 2000);
      } catch (error: any) {
        setStatus("error");
        setMessage(error.message || "Email verification failed");
      }
    };

    handleVerification();
  }, [location, verifyEmail, navigate]);

  const renderContent = () => {
    if (status === "loading") {
      return (
        <>
          <Loader2 size={48} className="text-primary animate-spin mb-4" />
          <h2 className="text-2xl font-bold mb-2">Verifying Your Email</h2>
          <p className="text-secondary text-sm">
            Please wait while we verify your email address...
          </p>
        </>
      );
    }

    if (status === "success") {
      return (
        <>
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mb-4">
            <CheckCircle size={32} className="text-green-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Email Verified!</h2>
          <p className="text-secondary text-sm mb-6">
            Your email has been verified successfully.
          </p>
          <p className="text-secondary/60 text-xs">
            Redirecting to your workspace...
          </p>
        </>
      );
    }

    if (status === "error") {
      return (
        <>
          <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
            <AlertCircle size={32} className="text-red-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Verification Failed</h2>
          <p className="text-secondary text-sm mb-6">
            {message || "Unable to verify your email. Please try again."}
          </p>
          <div className="flex gap-3 justify-center">
            <Link
              to="/"
              className="px-4 py-2 rounded-md bg-primary text-background text-sm font-semibold hover:bg-primary/90 transition-colors duration-150"
            >
              Go Home
            </Link>
            <button
              onClick={() => navigate("/resend-verification")}
              className="px-4 py-2 rounded-md bg-card border border-border text-primary text-sm font-semibold hover:bg-btn-hover transition-colors duration-150"
            >
              Resend Email
            </button>
          </div>
        </>
      );
    }

    return null;
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-primary overflow-hidden">
      <div className="flex-1 flex items-center justify-center px-4">
        <div className="text-center animate-fadeIn">{renderContent()}</div>
      </div>
    </div>
  );
};

export default VerifyEmail;
