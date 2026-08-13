import React from "react";
import { ChevronRight, ChevronLeft } from "lucide-react";

interface RightSidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onToggleAI?: () => void;
  isAICollapsed?: boolean;
}

const RightSidebar: React.FC<RightSidebarProps> = ({
  isOpen,
  onToggle,
  onToggleAI,
  isAICollapsed = false,
}) => {
  // If not open, return null (hide completely)
  if (!isOpen) {
    return null;
  }

  return (
    <>
      {/* Center Divider Toggle Button */}
      <button
        onClick={() => {
          if (onToggleAI) {
            console.log(
              "RightSidebar: Center toggle clicked, calling onToggleAI",
            );
            onToggleAI();
          }
        }}
        className={`absolute z-10 w-4 h-8 rounded-l bg-card border border-border flex items-center justify-center hover:bg-btn-hover transition-all duration-200 shadow-md ${
          isAICollapsed ? "right-[32px]" : "right-[340px]"
        }`}
        style={{ top: "50%", transform: "translateY(-50%)" }}
        title={isAICollapsed ? "Open AI Assistant" : "Close AI Assistant"}
      >
        {isAICollapsed ? (
          <ChevronLeft size={12} className="text-secondary" />
        ) : (
          <ChevronRight size={12} className="text-secondary" />
        )}
      </button>

      {/* Empty Sidebar - Just the toggle button */}
      <div className="bg-card border-l border-border flex flex-col h-full transition-all duration-300 ease-in-out flex-shrink-0 relative w-[260px] overflow-hidden">
        {/* Empty content - just the header with close button */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-border flex-shrink-0">
          <span className="text-xs font-medium text-primary">Panel</span>
          <button
            onClick={onToggle}
            className="p-1 rounded hover:bg-btn-hover text-secondary/40 hover:text-secondary transition-colors"
          >
            <ChevronRight size={14} />
          </button>
        </div>
        <div className="flex-1 overflow-hidden p-3">
          <div className="text-xs text-secondary/40 text-center py-8">
            No content
          </div>
        </div>
      </div>
    </>
  );
};

export default RightSidebar;
