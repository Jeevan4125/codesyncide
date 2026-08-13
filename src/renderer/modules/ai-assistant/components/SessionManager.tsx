import React, { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  Copy,
  Edit2,
  Check,
  X,
  MessageSquare,
  Clock,
  Search,
} from "lucide-react";
import { useAI } from "../context/AIContext";

interface SessionManagerProps {
  onClose: () => void;
}

const SessionManager: React.FC<SessionManagerProps> = ({ onClose }) => {
  const {
    sessions,
    currentSessionId,
    loadSession,
    deleteSession,
    createNewSession,
    renameSession,
    duplicateSession,
    refreshSessions,
  } = useAI();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Refresh sessions when component mounts
  useEffect(() => {
    refreshSessions();
  }, []);

  const handleRename = (id: string) => {
    if (editTitle.trim()) {
      renameSession(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getMessageCount = (session: any) => {
    return session.messages.filter((m: any) => m.id !== "welcome").length;
  };

  const filteredSessions = sessions.filter((session) =>
    session.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleLoadSession = (sessionId: string) => {
    loadSession(sessionId);
    onClose();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
        <h3 className="text-sm font-medium text-primary">Chat Sessions</h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              createNewSession("New Chat");
              onClose();
            }}
            className="p-1.5 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/50 hover:text-secondary"
            title="New Chat"
          >
            <Plus size={16} />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/50 hover:text-secondary"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary/30"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sessions..."
            className="w-full bg-btn-hover rounded-lg px-8 py-1.5 text-xs text-primary placeholder-secondary/40 outline-none border border-transparent focus:border-primary/30 transition-colors duration-150"
          />
        </div>
      </div>

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredSessions.map((session) => {
          const isActive = session.id === currentSessionId;
          const msgCount = getMessageCount(session);
          const isEditing = editingId === session.id;

          return (
            <div
              key={session.id}
              className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-all duration-150 ${
                isActive
                  ? "bg-primary/10 border border-primary/20"
                  : "hover:bg-btn-hover"
              }`}
              onClick={() => !isEditing && handleLoadSession(session.id)}
            >
              <MessageSquare
                size={14}
                className={`flex-shrink-0 ${
                  isActive ? "text-primary" : "text-secondary/40"
                }`}
              />

              {isEditing ? (
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleRename(session.id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className="flex-1 bg-transparent text-xs text-primary outline-none border-b border-primary/30"
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span
                  className={`flex-1 text-xs truncate ${
                    isActive ? "text-primary font-medium" : "text-secondary"
                  }`}
                >
                  {session.title}
                </span>
              )}

              <span className="text-[9px] text-secondary/40 flex-shrink-0">
                {msgCount} msgs
              </span>

              <span className="text-[9px] text-secondary/30 flex-shrink-0 flex items-center gap-1">
                <Clock size={10} />
                {formatDate(session.updatedAt)}
              </span>

              {!isEditing && (
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingId(session.id);
                      setEditTitle(session.title);
                    }}
                    className="p-1 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/30 hover:text-secondary"
                    title="Rename"
                  >
                    <Edit2 size={12} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateSession(session.id);
                    }}
                    className="p-1 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/30 hover:text-secondary"
                    title="Duplicate"
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSession(session.id);
                    }}
                    className="p-1 rounded hover:bg-red-500/20 transition-colors duration-150 text-secondary/30 hover:text-red-500"
                    title="Delete"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}

              {isEditing && (
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => handleRename(session.id)}
                    className="p-1 rounded hover:bg-btn-hover transition-colors duration-150 text-green-500"
                  >
                    <Check size={12} />
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="p-1 rounded hover:bg-btn-hover transition-colors duration-150 text-red-500"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {filteredSessions.length === 0 && (
          <div className="text-center py-8 text-secondary/40 text-xs">
            {searchQuery
              ? "No matching sessions found"
              : "No chat sessions yet"}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-2 border-t border-border flex-shrink-0">
        <div className="flex items-center justify-between text-[9px] text-secondary/30">
          <span>{sessions.length} total sessions</span>
          <span>Click a session to load it</span>
        </div>
      </div>
    </div>
  );
};

export default SessionManager;
