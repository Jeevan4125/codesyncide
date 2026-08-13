import React, { useState } from "react";
import {
  Sparkles,
  User,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Clock,
  Code,
} from "lucide-react";
import MarkdownRenderer from "./MarkdownRenderer";
import LoadingDots from "./LoadingDots";

interface ChatMessageProps {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  error?: boolean;
  onRegenerate?: () => void;
}

const ChatMessage: React.FC<ChatMessageProps> = ({
  id,
  role,
  content,
  timestamp,
  isStreaming,
  error,
  onRegenerate,
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<"like" | "dislike" | null>(null);

  const handleCopy = (): void => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFeedback = (type: "like" | "dislike"): void => {
    setFeedback(feedback === type ? null : type);
  };

  const isUser = role === "user";
  const isSystem = role === "system";

  if (isSystem) return null;

  const formatTimestamp = (date: Date): string => {
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getTimeAgo = (date: Date): string => {
    const diff = Date.now() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return formatTimestamp(date);
  };

  return (
    <div className={`flex gap-2 ${isUser ? "justify-end" : "justify-start"}`}>
      {/* Avatar - Smaller */}
      <div
        className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
          isUser
            ? "bg-primary/20 order-2"
            : "bg-gradient-to-br from-primary/30 to-primary/10"
        }`}
      >
        {isUser ? (
          <User size={12} className="text-primary" />
        ) : error ? (
          <AlertCircle size={12} className="text-red-500" />
        ) : (
          <Sparkles size={12} className="text-primary" />
        )}
      </div>

      {/* Message - Smaller padding and font */}
      <div className={`max-w-[88%] ${isUser ? "order-1" : ""}`}>
        <div
          className={`rounded-xl p-2.5 ${
            isUser
              ? "bg-primary/15 text-primary"
              : error
                ? "bg-red-500/10 border border-red-500/20"
                : "bg-btn-hover text-secondary"
          }`}
        >
          {isStreaming && !content ? (
            <LoadingDots />
          ) : (
            <MarkdownRenderer content={content} />
          )}
          {isStreaming && content && (
            <span className="inline-block w-1 h-2 bg-primary animate-pulse ml-0.5" />
          )}
        </div>

        {/* Footer - Smaller text */}
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-[8px] text-secondary/30 flex items-center gap-0.5">
            <Clock size={8} />
            {formatTimestamp(timestamp)}
            <span className="text-secondary/15">•</span>
            {getTimeAgo(timestamp)}
          </span>

          {!isUser && !isStreaming && content && !error && (
            <>
              <button
                onClick={handleCopy}
                className="p-0.5 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/20 hover:text-secondary"
                title="Copy response"
              >
                {copied ? (
                  <Check size={10} className="text-green-500" />
                ) : (
                  <Copy size={10} />
                )}
              </button>

              {onRegenerate && (
                <button
                  onClick={onRegenerate}
                  className="p-0.5 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/20 hover:text-secondary"
                  title="Regenerate response"
                >
                  <RefreshCw size={10} />
                </button>
              )}

              <div className="w-px h-3 bg-border" />

              <button
                onClick={() => handleFeedback("like")}
                className={`p-0.5 rounded transition-colors duration-150 ${
                  feedback === "like"
                    ? "text-green-500"
                    : "text-secondary/20 hover:text-secondary"
                }`}
                title="Helpful"
              >
                <ThumbsUp size={10} />
              </button>
              <button
                onClick={() => handleFeedback("dislike")}
                className={`p-0.5 rounded transition-colors duration-150 ${
                  feedback === "dislike"
                    ? "text-red-500"
                    : "text-secondary/20 hover:text-secondary"
                }`}
                title="Not helpful"
              >
                <ThumbsDown size={10} />
              </button>
            </>
          )}
        </div>

        {/* Code context indicator - Smaller */}
        {isUser && content.includes("```") && (
          <div className="flex items-center gap-0.5 mt-0.5 text-[7px] text-secondary/20">
            <Code size={8} />
            <span>Contains code</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
