import SYSTEM_PROMPTS from "../prompts/systemPrompts.js";
import PROMPT_TEMPLATES from "../prompts/templates.js";

export const buildSystemPrompt = (context = {}) => {
  const { action, language, fileName } = context;

  let prompt = SYSTEM_PROMPTS.default;

  if (action === "review") {
    prompt += "\n\n" + SYSTEM_PROMPTS.codeReview;
  } else if (action === "document") {
    prompt += "\n\n" + SYSTEM_PROMPTS.documentation;
  } else if (action === "debug") {
    prompt += "\n\n" + SYSTEM_PROMPTS.debug;
  }

  if (language) {
    prompt += `\n\nLanguage: ${language}`;
  }
  if (fileName) {
    prompt += `\nFile: ${fileName}`;
  }

  return prompt;
};

export const buildUserPrompt = (action, data = {}) => {
  const { code, language, description, error } = data;

  switch (action) {
    case "explain":
      return PROMPT_TEMPLATES.explain(code, language);
    case "fix":
      return PROMPT_TEMPLATES.fix(code, language, error);
    case "generate":
      return PROMPT_TEMPLATES.generate(description, language);
    case "optimize":
      return PROMPT_TEMPLATES.optimize(code, language);
    case "document":
      return PROMPT_TEMPLATES.document(code, language);
    default:
      return data.message || "";
  }
};

export const buildContextMessage = (context = {}) => {
  const { fileName, language, selectedCode, fullContent } = context;
  let message = "";

  if (fileName) {
    message += `\nCurrent File: ${fileName}`;
  }
  if (language) {
    message += `\nLanguage: ${language}`;
  }
  if (selectedCode) {
    message += `\n\nSelected Code:\n\`\`\`${language || ""}\n${selectedCode}\n\`\`\``;
  }
  if (fullContent) {
    message += `\n\nFull File Content:\n\`\`\`${language || ""}\n${fullContent}\n\`\`\``;
  }

  return message;
};

export const prepareMessages = (messages, context = {}, action = "chat") => {
  const systemPrompt = buildSystemPrompt({ ...context, action });
  const contextMessage = buildContextMessage(context);

  const preparedMessages = [
    {
      role: "system",
      content:
        systemPrompt +
        (contextMessage ? `\n\nContext:\n${contextMessage}` : ""),
    },
  ];

  for (const msg of messages) {
    preparedMessages.push({
      role: msg.role,
      content: msg.content,
    });
  }

  return preparedMessages;
};

export default {
  buildSystemPrompt,
  buildUserPrompt,
  buildContextMessage,
  prepareMessages,
};
