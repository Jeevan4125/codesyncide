import React from "react";
import { AlertTriangle } from "lucide-react";

const ProblemsPanel: React.FC = () => {
  return (
    <div className="h-full p-3 font-mono text-xs overflow-y-auto">
      <div className="flex items-center gap-2 text-yellow-500">
        <AlertTriangle size={14} />
        <span>Warning: 'useState' is defined but never used</span>
        <span className="text-secondary/50 text-[10px] ml-auto">App.tsx:3</span>
      </div>
      <div className="flex items-center gap-2 text-yellow-500 mt-1">
        <AlertTriangle size={14} />
        <span>Warning: Missing return type on function</span>
        <span className="text-secondary/50 text-[10px] ml-auto">AuthContext.tsx:45</span>
      </div>
    </div>
  );
};

export default ProblemsPanel;