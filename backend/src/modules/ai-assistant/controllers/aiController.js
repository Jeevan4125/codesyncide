import {
  generateAIResponse,
  generateAIResponseSync,
} from "../services/groqService.js";
import { isValidMessages } from "../utils/validators.js";
import { cleanResponse } from "../utils/formatters.js";

export const chat = async (req, res) => {
  try {
    const { messages, context } = req.body;

    if (!isValidMessages(messages)) {
      return res.status(400).json({
        success: false,
        message: "Invalid messages provided",
      });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const stream = await generateAIResponse(messages, context);

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    console.error("AI Chat error:", error);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
};

export const chatSync = async (req, res) => {
  try {
    const { messages, context } = req.body;

    if (!isValidMessages(messages)) {
      return res.status(400).json({
        success: false,
        message: "Invalid messages provided",
      });
    }

    const response = await generateAIResponseSync(messages, context);

    return res.status(200).json({
      success: true,
      response: cleanResponse(response),
    });
  } catch (error) {
    console.error("AI Chat sync error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to generate AI response",
    });
  }
};

export const explainCode = async (req, res) => {
  try {
    const { code, language, fileName } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Code is required",
      });
    }

    const messages = [
      {
        role: "user",
        content: `Explain this ${language || "code"} in detail:\n\n\`\`\`${language || ""}\n${code}\n\`\`\``,
      },
    ];

    const context = {
      fileName,
      language,
      selectedCode: code,
      action: "explain",
    };
    const response = await generateAIResponseSync(messages, context);

    return res.status(200).json({
      success: true,
      response: cleanResponse(response),
    });
  } catch (error) {
    console.error("Explain code error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to explain code",
    });
  }
};

export const fixCode = async (req, res) => {
  try {
    const { code, language, fileName, error } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Code is required",
      });
    }

    const errorContext = error ? `\nError message: ${error}` : "";
    const messages = [
      {
        role: "user",
        content: `Fix the issues in this ${language || "code"}:\n\n\`\`\`${language || ""}\n${code}\n\`\`\`${errorContext}\n\nProvide the fixed code with explanations.`,
      },
    ];

    const context = { fileName, language, selectedCode: code, action: "fix" };
    const response = await generateAIResponseSync(messages, context);

    return res.status(200).json({
      success: true,
      response: cleanResponse(response),
    });
  } catch (error) {
    console.error("Fix code error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fix code",
    });
  }
};

export const generateCode = async (req, res) => {
  try {
    const { description, language, fileName } = req.body;

    if (!description) {
      return res.status(400).json({
        success: false,
        message: "Description is required",
      });
    }

    const messages = [
      {
        role: "user",
        content: `Generate ${language || "code"} for: ${description}\n\nProvide clean, production-ready code with proper comments.`,
      },
    ];

    const context = { fileName, language, action: "generate" };
    const response = await generateAIResponseSync(messages, context);

    return res.status(200).json({
      success: true,
      response: cleanResponse(response),
    });
  } catch (error) {
    console.error("Generate code error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to generate code",
    });
  }
};

export const optimizeCode = async (req, res) => {
  try {
    const { code, language, fileName } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Code is required",
      });
    }

    const messages = [
      {
        role: "user",
        content: `Optimize this ${language || "code"} for better performance and readability:\n\n\`\`\`${language || ""}\n${code}\n\`\`\`\n\nProvide the optimized code with explanations of improvements.`,
      },
    ];

    const context = {
      fileName,
      language,
      selectedCode: code,
      action: "optimize",
    };
    const response = await generateAIResponseSync(messages, context);

    return res.status(200).json({
      success: true,
      response: cleanResponse(response),
    });
  } catch (error) {
    console.error("Optimize code error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to optimize code",
    });
  }
};
