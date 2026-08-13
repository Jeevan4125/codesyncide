import React, { useState } from 'react';
import {
  Pin,
  Trash2,
  Reply,
  Smile,
  Copy,
  Check,
  CheckCheck,
  Clock,
} from 'lucide-react';
import { Message } from '../types';
import { useCollaboration } from '../context/CollaborationContext';
import { useAuth } from '../../../components/AuthContext';

interface ChatMessageProps {
  message: Message;
  onReply?: () => void;
}

type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read';

const ChatMessage: React.FC<ChatMessageProps> = ({ message, onReply }) => {
  const { user, isGuest, guestId } = useAuth();
  const { addReaction, removeReaction, deleteMessage, togglePinMessage } = useCollaboration();
  const [showActions, setShowActions] = useState(false);
  const [copied, setCopied] = useState(false);

  const isOwnMessage = message.userId === user?.id || 
                       (isGuest && message.guestId === guestId);

  const time = new Date(message.createdAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReaction = async (emoji: string) => {
    const existing = message.reactions?.find(
      r => r.reaction === emoji && 
           ((r.userId === user?.id) || (isGuest && r.guestId === guestId))
    );
    
    try {
      if (existing) {
        await removeReaction(message.id, emoji);
      } else {
        await addReaction(message.id, emoji);
      }
    } catch (error) {
      console.error('Failed to handle reaction:', error);
    }
  };

  const commonReactions = ['👍', '❤️', '😂', '🎉', '🔥', '😮', '🙏'];

  const getMessageStatus = (): MessageStatus => {
    if (isOwnMessage) {
      return 'read';
    }
    return 'sent';
  };

  const renderStatusIcon = () => {
    if (!isOwnMessage) return null;
    
    const status = getMessageStatus();
    
    switch (status) {
      case 'sending':
        return <Clock size={12} className="text-secondary/40 animate-pulse" />;
      case 'sent':
        return <Check size={12} className="text-secondary/40" />;
      case 'delivered':
        return <CheckCheck size={12} className="text-secondary/40" />;
      case 'read':
        return <CheckCheck size={12} className="text-blue-400" />;
      default:
        return null;
    }
  };

  const displayContent = message?.content || '';

  return (
    <div 
      className={`flex gap-2 ${isOwnMessage ? 'justify-end' : 'justify-start'} px-1 py-0.5 w-full`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {!isOwnMessage && (
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
          <span className="text-[10px] font-semibold text-primary">
            {message.username?.slice(0, 2).toUpperCase() || '??'}
          </span>
        </div>
      )}

      <div className={`max-w-[85%] ${isOwnMessage ? 'order-1' : ''}`}>
        {!isOwnMessage && (
          <div className="text-[10px] font-medium text-secondary/60 mb-0.5 ml-1">
            {message.username || 'Unknown'}
          </div>
        )}

        <div
          className="relative rounded-xl px-3.5 py-2"
          style={{
            backgroundColor: isOwnMessage ? '#4f46e5' : '#2a2d2e',
            borderBottomRightRadius: isOwnMessage ? '4px' : undefined,
            borderBottomLeftRadius: !isOwnMessage ? '4px' : undefined,
          }}
        >
          {/* Message Content - explicit inline color, no reliance on bg-primary/text-white classes */}
          <div 
            className="text-sm leading-relaxed break-words whitespace-pre-wrap"
            style={{ color: '#f3f4f6' }}
          >
            {displayContent || '⚠️ Empty message'}
          </div>

          {/* Message Actions - Show on hover */}
          <div className={`absolute -top-2 right-0 flex items-center gap-0.5 bg-card border border-border rounded-lg shadow-lg p-0.5 transition-opacity duration-200 ${
            showActions ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}>
            <button
              onClick={handleCopy}
              className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/50 hover:text-secondary"
              title="Copy"
            >
              {copied ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
            </button>
            
            <button
              onClick={onReply}
              className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/50 hover:text-secondary"
              title="Reply"
            >
              <Reply size={12} />
            </button>

            {isOwnMessage && (
              <>
                <button
                  onClick={() => togglePinMessage(message.id)}
                  className={`p-1 rounded hover:bg-btn-hover transition-colors ${
                    message.isPinned ? 'text-yellow-500' : 'text-secondary/50 hover:text-secondary'
                  }`}
                  title="Pin"
                >
                  <Pin size={12} />
                </button>
                <button
                  onClick={() => {
                    if (confirm('Delete this message?')) {
                      deleteMessage(message.id);
                    }
                  }}
                  className="p-1 rounded hover:bg-red-500/20 transition-colors text-secondary/50 hover:text-red-500"
                  title="Delete"
                >
                  <Trash2 size={12} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Reactions */}
        {message.reactions && message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-0.5 mt-0.5 ml-1">
            {Object.entries(
              message.reactions.reduce((acc, r) => {
                acc[r.reaction] = (acc[r.reaction] || 0) + 1;
                return acc;
              }, {} as Record<string, number>)
            ).map(([emoji, count]) => (
              <button
                key={emoji}
                onClick={() => handleReaction(emoji)}
                className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  message.reactions?.some(
                    r => r.reaction === emoji && 
                         ((r.userId === user?.id) || (isGuest && r.guestId === guestId))
                  )
                    ? 'bg-primary/20 text-primary border border-primary/30'
                    : 'bg-[#252526] text-secondary/50 hover:bg-[#2a2d2e] border border-transparent'
                } transition-colors`}
              >
                {emoji} {count}
              </button>
            ))}
          </div>
        )}

        {/* Timestamp and Status */}
        <div className={`flex items-center gap-1 mt-0.5 ml-1 ${isOwnMessage ? 'justify-end' : ''}`}>
          <span className="text-[8px] text-secondary/30">
            {time}
          </span>
          {renderStatusIcon()}
        </div>
      </div>

      {/* Quick Reaction Picker */}
      {!isOwnMessage && showActions && (
        <div className="flex items-center gap-0.5 bg-card border border-border rounded-full shadow-lg p-0.5 absolute -bottom-2 left-2">
          {commonReactions.slice(0, 4).map((emoji) => (
            <button
              key={emoji}
              onClick={() => handleReaction(emoji)}
              className="p-0.5 rounded-full hover:bg-btn-hover transition-colors text-sm hover:scale-110 transform transition-transform"
            >
              {emoji}
            </button>
          ))}
          <button
            className="p-0.5 rounded-full hover:bg-btn-hover transition-colors text-secondary/40 hover:text-secondary"
            onClick={() => {}}
          >
            <Smile size={12} />
          </button>
        </div>
      )}
    </div>
  );
};

export default ChatMessage;