import React, { useState, useRef, useEffect } from 'react';
import { Send, Smile, X, Paperclip, Mic } from 'lucide-react';

interface ChatInputProps {
  onSend: (content: string) => void;
  onTyping?: (isTyping: boolean) => void;
  replyToId?: string | null;
}

const ChatInput: React.FC<ChatInputProps> = ({ onSend, onTyping, replyToId }) => {
  const [content, setContent] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 80) + 'px';
    }
  }, [content]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSubmit = () => {
    const trimmedContent = content.trim();
    if (!trimmedContent) {
      console.warn('⚠️ Cannot send empty message');
      return;
    }
    
    console.log('📤 ChatInput sending:', trimmedContent);
    onSend(trimmedContent);
    setContent('');
    setShowEmojiPicker(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    if (onTyping) onTyping(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    setContent(newContent);
    
    if (onTyping) {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      if (newContent.trim().length > 0) {
        onTyping(true);
        
        typingTimeoutRef.current = setTimeout(() => {
          onTyping(false);
        }, 2000);
      } else {
        onTyping(false);
      }
    }
  };

  const insertEmoji = (emoji: string) => {
    const cursorPos = textareaRef.current?.selectionStart || content.length;
    const newContent = content.slice(0, cursorPos) + emoji + content.slice(cursorPos);
    setContent(newContent);
    textareaRef.current?.focus();
    setTimeout(() => {
      if (textareaRef.current) {
        const newPos = cursorPos + emoji.length;
        textareaRef.current.selectionStart = newPos;
        textareaRef.current.selectionEnd = newPos;
      }
    }, 10);
  };

  const commonEmojis = [
    '😊', '😂', '❤️', '👍', '🎉', '🔥', '✨', '🚀',
    '💪', '🙏', '😅', '🤔', '👀', '💀', '🥺', '😍',
    '🤩', '😎', '🙌', '💯', '🌟', '⭐', '🌈', '🎯'
  ];

  return (
    <div className="border-t border-border bg-card p-2 flex-shrink-0">
      {replyToId && (
        <div className="flex items-center justify-between mb-1.5 px-2 py-0.5 bg-[#252526] rounded text-[9px] text-secondary/40">
          <span>Replying to message</span>
          <button className="text-secondary/30 hover:text-secondary">
            <X size={12} />
          </button>
        </div>
      )}
      
      <div className="flex items-end gap-2">
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={1}
            className="w-full bg-btn-hover rounded-xl px-3 py-2 text-sm text-primary placeholder-secondary/40 outline-none border border-transparent focus:border-primary/30 resize-none min-h-[40px] max-h-[80px] transition-colors"
          />
        </div>

        <div className="flex items-center gap-1 flex-shrink-0 pb-0.5">
          {/* Attachment Button */}
          <button
            className="p-2 rounded-full hover:bg-btn-hover transition-colors text-secondary/40 hover:text-secondary"
            title="Attach file"
          >
            <Paperclip size={18} />
          </button>

          {/* Emoji Button */}
          <div className="relative" ref={emojiPickerRef}>
            <button
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className="p-2 rounded-full hover:bg-btn-hover transition-colors text-secondary/40 hover:text-secondary"
              title="Emoji"
            >
              <Smile size={20} />
            </button>

            {showEmojiPicker && (
              <div className="absolute bottom-full right-0 mb-1 bg-[#252526] border border-border rounded-lg shadow-xl p-2 w-[240px] max-h-[200px] overflow-y-auto z-50">
                <div className="flex flex-wrap gap-1">
                  {commonEmojis.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => insertEmoji(emoji)}
                      className="p-1.5 rounded hover:bg-btn-hover transition-colors text-lg hover:scale-110 transform transition-transform"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Send Button */}
          <button
            onClick={handleSubmit}
            disabled={!content.trim()}
            className={`p-2 rounded-full transition-all duration-150 ${
              content.trim()
                ? 'bg-primary hover:bg-primary/80 text-white hover:scale-105 active:scale-95 shadow-lg shadow-primary/20'
                : 'bg-btn-hover text-secondary/30 cursor-not-allowed'
            }`}
            title="Send"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatInput;