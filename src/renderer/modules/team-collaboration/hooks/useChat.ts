import { useState, useCallback, useRef, useEffect } from 'react';
import { useCollaboration } from '../context/CollaborationContext';
import { SendMessageData } from '../types';

export const useChat = () => {
  const { messages, sendMessage, sendTyping, addReaction, removeReaction, togglePinMessage, deleteMessage } = useCollaboration();
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Debug: Log messages from context
  useEffect(() => {
    console.log('📊 useChat messages updated:', messages?.length || 0);
  }, [messages]);

  const handleSendMessage = useCallback(async (
    content: string,
    parentId?: string | null,
    messageType?: Exclude<SendMessageData["messageType"], "system">,
  ) => {
    if (!content.trim()) {
      console.warn('⚠️ Cannot send empty message');
      return;
    }
    
    console.log('📤 useChat sending message:', content.trim());
    try {
      const result = await sendMessage({ content: content.trim(), parentId, messageType });
      console.log('✅ Message sent successfully:', result);
      return result;
    } catch (error) {
      console.error('❌ Failed to send message:', error);
      throw error;
    }
  }, [sendMessage]);

  const handleTyping = useCallback((isCurrentlyTyping: boolean) => {
    setIsTyping(isCurrentlyTyping);
    sendTyping(isCurrentlyTyping);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (isCurrentlyTyping) {
      typingTimeoutRef.current = setTimeout(() => {
        sendTyping(false);
        setIsTyping(false);
      }, 3000);
    }
  }, [sendTyping]);

  const handleAddReaction = useCallback(async (messageId: string, reaction: string) => {
    try {
      await addReaction(messageId, reaction);
    } catch (error) {
      console.error('Failed to add reaction:', error);
    }
  }, [addReaction]);

  const handleRemoveReaction = useCallback(async (messageId: string, reaction: string) => {
    try {
      await removeReaction(messageId, reaction);
    } catch (error) {
      console.error('Failed to remove reaction:', error);
    }
  }, [removeReaction]);

  const handleTogglePin = useCallback(async (messageId: string) => {
    try {
      await togglePinMessage(messageId);
    } catch (error) {
      console.error('Failed to toggle pin:', error);
    }
  }, [togglePinMessage]);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    try {
      await deleteMessage(messageId);
    } catch (error) {
      console.error('Failed to delete message:', error);
    }
  }, [deleteMessage]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  return {
    messages: messages || [],
    isTyping,
    sendMessage: handleSendMessage,
    sendTyping: handleTyping,
    addReaction: handleAddReaction,
    removeReaction: handleRemoveReaction,
    togglePinMessage: handleTogglePin,
    deleteMessage: handleDeleteMessage,
  };
};