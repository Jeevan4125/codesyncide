import React, { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { EditorTabManager, EditorPageId } from "./EditorTabManager";

const PAGE_LABELS: Record<EditorPageId, string> = {
  settings: "Settings",
  "settings.json": "Settings (JSON)",
  profiles: "Profiles",
  keyboardShortcuts: "Keyboard Shortcuts",
  "keybindings.json": "Keybindings (JSON)",
  extensions: "Extensions",
  snippets: "Snippets",
  tasks: "Tasks",
  themes: "Themes",
  search: "Search",
};

/**
 * EditorRequestToast (Phase 1 placeholder)
 * -------------------------------------------
 * Phase 2 will implement real editor tabs (EditorTabManager / EditorPage /
 * VirtualEditor) that actually render Settings/Profiles/etc. as tabs beside
 * code files. Until then, this component gives visible, honest feedback
 * that a command executed successfully end-to-end: it subscribes to
 * EditorTabManager and shows a brief VS-Code-style notification toast
 * naming the page that was requested.
 *
 * This is intentionally NOT a modal and NOT a fake settings page - it is
 * clearly a transitional confirmation so Phase 1 is fully testable without
 * pretending Phase 2 work is already done.
 */
const EditorRequestToast: React.FC = () => {
  const [visiblePage, setVisiblePage] = useState<EditorPageId | null>(null);

  useEffect(() => {
    const unsubscribe = EditorTabManager.subscribe((request) => {
      setVisiblePage(request.pageId);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!visiblePage) return;
    const t = setTimeout(() => setVisiblePage(null), 2500);
    return () => clearTimeout(t);
  }, [visiblePage]);

  if (!visiblePage) return null;

  return (
    <div className="fixed bottom-10 right-4 z-[1500] flex items-center gap-2.5 bg-[#252526] border border-[#454545] rounded-md shadow-2xl px-3.5 py-2.5 text-[13px] text-[#cccccc] animate-fadeIn">
      <Info size={15} className="text-[#4fc1ff] flex-shrink-0" />
      <span>
        Opening <span className="font-medium">{PAGE_LABELS[visiblePage]}</span>{" "}
        <span className="text-[#8a8a8a]">(editor tab UI arrives in Phase 2)</span>
      </span>
    </div>
  );
};

export default EditorRequestToast;