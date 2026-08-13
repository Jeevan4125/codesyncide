export const PROMPT_TEMPLATES = {
  explain: (code, language) => `
Explain this ${language || "code"} in detail:

\`\`\`${language || ""}
${code}
\`\`\`

Cover:
1. What the code does
2. How it works step by step
3. Key concepts and patterns used
4. Potential improvements
`,

  fix: (code, language, error) => `
Fix the issues in this ${language || "code"}:

\`\`\`${language || ""}
${code}
\`\`\`

${error ? `Error message: ${error}` : ""}

Provide:
1. The fixed code
2. Explanation of what was wrong
3. Why your fix works
`,

  generate: (description, language) => `
Generate ${language || "code"} for:

${description}

Requirements:
- Clean, production-ready code
- Proper comments and documentation
- Best practices and patterns
- Error handling
- Type safety (if applicable)
`,

  optimize: (code, language) => `
Optimize this ${language || "code"} for better performance and readability:

\`\`\`${language || ""}
${code}
\`\`\`

Provide:
1. The optimized code
2. Explanation of improvements
3. Performance impact analysis
`,

  document: (code, language) => `
Generate comprehensive documentation for this ${language || "code"}:

\`\`\`${language || ""}
${code}
\`\`\`

Include:
1. Overview and purpose
2. API reference (functions, classes, parameters)
3. Usage examples
4. Edge cases and error handling
5. Dependencies and requirements
`,
};

export default PROMPT_TEMPLATES;
