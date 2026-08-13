import React, { useEffect, useState } from "react";
import {
  Play,
  GitBranch,
  User,
  FolderOpen,
  ChevronDown,
  Terminal,
  Settings,
  LogOut,
  UserIcon,
  Sparkles,
  SplitSquareHorizontal,
  SplitSquareVertical,
} from "lucide-react";
import { useAuth } from "../AuthContext";
import { useNavigate } from "react-router-dom";
import { SplitViewManager, SplitDirection } from "./EditorManager/SplitViewManager";

interface TopNavProps {
  onToggleAI?: () => void;
}

const TopNav: React.FC<TopNavProps> = ({ onToggleAI }) => {
  const { user, isGuest, logout } = useAuth();
  const navigate = useNavigate();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [splitDirection, setSplitDirection] = useState<SplitDirection>(
    () => SplitViewManager.getState().direction,
  );

  // Keep the button "active" styling in sync with the current split layout,
  // regardless of what triggered the change (this button, a keyboard
  // shortcut, or the Command Palette).
  useEffect(() => {
    return SplitViewManager.subscribe((state) => {
      setSplitDirection(state.direction);
    });
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const getUserInitials = () => {
    if (isGuest) return "GU";
    if (user && "full_name" in user && user.full_name) {
      const names = user.full_name.split(" ");
      return names
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
    }
    return "U";
  };

  const getUserDisplayName = () => {
    if (isGuest) return "Guest User";
    if (user && "full_name" in user && user.full_name) {
      return user.full_name;
    }
    return "User";
  };

  const getUserEmail = () => {
    if (isGuest) return "guest@temporary.local";
    if (user && "email" in user && user.email) {
      return user.email;
    }
    return "user@example.com";
  };

  return (
    <div className="h-10 bg-card border-b border-border flex items-center justify-between px-4 flex-shrink-0 no-drag">
      {/* Left - Project Info */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-sm">
          <FolderOpen size={16} className="text-secondary" />
          <span className="text-primary font-medium">my-project</span>
          <span className="text-secondary/50 text-xs">(main)</span>
          {isGuest && (
            <span className="ml-2 px-2 py-0.5 text-[9px] bg-primary/20 text-primary rounded-full font-medium">
              Guest
            </span>
          )}
        </div>
      </div>

      {/* Center - Actions */}
      <div className="flex items-center gap-2">
        <button
          className="h-7 px-3 rounded bg-primary/20 hover:bg-primary/30 text-primary text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
          title="Run the current file"
        >
          <Play size={14} />
          Run
        </button>
        <button
          className="h-7 px-2 rounded hover:bg-btn-hover text-secondary text-xs flex items-center gap-1 transition-colors duration-150"
          title="Current branch: main"
        >
          <GitBranch size={14} />
          <span>main</span>
          <ChevronDown size={12} />
        </button>

        {/* AI Toggle Button */}
        <button
          onClick={onToggleAI}
          className="h-7 px-3 rounded bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium flex items-center gap-1.5 transition-all duration-150 border border-primary/20"
          title="Toggle AI Assistant (Ctrl+Shift+A)"
        >
          <Sparkles size={14} />
          <span>AI</span>
        </button>
      </div>

      {/* Right - User Controls */}
      <div className="flex items-center gap-2">
        
        {/* --- REPLACED NOTIFICATION BELL WITH SPLIT EDITOR GROUP --- */}
        <div className="flex items-center gap-0.5 rounded px-0.5">
          <button
            onClick={() => SplitViewManager.splitRight()}
            className={`p-1.5 rounded hover:bg-btn-hover transition-colors duration-150 ${
              splitDirection === "right"
                ? "text-primary bg-primary/10"
                : "text-secondary"
            }`}
            title="Split Editor Right"
          >
            <SplitSquareHorizontal size={16} />
          </button>
          <button
            onClick={() => SplitViewManager.splitDown()}
            className={`p-1.5 rounded hover:bg-btn-hover transition-colors duration-150 ${
              splitDirection === "down"
                ? "text-primary bg-primary/10"
                : "text-secondary"
            }`}
            title="Split Editor Down"
          >
            <SplitSquareVertical size={16} />
          </button>
        </div>
        {/* -------------------------------------------------------- */}

        {/* User Menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 p-1 rounded hover:bg-btn-hover transition-colors duration-150"
            title="User Menu"
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center ${
                isGuest ? "bg-secondary/30" : "bg-primary/20"
              }`}
            >
              <span
                className={`text-xs font-semibold ${isGuest ? "text-secondary" : "text-primary"}`}
              >
                {getUserInitials()}
              </span>
            </div>
          </button>

          {showUserMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowUserMenu(false)}
              />
              <div className="absolute right-0 top-full mt-1 w-56 bg-card border border-border rounded-md shadow-lg z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-border">
                  <p className="text-xs font-medium text-primary truncate">
                    {getUserDisplayName()}
                    {isGuest && (
                      <span className="ml-2 px-1.5 py-0.5 text-[8px] bg-secondary/20 text-secondary rounded-full font-medium">
                        Guest
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-secondary/70 truncate">
                    {getUserEmail()}
                  </p>
                </div>
                <button
                  className="w-full px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover transition-colors duration-150 flex items-center gap-2"
                  onClick={() => {
                    setShowUserMenu(false);
                    if (isGuest) {
                      navigate("/login");
                    }
                  }}
                  title="Profile"
                >
                  <UserIcon size={14} />
                  Profile
                </button>
                <button
                  className="w-full px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover transition-colors duration-150 flex items-center gap-2"
                  onClick={() => {
                    setShowUserMenu(false);
                    if (isGuest) {
                      navigate("/login");
                    }
                  }}
                  title="Settings"
                >
                  <Settings size={14} />
                  Settings
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full px-3 py-2 text-left text-xs text-red-500 hover:bg-red-500/10 transition-colors duration-150 flex items-center gap-2 border-t border-border"
                  title="Sign Out"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TopNav;