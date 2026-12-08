import React, { useEffect, useMemo, useState } from "react";
import { Settings as SettingsCog } from "lucide-react";
import SettingsSearch, { SettingsFilterMode } from "./SettingsSearch";
import SettingsSidebar, { SettingsScopeTab } from "./SettingsSidebar";
import SettingsCategory from "./SettingsCategory";
import {
  SETTING_CATEGORIES,
  SettingCategoryId,
  SettingDefinition,
  getSettingsForCategory,
  searchSettings,
  supportsWorkspaceScope,
} from "../schema/settingsSchema";
import { SettingsStore } from "../store/SettingsStore";
import { useModifiedSettingIds } from "../store/useSettingsStore";

interface SettingsEditorProps {
  onOpenJson: () => void;
}

const SettingsEditor: React.FC<SettingsEditorProps> = ({ onOpenJson }) => {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] =
    useState<SettingCategoryId>("commonlyUsed");
  const [activeScope, setActiveScope] = useState<SettingsScopeTab>("user");
  const [filterMode, setFilterMode] = useState<SettingsFilterMode>("all");
  const modifiedIds = useModifiedSettingIds();

  useEffect(() => {
    const handleOpenNotificationSettings = () => {
      setQuery("");
      setActiveScope("user");
      setActiveCategory("notifications");
    };
    window.addEventListener("openNotificationSettings", handleOpenNotificationSettings);
    return () =>
      window.removeEventListener("openNotificationSettings", handleOpenNotificationSettings);
  }, []);

  const groupedResults = useMemo(() => {
    let base: SettingDefinition[];
    if (query.trim()) {
      base = searchSettings(query);
    } else {
      base = getSettingsForCategory(activeCategory);
    }

    if (filterMode === "modified") {
      base = base.filter((s) => activeScope === "workspace"
        ? SettingsStore.isModified(s.id, "workspace")
        : modifiedIds.includes(s.id));
    } else if (filterMode === "user") {
      base = base.filter((s) => SettingsStore.getScope(s.id) === "user");
    } else if (filterMode === "workspace") {
      base = base.filter((s) => supportsWorkspaceScope(s));
    }
    if (activeScope === "workspace") {
      base = base.filter(supportsWorkspaceScope);
    }

    if (!query.trim()) {
      return [{ categoryLabel: null as string | null, items: base }];
    }

    const byCategory = new Map<SettingCategoryId, SettingDefinition[]>();
    for (const item of base) {
      const list = byCategory.get(item.category) ?? [];
      list.push(item);
      byCategory.set(item.category, list);
    }
    return SETTING_CATEGORIES.filter((c) => byCategory.has(c.id)).map((c) => ({
      categoryLabel: c.label,
      items: byCategory.get(c.id) ?? [],
    }));
  }, [query, activeCategory, activeScope, filterMode, modifiedIds]);

  const totalResults = groupedResults.reduce((n, g) => n + g.items.length, 0);
  const activeCategoryLabel =
    SETTING_CATEGORIES.find((c) => c.id === activeCategory)?.label ?? "";

  return (
    <div
      className="h-full flex flex-col"
      style={{
        backgroundColor: "var(--vsc-editor-background)",
        color: "var(--vsc-foreground)",
      }}
    >
      <SettingsSearch
        query={query}
        onQueryChange={setQuery}
        filterMode={filterMode}
        onFilterModeChange={setFilterMode}
        onOpenJson={onOpenJson}
      />

      <div className="flex-1 flex overflow-hidden">
        <SettingsSidebar
          activeCategory={activeCategory}
          onSelectCategory={(cat) => {
            setActiveCategory(cat);
            setQuery("");
          }}
          activeScope={activeScope}
          onSelectScope={setActiveScope}
        />

        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {!query.trim() && (
            <div
              className="px-4 pt-4 pb-1 flex items-center gap-2 text-[12px]"
              style={{ color: "var(--vsc-description-foreground)" }}
            >
              <SettingsCog size={13} />
              <span>
                {activeScope === "user" ? "User" : "Workspace"} &gt;{" "}
                {activeCategoryLabel}
              </span>
            </div>
          )}

          {totalResults === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center px-6">
              <p
                className="text-[13px]"
                style={{ color: "var(--vsc-description-foreground)" }}
              >
                No settings found{query.trim() ? ` for "${query}"` : ""}.
              </p>
            </div>
          ) : (
            groupedResults.map((group, idx) => (
              <SettingsCategory
                key={group.categoryLabel ?? idx}
                title={group.categoryLabel ?? activeCategoryLabel}
                settings={group.items}
                highlightQuery={query}
                scope={activeScope}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default SettingsEditor;