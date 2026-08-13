import React, { useState } from "react";
import { Copy, Check } from "lucide-react";

interface CodeBlockProps {
  code: string;
  language?: string;
  fileName?: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language = "javascript",
  fileName,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group my-2">
      {fileName && (
        <div className="text-xs text-secondary/70 px-4 py-1 bg-[#1E1E1E] border-b border-border rounded-t-lg">
          {fileName}
        </div>
      )}
      <div
        className={`bg-[#1E1E1E] rounded-lg overflow-hidden border border-border ${fileName ? "rounded-t-none" : ""}`}
      >
        {language && !fileName && (
          <div className="text-xs text-secondary/70 px-4 py-1 bg-[#252526] border-b border-border">
            {language}
          </div>
        )}
        <pre className="p-4 text-xs text-secondary/80 overflow-x-auto font-mono">
          <code>{code}</code>
        </pre>
      </div>
      <button
        onClick={handleCopy}
        className="absolute top-2 right-2 p-1.5 rounded bg-btn-hover opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-secondary hover:text-primary"
      >
        {copied ? (
          <Check size={14} className="text-green-500" />
        ) : (
          <Copy size={14} />
        )}
      </button>
    </div>
  );
};

export default CodeBlock;
