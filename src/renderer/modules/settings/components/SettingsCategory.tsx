import React from "react";
import { SettingDefinition } from "../schema/settingsSchema";
import SettingItem from "./SettingItem";

interface SettingsCategoryProps {
  title: string;
  settings: SettingDefinition[];
  highlightQuery?: string;
  scope?: "user" | "workspace";
}

const SettingsCategory: React.FC<SettingsCategoryProps> = ({
  title,
  settings,
  highlightQuery,
  scope,
}) => {
  if (settings.length === 0) return null;

  return (
    <section className="mb-6">
      <h3
        className="text-[15px] font-semibold px-4 pt-3 pb-1 sticky top-0 z-10"
        style={{ color: "var(--vsc-foreground)", backgroundColor: "var(--vsc-editor-background)" }}
      >
        {title}
      </h3>
      <div className="flex flex-col">
        {settings.map((def) => (
          <SettingItem
            key={def.id}
            definition={def}
            highlightQuery={highlightQuery}
            scope={scope}
          />
        ))}
      </div>
    </section>
  );
};

export default SettingsCategory;