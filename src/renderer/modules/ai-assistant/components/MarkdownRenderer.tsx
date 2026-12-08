import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Copy, Check } from "lucide-react";

interface MarkdownRendererProps {
  content: string;
  variant?: "default" | "chat";
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  variant = "default",
}) => {
  const [copied, setCopied] = useState("");
  const isChat = variant === "chat";

  const copyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(""), 2000);
  };

  return (
    <div className="prose prose-invert prose-xs max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children }) {
            const match = /language-(\w+)/.exec(className || "");
            const code = String(children).replace(/\n$/, "");

            if (match) {
              return (
                <div className="relative my-2 group">
                  <button
                    onClick={() => copyCode(code)}
                    className="absolute top-1.5 right-1.5 z-10 p-0.5 rounded bg-zinc-700/80 hover:bg-zinc-600 transition-colors"
                  >
                    {copied === code ? (
                      <Check size={11} className="text-green-400" />
                    ) : (
                      <Copy size={11} />
                    )}
                  </button>
                  <SyntaxHighlighter
                    style={vscDarkPlus}
                    language={match[1]}
                    PreTag="div"
                    className="!text-[10px]"
                  >
                    {code}
                  </SyntaxHighlighter>
                </div>
              );
            }

            return (
              <code className="bg-zinc-800 rounded px-1 py-0.5 text-[10px] text-cyan-400">
                {children}
              </code>
            );
          },

          h1: ({ children }) => (
            <h1 className={`text-sm font-bold mt-3 mb-2 ${isChat ? "text-white" : "text-primary"}`}>
              {children}
            </h1>
          ),

          h2: ({ children }) => (
            <h2 className={`text-xs font-semibold mt-2.5 mb-1.5 ${isChat ? "text-white" : "text-primary"}`}>
              {children}
            </h2>
          ),

          h3: ({ children }) => (
            <h3 className={`text-[11px] font-semibold mt-2 mb-1 ${isChat ? "text-white" : "text-primary"}`}>
              {children}
            </h3>
          ),

          p: ({ children }) => (
            <p className={`leading-relaxed ${isChat ? "my-0 text-[13px] text-white" : "my-1 text-[10px] leading-5 text-secondary"}`}>
              {children}
            </p>
          ),

          ul: ({ children }) => (
            <ul className={`list-disc ml-4 my-1 ${isChat ? "text-[13px] text-white" : "text-[10px] text-secondary"}`}>
              {children}
            </ul>
          ),

          ol: ({ children }) => (
            <ol className={`list-decimal ml-4 my-1 ${isChat ? "text-[13px] text-white" : "text-[10px] text-secondary"}`}>
              {children}
            </ol>
          ),

          li: ({ children }) => (
            <li className={`my-0.5 ${isChat ? "text-[13px] text-white" : "text-[10px] text-secondary"}`}>{children}</li>
          ),

          blockquote: ({ children }) => (
            <blockquote className={`border-l-3 border-blue-500 pl-2.5 italic my-1.5 ${isChat ? "text-[13px] text-white/90" : "text-[10px] text-secondary/80"}`}>
              {children}
            </blockquote>
          ),

          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`${isChat ? "text-cyan-200" : "text-blue-400"} underline ${isChat ? "text-[13px]" : "text-[10px]"}`}
            >
              {children}
            </a>
          ),

          strong: ({ children }) => (
            <strong className={`font-semibold ${isChat ? "text-white text-[13px]" : "text-primary text-[10px]"}`}>
              {children}
            </strong>
          ),

          em: ({ children }) => (
            <em className={`italic ${isChat ? "text-white/90 text-[13px]" : "text-secondary/70 text-[10px]"}`}>{children}</em>
          ),

          hr: () => <hr className="my-3 border-zinc-700" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

export default MarkdownRenderer;
