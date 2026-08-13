import { useState, useEffect } from "react";
import { ChatMessage } from "../types";

const STORAGE_KEY = "ai_chat_history";

export const useChatHistory = (sessionId?: string) => {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadHistory = () => {
      try {
        const stored = localStorage.getItem(
          `${STORAGE_KEY}_${sessionId || "default"}`,
        );
        if (stored) {
          const parsed = JSON.parse(stored);
          setHistory(
            parsed.map((msg: any) => ({
              ...msg,
              timestamp: new Date(msg.timestamp),
            })),
          );
        }
      } catch (error) {
        console.error("Failed to load chat history:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadHistory();
  }, [sessionId]);

  const saveHistory = (messages: ChatMessage[]) => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_${sessionId || "default"}`,
        JSON.stringify(messages),
      );
      setHistory(messages);
    } catch (error) {
      console.error("Failed to save chat history:", error);
    }
  };

  const clearHistory = () => {
    localStorage.removeItem(`${STORAGE_KEY}_${sessionId || "default"}`);
    setHistory([]);
  };

  return { history, isLoading, saveHistory, clearHistory };
};
