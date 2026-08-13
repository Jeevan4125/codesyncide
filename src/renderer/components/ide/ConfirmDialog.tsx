import React from "react";
import { Info } from "lucide-react";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Use the red "destructive" style for the confirm button (e.g. delete actions) */
  destructive?: boolean;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = "OK",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  destructive = false,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 animate-fadeIn"
      onClick={onCancel}
    >
      <div
        className="bg-card border border-border rounded-lg shadow-2xl max-w-md w-full mx-4 overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar, styled like a native VS Code dialog */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-[#252526]">
          <span className="text-sm font-medium text-primary">{title}</span>
        </div>

        {/* Body */}
        <div className="px-5 py-5 flex items-start gap-3">
          <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Info size={16} className="text-white" />
          </div>
          <p className="text-sm text-primary leading-relaxed">{message}</p>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-1.5 rounded-md border border-border text-sm text-primary hover:bg-btn-hover transition-colors duration-150"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            autoFocus
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors duration-150 ${
              destructive
                ? "bg-red-600 hover:bg-red-500 text-white"
                : "bg-primary hover:bg-primary/90 text-background"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;