import React, { useEffect, useState } from "react";
import {
  Minus,
  Square,
  X,
  Copy,
  Code2,
  Settings,
  ChevronDown,
  LogOut,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";

// Safe way to access electronAPI
const getElectronAPI = () => {
  const api = (window as any).electronAPI;
  if (!api) {
    console.warn("electronAPI not available");
    return null;
  }
  return api;
};

const TitleBar: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, isGuest, logout } = useAuth();
  const [isMaximized, setIsMaximized] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  useEffect(() => {
    const electronAPI = getElectronAPI();

    if (electronAPI) {
      electronAPI
        .isMaximized()
        .then((result: boolean) => {
          console.log("Initial maximized state:", result);
          setIsMaximized(result);
        })
        .catch((error: Error) => {
          console.error("Failed to get maximized state:", error);
        });

      const unsubscribe = electronAPI.onMaximizeChange((val: boolean) => {
        console.log("Maximize state changed:", val);
        setIsMaximized(val);
      });

      return () => {
        if (unsubscribe) unsubscribe();
      };
    } else {
      console.warn("electronAPI not available - running in browser?");
    }
  }, []);

  const handleMinimize = () => {
    console.log("TitleBar: Minimize button clicked");
    const electronAPI = getElectronAPI();
    if (electronAPI) {
      try {
        electronAPI.minimize();
      } catch (error) {
        console.error("Failed to minimize:", error);
      }
    }
  };

  const handleMaximize = () => {
    console.log("TitleBar: Maximize button clicked");
    const electronAPI = getElectronAPI();
    if (electronAPI) {
      try {
        electronAPI.maximize();
      } catch (error) {
        console.error("Failed to maximize:", error);
      }
    }
  };

  const handleClose = () => {
    console.log("TitleBar: Close button clicked");
    const electronAPI = getElectronAPI();
    if (electronAPI) {
      try {
        electronAPI.close();
      } catch (error) {
        console.error("Failed to close:", error);
      }
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
    setShowUserMenu(false);
  };

  const handleProfile = () => {
    setShowUserMenu(false);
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
    return "";
  };

  const showUserMenuButton = isAuthenticated && !isGuest;

  return (
    <div className="drag h-9 w-full bg-topbar border-b border-border flex items-center justify-between select-none flex-shrink-0">
      {/* Left side - App name restored */}
      <div className="flex items-center gap-2 pl-3">
        <div className="w-5 h-5 rounded-[4px] bg-card border border-border flex items-center justify-center flex-shrink-0">
          <Code2 size={11} className="text-primary" strokeWidth={2.25} />
        </div>
        <span className="text-xs text-secondary font-medium tracking-wide">
          Collaborative Cloud IDE
        </span>
        {isGuest && (
          <span className="ml-2 px-2 py-0.5 text-[10px] bg-card border border-border rounded text-secondary/70">
            Guest
          </span>
        )}
      </div>

      <div className="flex items-center h-full">
        {/* User Menu - Only show for authenticated users (not guests) */}
        {showUserMenuButton && (
          <div className="relative no-drag">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-2 px-3 h-9 hover:bg-[#3A3D41] transition-colors duration-150"
              aria-label="User menu"
              title="User Menu"
            >
              <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
                <span className="text-xs font-semibold text-primary">
                  {getUserInitials()}
                </span>
              </div>
              <span className="text-xs text-secondary max-w-[80px] truncate">
                {getUserDisplayName()}
              </span>
              <ChevronDown size={12} className="text-secondary" />
            </button>

            {/* Dropdown Menu */}
            {showUserMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowUserMenu(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-48 bg-card border border-border rounded-md shadow-lg z-50 overflow-hidden">
                  <div className="px-3 py-2 border-b border-border">
                    <p className="text-xs font-medium text-primary truncate">
                      {getUserDisplayName()}
                    </p>
                    <p className="text-xs text-secondary/70 truncate">
                      {getUserEmail()}
                    </p>
                  </div>
                  <button
                    onClick={handleProfile}
                    className="w-full px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover transition-colors duration-150 flex items-center gap-2"
                    title="Profile Settings"
                  >
                    <Settings size={14} />
                    Profile Settings
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full px-3 py-2 text-left text-xs text-red-500 hover:bg-red-500/10 transition-colors duration-150 flex items-center gap-2"
                    title="Sign Out"
                  >
                    <LogOut size={14} />
                    Sign Out
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Window Controls */}
        <button
          onClick={handleMinimize}
          className="no-drag h-9 w-11 flex items-center justify-center hover:bg-[#3A3D41] transition-colors duration-150"
          aria-label="Minimize"
          title="Minimize"
        >
          <Minus size={14} className="text-secondary" />
        </button>
        <button
          onClick={handleMaximize}
          className="no-drag h-9 w-11 flex items-center justify-center hover:bg-[#3A3D41] transition-colors duration-150"
          aria-label="Maximize"
          title={isMaximized ? "Restore Down" : "Maximize"}
        >
          {isMaximized ? (
            <Copy size={12} className="text-secondary" />
          ) : (
            <Square size={11} className="text-secondary" />
          )}
        </button>
        <button
          onClick={handleClose}
          className="no-drag h-9 w-11 flex items-center justify-center hover:bg-[#E81123] transition-colors duration-150 group"
          aria-label="Close"
          title="Close"
        >
          <X size={14} className="text-secondary group-hover:text-white" />
        </button>
      </div>
    </div>
  );
};

export default TitleBar;
