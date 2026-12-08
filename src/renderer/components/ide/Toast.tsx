import React, { useEffect } from "react";
import { CheckCircle2, XCircle, Info } from "lucide-react";

export interface ToastData {
  id: number;
  message: string;
  type: "success" | "error" | "info";
  duration?: number;
}

interface ToastProps {
  toasts: ToastData[];
  onDismiss: (id: number) => void;
}

const iconFor = (type: ToastData["type"]) => {
  switch (type) {
    case "success":
      return <CheckCircle2 size={14} className="text-green-400" />;
    case "error":
      return <XCircle size={14} className="text-red-400" />;
    default:
      return <Info size={14} className="text-blue-400" />;
  }
};

const ToastItem: React.FC<{ toast: ToastData; onDismiss: (id: number) => void }> = ({
  toast,
  onDismiss,
}) => {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), toast.duration ?? 2500);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-[#252526] border border-[#454545] rounded-md shadow-xl text-xs text-[#cccccc] animate-slideUp min-w-[220px]">
      {iconFor(toast.type)}
      <span className="truncate">{toast.message}</span>
    </div>
  );
};

const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-10 right-4 z-[1100] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <ToastItem toast={t} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;