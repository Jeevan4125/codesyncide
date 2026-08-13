import React, { useRef, useEffect, useState } from 'react';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import { useChat } from '../hooks/useChat';
import { useCollaboration } from '../context/CollaborationContext';

const ChatPanel: React.FC = () => {
  const { messages, sendMessage, sendTyping } = useChat();
  const { participants } = useCollaboration();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [replyToId, setReplyToId] = useState<string | null>(null);

  // Debug: Log messages when they change
  useEffect(() => {
    console.log('🔄 ChatPanel messages updated:', messages?.length || 0, messages);
  }, [messages]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = (content: string) => {
    console.log('📤 ChatPanel sending:', content);
    sendMessage(content);
    setReplyToId(null);
  };

  const handleTyping = (isTyping: boolean) => {
    sendTyping(isTyping);
  };

  const getTypingUsers = () => {
    return participants
      .filter(p => p.isTyping && p.username !== 'You')
      .map(p => p.username);
  };

  const typingUsers = getTypingUsers();

  // If messages array is empty, show empty state
  const hasMessages = messages && messages.length > 0;

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Chat Header */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium text-secondary/70 uppercase tracking-wider">
            Chat • {messages?.length || 0} messages
          </span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {!hasMessages ? (
          <div className="text-center py-8 text-secondary/40 text-xs">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              onReply={() => setReplyToId(message.id)}
            />
          ))
        )}

        {/* Typing indicator */}
        {typingUsers.length > 0 && (
          <div className="flex items-center gap-1.5 text-secondary/40 text-[10px] animate-pulse">
            <span>
              {typingUsers.length === 1
                ? `${typingUsers[0]} is typing...`
                : `${typingUsers.length} people are typing...`}
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Reply indicator */}
      {replyToId && (
        <div className="px-3 py-1 border-t border-border bg-[#252526] flex items-center justify-between">
          <span className="text-[9px] text-secondary/40">
            Replying to a message
          </span>
          <button
            onClick={() => setReplyToId(null)}
            className="text-secondary/40 hover:text-secondary text-[10px]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Input */}
      <ChatInput
        onSend={handleSend}
        onTyping={handleTyping}
        replyToId={replyToId}
      />
    </div>
  );
};

export default ChatPanel;