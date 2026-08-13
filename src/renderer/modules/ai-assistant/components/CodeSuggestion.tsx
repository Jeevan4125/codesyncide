import React, { useState } from "react";
import {
  Check,
  X,
  Copy,
  Check as CheckIcon,
  Lightbulb,
  ArrowRight,
  Code,
} from "lucide-react";

interface CodeSuggestionProps {
  suggestion: {
    type: "inline" | "block" | "fix" | "completion";
    content: string;
    description?: string;
    priority?: number;
  };
  onAccept: () => void;
  onReject: () => void;
  onApply?: () => void;
}

const CodeSuggestion: React.FC<CodeSuggestionProps> = ({
  suggestion,
  onAccept,
  onReject,
  onApply,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(suggestion.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getTypeColor = () => {
    switch (suggestion.type) {
      case "inline":
        return "border-blue-500";
      case "block":
        return "border-purple-500";
      case "fix":
        return "border-green-500";
      case "completion":
        return "border-yellow-500";
      default:
        return "border-primary";
    }
  };

  const getTypeIcon = () => {
    switch (suggestion.type) {
      case "inline":
        return <Code size={14} className="text-blue-400" />;
      case "block":
        return <Lightbulb size={14} className="text-purple-400" />;
      case "fix":
        return <Check size={14} className="text-green-400" />;
      case "completion":
        return <ArrowRight size={14} className="text-yellow-400" />;
      default:
        return <Lightbulb size={14} className="text-primary" />;
    }
  };

  return (
    <div
      className={`border-l-3 ${getTypeColor()} bg-btn-hover rounded-r-lg p-3 my-2`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {getTypeIcon()}
          <span className="text-xs font-medium text-primary capitalize">
            {suggestion.type} Suggestion
          </span>
          {suggestion.priority !== undefined && (
            <span
              className={`text-[9px] px-1.5 py-0.5 rounded ${
                suggestion.priority > 0.7
                  ? "bg-green-500/20 text-green-400"
                  : suggestion.priority > 0.4
                    ? "bg-yellow-500/20 text-yellow-400"
                    : "bg-red-500/20 text-red-400"
              }`}
            >
              {Math.round(suggestion.priority * 100)}% confidence
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleCopy}
            className="p-1 rounded hover:bg-btn-hover transition-colors duration-150 text-secondary/50 hover:text-secondary"
            title="Copy"
          >
            {copied ? (
              <CheckIcon size={12} className="text-green-500" />
            ) : (
              <Copy size={12} />
            )}
          </button>
          <button
            onClick={onAccept}
            className="p-1 rounded hover:bg-green-500/20 transition-colors duration-150 text-secondary/50 hover:text-green-500"
            title="Accept"
          >
            <Check size={14} />
          </button>
          <button
            onClick={onReject}
            className="p-1 rounded hover:bg-red-500/20 transition-colors duration-150 text-secondary/50 hover:text-red-500"
            title="Reject"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {suggestion.description && (
        <p className="text-xs text-secondary/70 mb-2">
          {suggestion.description}
        </p>
      )}

      <pre className="text-xs text-secondary/80 bg-[#1E1E1E] p-2 rounded overflow-x-auto">
        <code>{suggestion.content}</code>
      </pre>

      {onApply && (
        <button
          onClick={onApply}
          className="mt-2 text-xs text-primary hover:underline flex items-center gap-1"
        >
          <ArrowRight size={12} />
          Apply this suggestion
        </button>
      )}
    </div>
  );
};

export default CodeSuggestion;
