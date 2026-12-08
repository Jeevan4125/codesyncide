import React, { useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, Send, Smile, X } from "lucide-react";
import { collaborationApi } from "../services/collaborationApi";

interface ChatInputProps {
  roomId: string;
  onSend: (
    content: string,
    parentId?: string | null,
    messageType?: "chat" | "announcement" | "attachment",
  ) => Promise<void>;
  onTyping?: (isTyping: boolean) => void;
  replyToId?: string | null;
}

const chatDrafts = new Map<string, string>();
const commonEmojis = [
  "😊", "😂", "❤️", "👍", "🎉", "🔥", "✨", "🚀", "💪", "🙏", "😅", "🤔",
  "👀", "💀", "🥺", "😍", "🤩", "😎", "🙌", "💯", "🌟", "⭐", "🌈", "🎯",
];

const ChatInput: React.FC<ChatInputProps> = ({
  roomId,
  onSend,
  onTyping,
  replyToId,
}) => {
  const [content, setContent] = useState(() => chatDrafts.get(roomId) || "");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setContent(chatDrafts.get(roomId) || "");
    setSendError(null);
  }, [roomId]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 100)}px`;
  }, [content]);

  useEffect(() => {
    if (content) chatDrafts.set(roomId, content);
    else chatDrafts.delete(roomId);
  }, [content, roomId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(event.target as Node)
      ) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(
    () => () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      onTyping?.(false);
    },
    [onTyping],
  );

  const handleSubmit = async () => {
    const text = content.trim();
    if (!text || isSending) return;
    if (text.length > 10000) {
      setSendError("Messages are limited to 10,000 characters.");
      return;
    }

    setIsSending(true);
    setSendError(null);
    try {
      await onSend(text, replyToId);
      setContent("");
      setShowEmojiPicker(false);
      onTyping?.(false);
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    } catch (error) {
      setSendError(
        error instanceof Error ? error.message : "Message could not be sent.",
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleAttachmentSend = async () => {
    if (!selectedFile || isUploading) return;
    if (selectedFile.size > 10 * 1024 * 1024) {
      setSendError("Files are limited to 10 MB.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setSendError(null);
    let uploadedAttachmentId: string | null = null;
    try {
      const attachment = await collaborationApi.uploadChatAttachment(
        roomId,
        selectedFile,
        setUploadProgress,
      );
      uploadedAttachmentId = attachment.id;
      await onSend(
        JSON.stringify({ attachmentId: attachment.id, caption: content.trim() }),
        replyToId,
        "attachment",
      );
      setContent("");
      setSelectedFile(null);
      onTyping?.(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      if (uploadedAttachmentId) {
        try {
          await collaborationApi.discardChatAttachment(roomId, uploadedAttachmentId);
        } catch (cleanupError) {
          console.error("Could not remove unsent chat attachment:", cleanupError);
        }
      }
      setSendError(
        error instanceof Error ? error.message : "Attachment could not be sent.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    setContent(value);
    setSendError(null);
    if (!value.trim()) {
      onTyping?.(false);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      return;
    }

    onTyping?.(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => onTyping?.(false), 2000);
  };

  const insertEmoji = (emoji: string) => {
    const textarea = textareaRef.current;
    const cursor = textarea?.selectionStart ?? content.length;
    const value = `${content.slice(0, cursor)}${emoji}${content.slice(cursor)}`;
    setContent(value);
    textarea?.focus();
    requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      const position = cursor + emoji.length;
      textareaRef.current.setSelectionRange(position, position);
    });
  };

  return (
    <div className="flex-shrink-0 border-t border-border bg-card p-2">
      {selectedFile && (
        <div className="mb-2 flex items-center gap-2 rounded-md bg-btn-hover px-2 py-1 text-[10px] text-secondary">
          <Paperclip size={12} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">{selectedFile.name}</span>
          {isUploading && <span>{uploadProgress}%</span>}
          {!isUploading && (
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              aria-label="Remove attachment"
              className="rounded p-0.5 hover:bg-black/20"
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}
      <div className="flex items-end gap-2">
        <div className="relative min-w-0 flex-1">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={handleChange}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Type a message..."
            aria-label="Message"
            rows={1}
            maxLength={10000}
            className="max-h-[100px] min-h-[40px] w-full resize-none rounded-lg border border-transparent bg-btn-hover px-3 py-2 text-sm text-primary outline-none transition-colors placeholder:text-secondary/40 focus:border-primary/30"
          />
          <div className="pointer-events-none absolute bottom-1 right-2 text-[8px] text-secondary/30">
            {content.length}/10000
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1 pb-0.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.zip,.txt,.md,.js,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.css,.html,.json,.sql,.xml,.yml,.yaml,.log"
            className="hidden"
            aria-label="Choose chat attachment"
            onChange={(event) => {
              const file = event.target.files?.[0] || null;
              setSelectedFile(file);
              setSendError(null);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="rounded-full p-2 text-secondary/50 transition-colors hover:bg-btn-hover hover:text-secondary disabled:opacity-40"
            title="Attach a file (10 MB max)"
            aria-label="Attach a file"
          >
            <Paperclip size={17} />
          </button>
          <div className="relative" ref={emojiPickerRef}>
            <button
              type="button"
              onClick={() => setShowEmojiPicker((shown) => !shown)}
              className="rounded-full p-2 text-secondary/50 transition-colors hover:bg-btn-hover hover:text-secondary"
              title="Emoji"
              aria-label="Emoji picker"
              aria-expanded={showEmojiPicker}
            >
              <Smile size={18} />
            </button>
            {showEmojiPicker && (
              <div className="absolute bottom-full right-0 z-50 mb-1 max-h-[200px] w-[220px] overflow-y-auto rounded-lg border border-border bg-[#252526] p-2 shadow-xl">
                <div className="flex flex-wrap gap-1">
                  {commonEmojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="transform rounded p-1.5 text-lg transition-transform hover:scale-110 hover:bg-btn-hover"
                      aria-label={`Insert ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => selectedFile ? void handleAttachmentSend() : void handleSubmit()}
            disabled={isUploading || (selectedFile ? false : !content.trim() || isSending)}
            className={`rounded-full p-2 transition-all duration-150 ${
              (selectedFile || content.trim()) && !isSending && !isUploading
                ? "bg-primary text-white shadow-lg shadow-primary/20 hover:scale-105 hover:bg-primary/80 active:scale-95"
                : "cursor-not-allowed bg-btn-hover text-secondary/30"
            }`}
            title={isUploading ? "Uploading..." : isSending ? "Sending..." : selectedFile ? "Send attachment" : "Send"}
            aria-label={selectedFile ? "Send attachment" : "Send message"}
          >
            {isUploading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className={isSending ? "animate-pulse" : ""} />}
          </button>
        </div>
      </div>
      {sendError && (
        <div role="alert" className="mt-1 px-1 text-[10px] text-red-400">
          {sendError}
        </div>
      )}
    </div>
  );
};

export default ChatInput;
