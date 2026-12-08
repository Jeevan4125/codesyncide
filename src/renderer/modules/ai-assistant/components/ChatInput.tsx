// src/modules/ai-assistant/components/ChatInput.tsx

import React, { useState, useRef, useEffect } from "react";
import type { FormEvent } from "react";
import { Send, Square, Code } from "lucide-react";

interface ChatInputProps {
  onSend: (message: string) => void;
  onStop?: () => void;
  isGenerating?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

const ChatInput: React.FC<ChatInputProps> = ({
  onSend,
  onStop,
  isGenerating = false,
  disabled = false,
  placeholder = "Ask me anything...",
}) => {
  const [message, setMessage] = useState<string>("");
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      // Reset to base height FIRST so scrollHeight is recalculated fresh,
      // not compounded on top of the previous height. This is what was
      // causing the layout to creep/jump on every keystroke.
      textareaRef.current.style.height = "32px";
      textareaRef.current.style.height =
        Math.min(textareaRef.current.scrollHeight, 80) + "px";
    }
  }, [message]);

  const handleSubmit = (e: FormEvent) => {
  e.preventDefault();

  const text = message.trim();
  if (!text || isGenerating || disabled) return;

  onSend(text);

  setMessage("");

  // Force reset textarea immediately
  requestAnimationFrame(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "32px";
      textareaRef.current.scrollTop = 0;
    }
  });
};

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleInsertCodeBlock = () => {
    const codeBlock = "\n```\n\n```\n";
    const cursorPos = textareaRef.current?.selectionStart || message.length;
    const newMessage =
      message.slice(0, cursorPos) + codeBlock + message.slice(cursorPos);
    setMessage(newMessage);
    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = cursorPos + 4;
        textareaRef.current.selectionStart = newCursorPos;
        textareaRef.current.selectionEnd = newCursorPos;
        textareaRef.current.focus();
      }
    }, 10);
  };

  const isValid = message.trim().length > 0;

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-1.5 p-2 border-t border-border bg-card flex-shrink-0"
    >
      <div className="flex-1 relative">
        <textarea
          ref={textareaRef}
          value={message}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
            setMessage(e.target.value)
          }
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={placeholder}
          disabled={disabled || isGenerating}
          rows={1}
          className={`w-full bg-btn-hover rounded-lg px-3 py-1.5 text-[11px] text-primary placeholder-secondary/40 outline-none border resize-none min-h-[32px] max-h-[80px] transition-all duration-150 ${
            isFocused
              ? "border-primary/40 shadow-[0_0_0_1px_rgba(99,102,241,0.15)]"
              : "border-transparent"
          }`}
          style={{ lineHeight: "1.4" }}
        />

        {!isGenerating && !isValid && (
          <div className="absolute right-1.5 bottom-1.5 flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleInsertCodeBlock}
              className="p-1 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/30 hover:text-secondary"
              title="Insert code block"
            >
              <Code size={11} />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {isGenerating ? (
          <button
            type="button"
            onClick={onStop}
            className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-500 transition-colors duration-150"
            title="Stop generating"
          >
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!isValid || disabled}
            className={`p-2 rounded-lg transition-all duration-150 ${
              isValid && !disabled
                ? "bg-primary/20 hover:bg-primary/30 text-primary hover:scale-105 active:scale-95"
                : "bg-btn-hover text-secondary/30 cursor-not-allowed"
            }`}
            title="Send message (Enter)"
          >
            <Send size={14} />
          </button>
        )}
      </div>
    </form>
  );
};

export default ChatInput;