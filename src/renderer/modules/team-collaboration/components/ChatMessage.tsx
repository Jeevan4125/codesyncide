import React, { useState } from "react";
import {
  Pin,
  Trash2,
  Reply,
  Smile,
  Copy,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Pencil,
  X,
} from "lucide-react";
import { Message } from "../types";
import { useCollaboration } from "../context/CollaborationContext";
import { useAuth } from "../../../components/AuthContext";
import MarkdownRenderer from "../../ai-assistant/components/MarkdownRenderer";
import { collaborationApi } from "../services/collaborationApi";

interface ChatMessageProps {
  message: Message;
  replyMessage?: Message;
  showSender?: boolean;
  showAvatar?: boolean;
  onReply?: () => void;
  onQuoteClick?: (messageId: string) => void;
}

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "🔥", "😮", "🙏"];

const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  replyMessage,
  showSender = true,
  showAvatar = true,
  onReply,
  onQuoteClick,
}) => {
  const { user, isGuest, guestId } = useAuth();
  const {
    participants,
    addReaction,
    removeReaction,
    deleteMessage,
    editMessage,
    togglePinMessage,
  } = useCollaboration();
  const [showActions, setShowActions] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const isOwnMessage =
    (message.userId != null && String(message.userId) === String(user?.id)) ||
    (isGuest && message.guestId === guestId);
  const canPin =
    isOwnMessage ||
    participants.some(
      (participant) =>
        participant.userId === user?.id &&
        (participant.role === "owner" || participant.role === "editor"),
    );

  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.attachment?.originalName || message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (copyError) {
      console.error("Could not copy chat message:", copyError);
      setError("Could not copy this message.");
    }
  };

  const handleAttachmentDownload = async () => {
    if (!message.attachment || isDownloading) return;
    setIsDownloading(true);
    setError(null);
    try {
      const blob = await collaborationApi.downloadChatAttachment(
        message.roomId,
        message.attachment.id,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = message.attachment.originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : "Could not download this attachment.",
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleReaction = async (emoji: string) => {
    setError(null);
    const alreadyReacted = message.reactions?.some(
      (reaction) =>
        reaction.reaction === emoji &&
        ((reaction.userId != null &&
          String(reaction.userId) === String(user?.id)) ||
          (isGuest && reaction.guestId === guestId)),
    );
    try {
      if (alreadyReacted) await removeReaction(message.id, emoji);
      else await addReaction(message.id, emoji);
      setShowReactionPicker(false);
    } catch (reactionError) {
      console.error("Could not update message reaction:", reactionError);
      setError(
        reactionError instanceof Error
          ? reactionError.message
          : "Could not update reaction.",
      );
    }
  };

  const saveEdit = async () => {
    const content = editContent.trim();
    if (!content || content.length > 10000) {
      setError("Message must be between 1 and 10000 characters.");
      return;
    }
    try {
      await editMessage(message.id, content);
      setIsEditing(false);
      setError(null);
    } catch (editError) {
      setError(
        editError instanceof Error ? editError.message : "Could not edit message.",
      );
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMessage(message.id);
      setShowDeleteConfirmation(false);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete message.",
      );
    }
  };

  const isDeleted = message.isDeleted === true;

  return (
    <div
      className={`group relative flex w-full gap-2 px-1 py-0.5 ${
        isOwnMessage ? "justify-end" : "justify-start"
      }`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => {
        setShowActions(false);
        setShowReactionPicker(false);
      }}
    >
      {!isOwnMessage && showAvatar && (
        <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
          <span className="text-[10px] font-semibold text-primary">
            {message.username?.slice(0, 2).toUpperCase() || "??"}
          </span>
        </div>
      )}
      {!isOwnMessage && !showAvatar && <div className="w-7 flex-shrink-0" />}

      <div className={`min-w-0 max-w-[88%] ${isOwnMessage ? "order-1" : ""}`}>
        {!isOwnMessage && showSender && (
          <div className="mb-0.5 ml-1 text-[10px] font-medium text-secondary/60">
            {message.username || "Unknown"}
          </div>
        )}

        <div
          className={`relative rounded-xl px-3 py-2 ${
            isOwnMessage
              ? "rounded-br-sm bg-indigo-600"
              : "rounded-bl-sm bg-[#2a2d2e]"
          }`}
        >
          {message.parentId && (
            <button
              type="button"
              onClick={() => replyMessage && onQuoteClick?.(replyMessage.id)}
              disabled={!replyMessage}
              className="mb-1.5 block w-full truncate rounded border-l-2 border-primary/60 bg-black/10 px-2 py-1 text-left text-[9px] text-white/65 disabled:cursor-default"
              title={replyMessage?.content || "Original message is not loaded"}
            >
              <span className="font-semibold">
                {replyMessage?.username || "Replied message"}
              </span>
              <span className="ml-1">{replyMessage?.content || "Message unavailable"}</span>
            </button>
          )}

          {isEditing ? (
            <div className="space-y-1.5">
              <textarea
                autoFocus
                value={editContent}
                maxLength={10000}
                onChange={(event) => setEditContent(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void saveEdit();
                  }
                  if (event.key === "Escape") {
                    setEditContent(message.content);
                    setIsEditing(false);
                  }
                }}
                aria-label="Edit message"
                className="max-h-40 min-h-16 w-full resize-y rounded bg-black/20 p-2 text-xs text-white outline-none ring-1 ring-white/20 focus:ring-primary"
              />
              <div className="flex items-center justify-end gap-2 text-[9px]">
                <button
                  type="button"
                  onClick={() => {
                    setEditContent(message.content);
                    setIsEditing(false);
                  }}
                  className="text-white/60 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void saveEdit()}
                  className="font-medium text-white hover:text-primary"
                >
                  Save
                </button>
              </div>
            </div>
          ) : isDeleted ? (
            <div className="text-xs italic text-white/55">This message was deleted</div>
          ) : message.attachment ? (
            <div>
              <button
                type="button"
                onClick={() => void handleAttachmentDownload()}
                disabled={isDownloading}
                className="flex min-w-[190px] max-w-full items-center gap-2 rounded-lg border border-white/10 bg-black/15 px-2.5 py-2 text-left transition-colors hover:bg-black/25 disabled:opacity-60"
                aria-label={`Download ${message.attachment.originalName}`}
              >
                <span className="rounded-md bg-white/10 p-1.5">
                  <FileText size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">
                    {message.attachment.originalName}
                  </span>
                  <span className="text-[9px] text-white/55">
                    {message.attachment.size < 1024 * 1024
                      ? `${Math.max(1, Math.round(message.attachment.size / 1024))} KB`
                      : `${(message.attachment.size / (1024 * 1024)).toFixed(1)} MB`}
                  </span>
                </span>
                {isDownloading ? (
                  <span className="animate-spin text-xs">...</span>
                ) : (
                  <Download size={14} className="shrink-0 text-white/70" />
                )}
              </button>
              {message.attachment.caption && (
                <div className="mt-1 whitespace-pre-wrap break-words text-xs text-gray-100">
                  {message.attachment.caption}
                </div>
              )}
            </div>
          ) : (
            <div className="break-words text-sm leading-relaxed text-white [&_a]:text-cyan-200 [&_a]:underline">
              <MarkdownRenderer content={message.content} variant="chat" />
            </div>
          )}

          {!isDeleted && !isEditing && (
            <div
              className={`absolute -top-2 right-0 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 shadow-lg transition-opacity ${
                showActions ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="rounded p-1 text-secondary/60 hover:bg-btn-hover hover:text-secondary"
                title="Copy message"
                aria-label="Copy message"
              >
                {copied ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
              </button>
              <button
                type="button"
                onClick={onReply}
                className="rounded p-1 text-secondary/60 hover:bg-btn-hover hover:text-secondary"
                title="Reply"
                aria-label="Reply"
              >
                <Reply size={12} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowReactionPicker((visible) => !visible)}
                  className="rounded p-1 text-secondary/60 hover:bg-btn-hover hover:text-secondary"
                  title="React"
                  aria-label="Add reaction"
                >
                  <Smile size={12} />
                </button>
                {showReactionPicker && (
                  <div className="absolute right-0 top-full z-20 mt-1 flex rounded-lg border border-border bg-card p-1 shadow-xl">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleReaction(emoji)}
                        className="rounded p-1 text-sm hover:bg-btn-hover"
                        aria-label={`React ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {canPin && (
                <button
                  type="button"
                  onClick={() => void togglePinMessage(message.id).catch((pinError) =>
                    setError(pinError instanceof Error ? pinError.message : "Could not pin message."),
                  )}
                  className={`rounded p-1 hover:bg-btn-hover ${
                    message.isPinned ? "text-yellow-400" : "text-secondary/60 hover:text-secondary"
                  }`}
                  title={message.isPinned ? "Unpin message" : "Pin message"}
                  aria-label={message.isPinned ? "Unpin message" : "Pin message"}
                >
                  <Pin size={12} />
                </button>
              )}
              {isOwnMessage && (
                <>
                  {!message.attachment && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditContent(message.content);
                        setIsEditing(true);
                      }}
                      className="rounded p-1 text-secondary/60 hover:bg-btn-hover hover:text-secondary"
                      title="Edit message"
                      aria-label="Edit message"
                    >
                      <Pencil size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirmation(true)}
                    className="rounded p-1 text-secondary/60 hover:bg-red-500/20 hover:text-red-400"
                    title="Delete message"
                    aria-label="Delete message"
                  >
                    <Trash2 size={12} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {message.reactions && message.reactions.length > 0 && (
          <div className="ml-1 mt-1 flex flex-wrap gap-1">
            {Object.entries(
              message.reactions.reduce<Record<string, typeof message.reactions>>(
                (groups, reaction) => {
                  groups[reaction.reaction] = [...(groups[reaction.reaction] || []), reaction];
                  return groups;
                },
                {},
              ),
            ).map(([emoji, reactions]) => {
              const reactedByMe = reactions?.some(
                (reaction) =>
                  (reaction.userId != null &&
                    String(reaction.userId) === String(user?.id)) ||
                  (isGuest && reaction.guestId === guestId),
              );
              const names = reactions?.map((reaction) => reaction.username).join(", ");
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void handleReaction(emoji)}
                  title={names}
                  aria-label={`${emoji}, ${reactions?.length || 0} reactions${names ? ` by ${names}` : ""}`}
                  className={`rounded-full border px-1.5 py-0.5 text-[10px] transition-colors ${
                    reactedByMe
                      ? "border-primary/40 bg-primary/20 text-primary"
                      : "border-transparent bg-[#252526] text-secondary/60 hover:bg-[#2a2d2e]"
                  }`}
                >
                  {emoji} {reactions?.length}
                </button>
              );
            })}
          </div>
        )}

        <div className={`ml-1 mt-0.5 flex items-center gap-1 ${isOwnMessage ? "justify-end" : ""}`}>
          <span className="text-[8px] text-secondary/35">{time}</span>
          {message.isEdited && <span className="text-[8px] text-secondary/35">edited</span>}
          {isOwnMessage && !isDeleted && (
            <span title={message.seenBy?.length ? `Seen by ${message.seenBy.join(", ")}` : "Sent"}>
              {message.seenBy?.length ? (
                <CheckCheck size={11} className="text-blue-400" />
              ) : (
                <Check size={10} className="text-secondary/45" />
              )}
            </span>
          )}
        </div>
        {error && <div role="alert" className="mt-1 text-[9px] text-red-400">{error}</div>}
      </div>

      {showDeleteConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm message deletion"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-xs rounded-lg border border-border bg-card p-4 shadow-xl">
            <div className="text-xs font-medium text-primary">Delete this message?</div>
            <div className="mt-1 text-[10px] text-secondary/60">
              Other participants will see a deleted-message placeholder.
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirmation(false)}
                className="rounded px-2 py-1 text-[10px] text-secondary/60 hover:bg-btn-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded bg-red-500/15 px-2 py-1 text-[10px] text-red-400 hover:bg-red-500/25"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatMessage;
