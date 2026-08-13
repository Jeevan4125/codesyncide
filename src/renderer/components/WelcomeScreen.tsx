import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import {
  Users,
  Sparkles,
  SquareCode,
  Cloud,
  Code2,
  ArrowRight,
} from "lucide-react";
import CodeEditorPanel from "./CodeEditorPanel";
import FeatureCard from "./FeatureCard";
import Footer from "./Footer";

const WelcomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, continueAsGuest } = useAuth();

  // Redirect to /app if already authenticated
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate("/app");
    }
  }, [isAuthenticated, isLoading, navigate]);

  const handleSignIn = () => {
    navigate("/login");
  };

  const handleSignUp = () => {
    navigate("/signup");
  };

  const handleContinueAsGuest = async () => {
    try {
      await continueAsGuest();
      navigate("/app");
    } catch (error) {
      console.error("Failed to continue as guest:", error);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-background overflow-hidden">
      <div className="flex-1 flex items-center overflow-hidden">
        <div className="w-full h-full flex items-center gap-16 px-16 max-w-[1600px] mx-auto py-6">
          {/* Left / Main content */}
          <div className="flex-[1.05] flex flex-col items-start justify-center animate-fadeIn">
            {/* WELCOME badge */}
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-9 h-9 rounded-md bg-card border border-border flex items-center justify-center">
                <Code2 size={16} className="text-primary" strokeWidth={2} />
              </div>
              <span className="text-xs font-semibold text-secondary tracking-[0.15em]">
                WELCOME
              </span>
            </div>

            {/* App name */}
            <h1 className="text-[38px] leading-tight font-bold text-primary tracking-tight mb-3">
              Collaborative Cloud IDE
            </h1>

            {/* Tagline */}
            <p className="text-base text-secondary mb-3">
              Code Together. Build Faster. Collaborate Smarter.
            </p>

            {/* Description */}
            <p className="text-sm text-secondary leading-relaxed max-w-[480px] mb-6">
              A professional cloud-based collaborative development environment
              that enables teams to write, edit, debug, and manage code together
              in real time.
            </p>

            {/* Primary actions */}
            <div className="flex items-center gap-3 mb-2.5">
              <button
                onClick={handleSignIn}
                className="h-11 px-6 rounded-md bg-btn hover:bg-btn-hover border border-border text-primary text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-150 hover:scale-[1.02] active:scale-[0.99]"
              >
                Sign In
                <ArrowRight size={15} strokeWidth={2} />
              </button>
              <button
                onClick={handleSignUp}
                className="h-11 px-6 rounded-md bg-transparent hover:bg-btn-hover border border-border text-primary text-sm font-semibold flex items-center justify-center transition-all duration-150 hover:scale-[1.02] active:scale-[0.99]"
              >
                Create Account
              </button>
            </div>

            {/* Guest option */}
            <button
              onClick={handleContinueAsGuest}
              className="text-sm text-secondary hover:text-primary transition-colors duration-150 mb-6 flex items-center gap-1.5"
            >
              Continue as Guest
              <ArrowRight size={13} />
            </button>

            {/* Feature cards */}
            <div className="grid grid-cols-2 gap-3 w-full max-w-[620px]">
              <FeatureCard
                icon={Users}
                title="Real-Time Collaboration"
                description="Edit and review code together with your team, live."
                delay={80}
              />
              <FeatureCard
                icon={Sparkles}
                title="AI Coding Assistant"
                description="Context-aware completions, refactors, and reviews."
                delay={140}
              />
              <FeatureCard
                icon={SquareCode}
                title="Integrated Terminal"
                description="Run commands without leaving your workspace."
                delay={200}
              />
              <FeatureCard
                icon={Cloud}
                title="Cloud Workspace"
                description="Your environment, synced and available anywhere."
                delay={260}
              />
            </div>
          </div>

          {/* Right / Code editor panel */}
          <div className="flex-[0.95] hidden lg:flex items-center justify-center">
            <CodeEditorPanel />
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default WelcomeScreen;
