import dotenv from "dotenv";
import { prepareMessages } from "./promptService.js";

dotenv.config();

const getProviderConfig = () => {
  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  const llamaApiKey = process.env.LLAMA_API_KEY?.trim();

  if (groqApiKey) {
    return {
      name: "groq",
      apiKey: groqApiKey,
      baseUrl: "https://api.groq.com/openai/v1",
      model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
    };
  }

  if (llamaApiKey) {
    return {
      name: "llama",
      apiKey: llamaApiKey,
      baseUrl: process.env.LLAMA_BASE_URL?.trim() || "https://api.llama-api.com/v1",
      model: process.env.LLAMA_MODEL?.trim() || "Llama-3.3-70B-Instruct",
    };
  }

  throw new Error("No AI provider key configured");
};

const getProviderErrorMessage = (provider, error) => {
  const status = error?.status || error?.response?.status;
  const message = error?.message || error?.error?.message || error?.response?.data?.error?.message;

  if (status === 401) {
    return `${provider.toUpperCase()} authentication failed. Check the ${provider === "groq" ? "GROQ_API_KEY" : "LLAMA_API_KEY"} value.`;
  }

  if (status === 403) {
    return `${provider.toUpperCase()} rejected the API key or model access. Regenerate the ${provider === "groq" ? "GROQ_API_KEY" : "LLAMA_API_KEY"} and verify the model is enabled.`;
  }

  if (status === 429) {
    return `${provider.toUpperCase()} rate limit exceeded. Please try again later.`;
  }

  if (message) {
    return message;
  }

  return "Failed to generate AI response";
};

const parseOpenAICompatibleStream = async (response) => {
  if (!response.body) {
    throw new Error("No response body available");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  return {
    async *[Symbol.asyncIterator]() {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const part of parts) {
          const lines = part.split("\n");
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;

            const data = trimmed.replace(/^data:\s*/, "").trim();
            if (!data || data === "[DONE]") continue;

            try {
              const json = JSON.parse(data);
              const content = json.choices?.[0]?.delta?.content;
              if (content) {
                yield { choices: [{ delta: { content } }] };
              }
            } catch {
              // Ignore malformed stream fragments and continue
            }
          }
        }
      }
    },
  };
};

const requestProvider = async ({ messages, context, stream = false }) => {
  const provider = getProviderConfig();
  const preparedMessages = prepareMessages(messages, context);

  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      messages: preparedMessages,
      temperature: 0.7,
      max_tokens: 4096,
      top_p: 0.9,
      stream,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    let parsed = null;

    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    throw Object.assign(new Error(text || "Failed to generate AI response"), {
      status: response.status,
      response: { status: response.status, data: parsed },
    });
  }

  if (stream) {
    return parseOpenAICompatibleStream(response);
  }

  const payload = await response.json();
  return payload.choices?.[0]?.message?.content || "";
};

export const generateAIResponse = async (messages, context = {}) => {
  try {
    return await requestProvider({ messages, context, stream: true });
  } catch (error) {
    const provider = process.env.LLAMA_API_KEY ? "llama" : "groq";
    const message = getProviderErrorMessage(provider, error);
    console.error(`${provider.toUpperCase()} API error:`, message);
    throw new Error(message);
  }
};

export const generateAIResponseSync = async (messages, context = {}) => {
  try {
    return await requestProvider({ messages, context, stream: false });
  } catch (error) {
    const provider = process.env.LLAMA_API_KEY ? "llama" : "groq";
    const message = getProviderErrorMessage(provider, error);
    console.error(`${provider.toUpperCase()} API error:`, message);
    throw new Error(message);
  }
};

export default { generateAIResponse, generateAIResponseSync };
