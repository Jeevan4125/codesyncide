const AI_API_URL = "https://codesync-backend-iuc4.onrender.com/api/ai";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  error?: boolean;
}

export interface ChatContext {
  fileName?: string;
  language?: string;
  selectedCode?: string;
  fullContent?: string;
  cursorPosition?: number;
}

export const sendChatMessage = async (
  messages: { role: "user" | "assistant"; content: string }[],
  context: ChatContext = {},
  onChunk: (chunk: string) => void,
): Promise<void> => {
  try {
    const token = await getToken();

    const response = await fetch(`${AI_API_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ messages, context }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(
        error.message || `HTTP error! status: ${response.status}`,
      );
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      throw new Error("No reader available");
    }

    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6);
          if (data === "[DONE]") {
            return;
          }
          try {
            const parsed = JSON.parse(data);
            if (parsed.content) {
              onChunk(parsed.content);
            }
            if (parsed.error) {
              throw new Error(parsed.error);
            }
          } catch (e) {
            console.error("Error parsing SSE data:", e);
          }
        }
      }
    }
  } catch (error) {
    console.error("AI Chat error:", error);
    throw error;
  }
};

const getToken = async (): Promise<string> => {
  try {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI) {
      const token = await electronAPI.getStore("authToken");
      return token || "";
    }
    return "";
  } catch (error) {
    console.error("Error getting token:", error);
    return "";
  }
};

export const explainCode = async (
  code: string,
  language?: string,
  fileName?: string,
): Promise<string> => {
  const token = await getToken();
  const response = await fetch(`${AI_API_URL}/explain`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code, language, fileName }),
  });

  if (!response.ok) {
    throw new Error("Failed to explain code");
  }

  const data = await response.json();
  return data.response;
};

export const fixCode = async (
  code: string,
  language?: string,
  fileName?: string,
  error?: string,
): Promise<string> => {
  const token = await getToken();
  const response = await fetch(`${AI_API_URL}/fix`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code, language, fileName, error }),
  });

  if (!response.ok) {
    throw new Error("Failed to fix code");
  }

  const data = await response.json();
  return data.response;
};

export const generateCode = async (
  description: string,
  language?: string,
  fileName?: string,
): Promise<string> => {
  const token = await getToken();
  const response = await fetch(`${AI_API_URL}/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ description, language, fileName }),
  });

  if (!response.ok) {
    throw new Error("Failed to generate code");
  }

  const data = await response.json();
  return data.response;
};

export const optimizeCode = async (
  code: string,
  language?: string,
  fileName?: string,
): Promise<string> => {
  const token = await getToken();
  const response = await fetch(`${AI_API_URL}/optimize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code, language, fileName }),
  });

  if (!response.ok) {
    throw new Error("Failed to optimize code");
  }

  const data = await response.json();
  return data.response;
};