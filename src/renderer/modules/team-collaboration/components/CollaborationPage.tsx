import React, { useState } from "react";
import {
  Users,
  Plus,
  Link,
  Sparkles,
  UsersRound,
  MessageSquare,
  ListChecks,
  Activity,
  Bell,
  FileCode,
  MousePointer2,
  Clock,
  Copy,
  BookOpen,
  Shield,
} from "lucide-react";
import CreateRoomModal from "./CreateRoomModal";
import JoinRoomModal from "./JoinRoomModal";
import { useCollaboration } from "../context/CollaborationContext";

interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
}

// ---- Theme-aware surface tokens ----
// All backgrounds/borders below read from the CSS variables that
// ThemeService.applyToDom() sets on document.documentElement
// (--vsc-side-bar-background, --vsc-side-bar-border, --vsc-foreground,
// --vsc-description-foreground, --vsc-accent-color, --vsc-side-bar-section-header-background)
// so this page re-themes instantly along with the rest of the app,
// exactly like SearchPanel.tsx does.

const FeatureCard: React.FC<FeatureCardProps> = ({
  icon,
  title,
  description,
}) => (
  <div
    className="p-3 rounded-lg transition-all duration-200 group"
    style={{
      border: "1px solid var(--vsc-side-bar-border)",
      backdropFilter: "blur(4px)",
      background: "var(--vsc-side-bar-section-header-background)",
    }}
    onMouseEnter={(e) => {
      (e.currentTarget as HTMLDivElement).style.borderColor =
        "var(--vsc-accent-color)";
    }}
    onMouseLeave={(e) => {
      (e.currentTarget as HTMLDivElement).style.borderColor =
        "var(--vsc-side-bar-border)";
    }}
  >
    <div className="flex items-start gap-2">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors"
        style={{ background: "color-mix(in srgb, var(--vsc-accent-color) 15%, transparent)" }}
      >
        <div style={{ color: "var(--vsc-accent-color)" }}>{icon}</div>
      </div>
      <div>
        <h4
          className="text-xs font-medium mb-0.5"
          style={{ color: "var(--vsc-foreground)" }}
        >
          {title}
        </h4>
        <p
          className="text-[9px]"
          style={{ color: "var(--vsc-description-foreground)", opacity: 0.7 }}
        >
          {description}
        </p>
      </div>
    </div>
  </div>
);

