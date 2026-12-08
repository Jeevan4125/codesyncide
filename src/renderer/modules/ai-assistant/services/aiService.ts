const resolveAiApiUrl = (): string => {
  const candidates = [
    (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/+$/, ""),
    "http://localhost:5000/api",
    "https://codesync-backend-iuc4.onrender.com/api",
  ];

  return `${candidates.find(Boolean)}/ai`;
};

const AI_API_URL = resolveAiApiUrl();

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
      let errorMessage = `HTTP error! status: ${response.status}`;

      try {
        const text = await response.text();
        if (text) {
          const parsed = JSON.parse(text);
          errorMessage = parsed.message || parsed.error || text;
        }
      } catch {
        try {
          const raw = await response.clone().text();
          if (raw) errorMessage = raw;
        } catch {
          errorMessage = `HTTP error! status: ${response.status}`;
        }
      }

      throw new Error(errorMessage);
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
      const chunks = buffer.split(/\r?\n\r?\n/);
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        const lines = chunk.split(/\r?\n/);

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;

          const data = trimmed.replace(/^data:\s*/, "").trim();
          if (!data || data === "[DONE]") {
            if (data === "[DONE]") return;
            continue;
          }

          try {
            const parsed = JSON.parse(data);

            if (parsed?.error) {
              throw new Error(parsed.error);
            }

            if (typeof parsed?.content === "string") {
              onChunk(parsed.content);
            }
          } catch (error) {
            if (data === "[DONE]") {
              return;
            }

            if (error instanceof SyntaxError) {
              console.warn("Ignoring non-JSON SSE payload:", data);
              continue;
            }

            throw error;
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