import React from "react";
import { X, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface GuestModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureName?: string;
}

const GuestModal: React.FC<GuestModalProps> = ({
  isOpen,
  onClose,
  featureName = "this feature",
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const handleLogin = () => {
    onClose();
    navigate("/login");
  };

  const handleSignUp = () => {
    onClose();
    navigate("/signup");
  };

  const handleContinueAsGuest = () => {
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div
        className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full mx-4 overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <AlertCircle size={20} className="text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-primary">
                Login Required
              </h3>
              <p className="text-xs text-secondary">
                You're currently using Guest Mode
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors duration-150"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4">
          <p className="text-sm text-secondary leading-relaxed">
            You're using{" "}
            <span className="text-primary font-medium">Guest Mode</span>. Create
            an account or sign in to{" "}
            <span className="text-primary font-medium">{featureName}</span> and
            access all features.
          </p>

          <div className="mt-4 p-3 bg-btn-hover rounded-lg border border-border">
            <ul className="space-y-1.5 text-xs text-secondary">
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Save projects
                permanently
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Collaborate with team
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Cloud sync
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">✓</span> Premium features
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex flex-col gap-2">
          <button
            onClick={handleLogin}
            className="w-full h-10 rounded-md bg-primary hover:bg-primary/90 text-background text-sm font-semibold transition-all duration-150 hover:scale-[1.02] active:scale-[0.99]"
          >
            Sign In
          </button>
          <button
            onClick={handleSignUp}
            className="w-full h-10 rounded-md bg-transparent hover:bg-btn-hover border border-border text-primary text-sm font-semibold transition-all duration-150 hover:scale-[1.02] active:scale-[0.99]"
          >
            Create Account
          </button>
          <button
            onClick={handleContinueAsGuest}
            className="w-full h-8 text-xs text-secondary/60 hover:text-secondary transition-colors duration-150"
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
};

export default GuestModal;
