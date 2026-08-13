import React from "react";
import { SETTING_CATEGORIES, SettingCategoryId } from "../schema/settingsSchema";

export type SettingsScopeTab = "user" | "workspace";

interface SettingsSidebarProps {
  activeCategory: SettingCategoryId;
  onSelectCategory: (id: SettingCategoryId) => void;
  activeScope: SettingsScopeTab;
  onSelectScope: (scope: SettingsScopeTab) => void;
}

const SettingsSidebar: React.FC<SettingsSidebarProps> = ({
  activeCategory,
  onSelectCategory,
  activeScope,
  onSelectScope,
}) => {
  return (
    <div
      className="w-[260px] flex-shrink-0 border-r overflow-y-auto scrollbar-thin"
      style={{
        borderColor: "var(--vsc-side-bar-border)",
        backgroundColor: "var(--vsc-side-bar-background)",
      }}
    >
      <div className="flex items-center gap-4 px-4 pt-4 pb-2 text-[13px]">
        <button
          onClick={() => onSelectScope("user")}
          className="pb-1.5 border-b-2 transition-colors duration-100"
          style={{
            color: activeScope === "user" ? "var(--vsc-foreground)" : "var(--vsc-description-foreground)",
            borderColor: activeScope === "user" ? "var(--vsc-accent-color)" : "transparent",
          }}
        >
          User
        </button>
        <button
          onClick={() => onSelectScope("workspace")}
          className="pb-1.5 border-b-2 transition-colors duration-100"
          style={{
            color: activeScope === "workspace" ? "var(--vsc-foreground)" : "var(--vsc-description-foreground)",
            borderColor: activeScope === "workspace" ? "var(--vsc-accent-color)" : "transparent",
          }}
        >
          Workspace
        </button>
      </div>

      <nav className="px-2 pb-4 pt-1">
        {SETTING_CATEGORIES.map((cat) => {
          const isActive = cat.id === activeCategory;
          return (
            <button
              key={cat.id}
              onClick={() => onSelectCategory(cat.id)}
              className="w-full text-left px-3 py-[5px] rounded-[3px] text-[13px] mb-0.5 transition-colors duration-100"
              style={{
                backgroundColor: isActive ? "var(--vsc-menu-selection-background)" : "transparent",
                color: isActive ? "var(--vsc-menu-selection-foreground)" : "var(--vsc-foreground)",
              }}
              onMouseEnter={(e) => {
                if (!isActive) e.currentTarget.style.backgroundColor = "var(--vsc-menu-background)";
              }}
              onMouseLeave={(e) => {
                if (!isActive) e.currentTarget.style.backgroundColor = "transparent";
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default SettingsSidebar;