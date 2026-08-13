import React, { useState } from "react";
import {
  Users,
  Plus,
  Link,
  Sparkles,
  UsersRound,
  MessageSquare,
  ListChecks,
  Eye,
  Activity,
  Bell,
  FileCode,
  MousePointer2,
  Users2,
  Settings2,
  Clock,
  Copy,
  BookOpen,
  Shield,
  Zap,
  Globe,
  Lock,
} from "lucide-react";
import CreateRoomModal from "./CreateRoomModal";
import JoinRoomModal from "./JoinRoomModal";
import { useCollaboration } from "../context/CollaborationContext";

interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
}

const FeatureCard: React.FC<FeatureCardProps> = ({
  icon,
  title,
  description,
}) => (
  <div className="p-3 bg-sidebar rounded-lg border border-border hover:border-primary/30 transition-all duration-200 group">
    <div className="flex items-start gap-2">
      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/20 transition-colors">
        <div className="text-primary">{icon}</div>
      </div>
      <div>
        <h4 className="text-xs font-medium text-primary mb-0.5">{title}</h4>
        <p className="text-[9px] text-secondary/60">{description}</p>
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
    <div className="h-full flex flex-col bg-background overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2">
          <Users className="text-primary" size={20} />
          <h1 className="text-sm font-semibold text-primary">
            Collaboration Workspace
          </h1>
        </div>
        <p className="text-xs text-secondary/60 mt-0.5">
          Collaborate with your teammates in real-time. Create a room or join an
          existing collaboration session.
        </p>
      </div>

      {/* Main Content */}
      <div className="flex-1 px-6 py-6 overflow-y-auto">
        {/* Create & Join Cards */}
        <div className="grid grid-cols-2 gap-4 max-w-3xl mx-auto mb-8">
          {/* Create Room Card */}
          <div className="bg-sidebar rounded-xl border border-border p-6 hover:border-primary/30 transition-all duration-300 group">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <Plus size={20} className="text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-primary">
                  Create Collaboration Room
                </h3>
                <p className="text-[10px] text-secondary/50">
                  Start a collaborative coding session
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="w-full py-2 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
            >
              + Create Room
            </button>
          </div>

          {/* Join Room Card */}
          <div className="bg-sidebar rounded-xl border border-border p-6 hover:border-primary/30 transition-all duration-300 group">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <Link size={20} className="text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-primary">
                  Join Collaboration Room
                </h3>
                <p className="text-[10px] text-secondary/50">
                  Join using Room ID
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsJoinModalOpen(true)}
              className="w-full py-2 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
            >
              Join Room
            </button>
          </div>
        </div>

        {/* Features Grid */}
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles size={16} className="text-primary" />
            <h3 className="text-xs font-medium text-primary">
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
        <div className="max-w-4xl mx-auto mt-6 pt-4 border-t border-border">
          <div className="flex items-center gap-2">
            {quickActions.map((action, index) => (
              <button
                key={index}
                onClick={action.onClick}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sidebar hover:bg-card text-secondary hover:text-primary text-[10px] transition-all duration-200 border border-border hover:border-primary/30"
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