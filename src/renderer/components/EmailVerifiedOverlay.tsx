import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Full-screen overlay shown when the Electron app receives the
 * "email-verified" IPC event (triggered by the codesync://verified
 * deep link from codesync-auth-web after successful verification).
 * Mounted at the app root so it reacts regardless of the current screen.
 */
const EmailVerifiedOverlay: React.FC = () => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!window.electronAPI?.onEmailVerified) {
      console.warn("electronAPI.onEmailVerified is not available");
      return;
    }

    const unsubscribe = window.electronAPI.onEmailVerified(() => {
      setVisible(true);

      const timer = setTimeout(() => {
        setVisible(false);
        navigate("/login", { replace: true });
      }, 5000);

      return () => clearTimeout(timer);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [navigate]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center backdrop-blur-md"
      style={{ backgroundColor: "rgba(9, 9, 11, 0.75)" }}
    >
      <div
        className="flex w-full max-w-sm flex-col items-center rounded-2xl border px-8 py-10 text-center shadow-2xl animate-fadeIn"
        style={{ backgroundColor: "#18181B", borderColor: "#27272A" }}
      >
        <div
          className="mb-6 h-14 w-14 rounded-full border-4 animate-spin"
          style={{ borderColor: "#27272A", borderTopColor: "#2563EB" }}
        />
        <h2 className="mb-2 text-lg font-bold text-white">
          Email verified successfully
        </h2>
        <p className="text-sm" style={{ color: "#A1A1AA" }}>
          Redirecting to login...
        </p>
      </div>
    </div>
  );
};

export default EmailVerifiedOverlay;