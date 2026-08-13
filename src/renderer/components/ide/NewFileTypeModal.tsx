import React, { useState, useMemo, useEffect, useRef } from "react";
import { FileText, FileCode, BookOpen, Coffee, FolderPlus } from "lucide-react";

export interface NewFileTypeOption {
  id: string;
  label: string;
  description: string;
  shortcut?: string;
  extension: string; // e.g. "", ".py", ".ipynb"
  language: string;  // monaco language id
  icon: React.ReactNode;
  isProject?: boolean;
}

interface NewFileTypeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (option: NewFileTypeOption) => void;
}

const OPTIONS: NewFileTypeOption[] = [
  {
    id: "text-file",
    label: "Text File",
    description: "Built-In",
    shortcut: "Ctrl+N",
    extension: "",
    language: "plaintext",
    icon: <FileText size={16} />,
  },
  {
    id: "python-file",
    label: "Python File",
    description: "Python",
    extension: ".py",
    language: "python",
    icon: <FileCode size={16} />,
  },
  {
    id: "jupyter-notebook",
    label: "Jupyter Notebook",
    description: ".ipynb Support",
    extension: ".ipynb",
    language: "json",
    icon: <BookOpen size={16} />,
  },
  {
    id: "java-file",
    label: "New Java File",
    description: "Project Manager for Java",
    extension: ".java",
    language: "java",
    icon: <Coffee size={16} />,
  },
  {
    id: "java-project",
    label: "New Java Project...",
    description: "Project Manager for Java",
    extension: "",
    language: "plaintext",
    icon: <FolderPlus size={16} />,
    isProject: true,
  },
];

const NewFileTypeModal: React.FC<NewFileTypeModalProps> = ({
  isOpen,
  onClose,
  onSelect,
}) => {
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setHighlighted(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  const filtered = useMemo(() => {
    if (!query.trim()) return OPTIONS;
    const q = query.toLowerCase();
    return OPTIONS.filter((o) => o.label.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlighted((prev) => Math.min(prev + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlighted((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const opt = filtered[highlighted];
        if (opt) {
          onSelect(opt);
        } else if (query.trim()) {
          onSelect({
            id: "custom",
            label: query.trim(),
            description: "",
            extension: "",
            language: "plaintext",
            icon: <FileText size={16} />,
          });
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filtered, highlighted, onClose, onSelect, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-start justify-center pt-32 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-[520px] max-w-[90vw] rounded-lg border border-border bg-topbar shadow-2xl overflow-hidden">
        <div className="px-3 py-2 border-b border-border bg-background/40">
          <span className="text-xs font-medium text-secondary">New File...</span>
        </div>
        <div className="px-2 pt-2">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlighted(0);
            }}
            placeholder="Select File Type or Enter File Name..."
            className="w-full px-2 py-2 rounded bg-background border border-border text-sm text-primary placeholder:text-secondary/60 outline-none focus:border-primary/50"
          />
        </div>
        <div className="max-h-80 overflow-y-auto py-2">
          {filtered.map((opt, index) => (
            <div
              key={opt.id}
              onMouseEnter={() => setHighlighted(index)}
              onClick={() => onSelect(opt)}
              className={`flex items-center justify-between gap-3 px-3 py-2 mx-1 rounded cursor-pointer text-sm ${
                index === highlighted
                  ? "bg-primary/20 text-primary"
                  : "text-secondary hover:bg-btn-hover/60"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {opt.icon}
                <span className="truncate">{opt.label}</span>
                {opt.description && (
                  <span className="text-xs text-secondary/60 truncate">
                    {opt.description}
                  </span>
                )}
              </div>
              {opt.shortcut && (
                <span className="flex items-center gap-1 text-[10px] text-secondary/70 flex-shrink-0">
                  {opt.shortcut.split("+").map((k) => (
                    <kbd
                      key={k}
                      className="px-1.5 py-0.5 rounded border border-border bg-background"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="px-3 py-4 text-xs text-secondary/60 text-center">
              Press Enter to create "{query}"
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default NewFileTypeModal;