const CollaborationPage: React.FC = () => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const { isInRoom, isLoading } = useCollaboration();

  // If already in a room, don't render this page
  if (isInRoom) return null;

  const features = [
    {
      icon: <UsersRound size={16} />,
      title: "Real-time Collaboration",
      description: "Live editing with teammates",
    },
    {
      icon: <MousePointer2 size={16} />,
      title: "Live Cursor",
      description: "See everyone's cursor movement in real time",
    },
    {
      icon: <MessageSquare size={16} />,
      title: "Team Chat",
      description: "Instant messaging inside the IDE",
    },
    {
      icon: <ListChecks size={16} />,
      title: "Task Board",
      description: "Assign coding tasks to teammates",
    },
    {
      icon: <FileCode size={16} />,
      title: "Shared Workspace",
      description: "Everyone works on the same files",
    },
    {
      icon: <Shield size={16} />,
      title: "Role Management",
      description: "Owner / Editor / Viewer",
    },
    {
      icon: <Activity size={16} />,
      title: "Live Presence",
      description: "See who is online",
    },
    {
      icon: <Clock size={16} />,
      title: "Activity Timeline",
      description: "Track recent collaboration events",
    },
    {
      icon: <Bell size={16} />,
      title: "Smart Notifications",
      description: "Receive collaboration events instantly",
    },
  ];

  const quickActions = [
    {
      icon: <Plus size={14} />,
      label: "Create Room",
      onClick: () => setIsCreateModalOpen(true),
    },
    {
      icon: <Link size={14} />,
      label: "Join Room",
      onClick: () => setIsJoinModalOpen(true),
    },
    { icon: <Copy size={14} />, label: "Copy Invite Link", onClick: () => {} },
    { icon: <BookOpen size={14} />, label: "Documentation", onClick: () => {} },
  ];

  return (
    // ---- Glass-card shell, theme-driven ----
    // Uses --vsc-side-bar-background / --vsc-side-bar-border so it matches
    // whatever color theme is currently active, instead of a hardcoded
    // rgba(30,30,30,...) dark-only background.
    <div
      className="h-full flex flex-col overflow-y-auto"
      style={{
        background: "var(--vsc-side-bar-background)",
        backdropFilter: "blur(8px)",
        borderRadius: "12px",
        margin: "4px",
        border: "1px solid var(--vsc-side-bar-border)",
        boxShadow: "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)",
        color: "var(--vsc-foreground)",
      }}
    >
      {/* Header */}
      <div
        className="px-6 py-4 flex-shrink-0"
        style={{
          borderBottom: "1px solid var(--vsc-side-bar-border)",
          backdropFilter: "blur(4px)",
          background: "var(--vsc-side-bar-section-header-background)",
          borderTopLeftRadius: "12px",
          borderTopRightRadius: "12px",
        }}
      >
        <div className="flex items-center gap-2">
          <Users style={{ color: "var(--vsc-accent-color)" }} size={20} />
          <h1
            className="text-sm font-semibold"
            style={{ color: "var(--vsc-foreground)" }}
          >
            Collaboration Workspace
          </h1>
        </div>
        <p
          className="text-xs mt-0.5"
          style={{ color: "var(--vsc-description-foreground)", opacity: 0.7 }}
        >
          Collaborate with your teammates in real-time. Create a room or join an
          existing collaboration session.
        </p>
      </div>

      {/* Main Content */}
      <div className="flex-1 px-6 py-6 overflow-y-auto">
        {/* Create & Join Cards */}
        <div className="grid grid-cols-2 gap-4 max-w-3xl mx-auto mb-8">
          {/* Create Room Card */}
          <div
            className="rounded-xl p-6 transition-all duration-300 group"
            style={{
              border: "1px solid var(--vsc-side-bar-border)",
              backdropFilter: "blur(4px)",
              background: "var(--vsc-side-bar-section-header-background)",
            }}
          >
            <div className="flex items-center gap-3 mb-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors"
                style={{
                  background:
                    "color-mix(in srgb, var(--vsc-accent-color) 15%, transparent)",
                }}
              >
                <Plus size={20} style={{ color: "var(--vsc-accent-color)" }} />
              </div>
              <div>
                <h3
                  className="text-sm font-medium"
                  style={{ color: "var(--vsc-foreground)" }}
                >
                  Create Collaboration Room
                </h3>
                <p
                  className="text-[10px]"
                  style={{ color: "var(--vsc-description-foreground)", opacity: 0.6 }}
                >
                  Start a collaborative coding session
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="w-full py-2 rounded-lg text-xs font-medium transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
              style={{
                background:
                  "color-mix(in srgb, var(--vsc-accent-color) 12%, transparent)",
                color: "var(--vsc-accent-color)",
              }}
            >
              + Create Room
            </button>
          </div>

          {/* Join Room Card */}
          <div
            className="rounded-xl p-6 transition-all duration-300 group"
            style={{
              border: "1px solid var(--vsc-side-bar-border)",
              backdropFilter: "blur(4px)",
              background: "var(--vsc-side-bar-section-header-background)",
            }}
          >
            <div className="flex items-center gap-3 mb-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors"
                style={{
                  background:
                    "color-mix(in srgb, var(--vsc-accent-color) 15%, transparent)",
                }}
              >
                <Link size={20} style={{ color: "var(--vsc-accent-color)" }} />
              </div>
              <div>
                <h3
                  className="text-sm font-medium"
                  style={{ color: "var(--vsc-foreground)" }}
                >
                  Join Collaboration Room
                </h3>
                <p
                  className="text-[10px]"
                  style={{ color: "var(--vsc-description-foreground)", opacity: 0.6 }}
                >
                  Join using Room ID
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsJoinModalOpen(true)}
              className="w-full py-2 rounded-lg text-xs font-medium transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
              style={{
                background:
                  "color-mix(in srgb, var(--vsc-accent-color) 12%, transparent)",
                color: "var(--vsc-accent-color)",
              }}
            >
              Join Room
            </button>
          </div>
        </div>

        {/* Features Grid */}
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles size={16} style={{ color: "var(--vsc-accent-color)" }} />
            <h3
              className="text-xs font-medium"
              style={{ color: "var(--vsc-foreground)" }}
            >
              ✨ Collaboration Capabilities
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {features.map((feature, index) => (
              <FeatureCard key={index} {...feature} />
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div
          className="max-w-4xl mx-auto mt-6 pt-4"
          style={{ borderTop: "1px solid var(--vsc-side-bar-border)" }}
        >
          <div className="flex items-center gap-2">
            {quickActions.map((action, index) => (
              <button
                key={index}
                onClick={action.onClick}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] transition-all duration-200"
                style={{
                  border: "1px solid var(--vsc-side-bar-border)",
                  backdropFilter: "blur(4px)",
                  background: "var(--vsc-side-bar-section-header-background)",
                  color: "var(--vsc-description-foreground)",
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLButtonElement;
                  el.style.color = "var(--vsc-foreground)";
                  el.style.borderColor = "var(--vsc-accent-color)";
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLButtonElement;
                  el.style.color = "var(--vsc-description-foreground)";
                  el.style.borderColor = "var(--vsc-side-bar-border)";
                }}
              >
                {action.icon}
                {action.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Modals */}
      <CreateRoomModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
      <JoinRoomModal
        isOpen={isJoinModalOpen}
        onClose={() => setIsJoinModalOpen(false)}
      />
    </div>
  );
};

export default CollaborationPage;