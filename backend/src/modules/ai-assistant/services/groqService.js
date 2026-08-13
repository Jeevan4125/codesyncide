import Groq from "groq-sdk";
import dotenv from "dotenv";
import { prepareMessages } from "./promptService.js";

dotenv.config();

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

export const generateAIResponse = async (messages, context = {}) => {
  try {
    const groqMessages = prepareMessages(messages, context);

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: groqMessages,
      temperature: 0.7,
      max_tokens: 4096,
      top_p: 0.9,
      stream: true,
    });

    return response;
  } catch (error) {
    console.error("Groq API error:", error);
    throw new Error("Failed to generate AI response");
  }
};

export const generateAIResponseSync = async (messages, context = {}) => {
  try {
    const groqMessages = prepareMessages(messages, context);

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: groqMessages,
      temperature: 0.7,
      max_tokens: 4096,
      top_p: 0.9,
    });

    return response.choices[0]?.message?.content || "";
  } catch (error) {
    console.error("Groq API error:", error);
    throw new Error("Failed to generate AI response");
  }
};

export default { generateAIResponse, generateAIResponseSync };
