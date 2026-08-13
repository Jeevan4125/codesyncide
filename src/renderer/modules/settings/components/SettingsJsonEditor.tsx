import React, { useCallback, useEffect, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { AlertTriangle } from "lucide-react";
import { SettingsStore } from "../store/SettingsStore";
import { useAllUserSettings } from "../store/useSettingsStore";
import { getMonacoTheme } from "../../../monacoSetup";
import { ThemeService } from "../../theme-manager/services/ThemeService";

const SettingsJsonEditor: React.FC = () => {
  const userSettings = useAllUserSettings();
  const [draft, setDraft] = useState(() =>
    JSON.stringify(userSettings, null, 2),
  );
  const [error, setError] = useState<string | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const lastExternalValue = useRef(draft);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const serialized = JSON.stringify(userSettings, null, 2);
    if (serialized === lastExternalValue.current) return;
    lastExternalValue.current = serialized;
    setDraft(serialized);
    if (editorRef.current) {
      const model = editorRef.current.getModel();
      if (model && model.getValue() !== serialized) {
        model.setValue(serialized);
      }
    }
  }, [userSettings]);

  const handleChange = useCallback((value: string | undefined) => {
    const next = value ?? "";
    setDraft(next);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      try {
        const parsed = JSON.parse(next);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          throw new Error("settings.json must contain a JSON object");
        }
        setError(null);
        lastExternalValue.current = next;
        SettingsStore.setAllUser(parsed);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Invalid JSON");
      }
    }, 400);
  }, []);

  const handleMount: OnMount = useCallback((editor) => {
    editorRef.current = editor;
  }, []);

  // Monaco theme now follows the app's active color theme instead of being
  // locked to "vs-dark". getMonacoTheme() reads data-theme-kind off the DOM
  // root, and we re-run it whenever ThemeService reports a theme change.
  const [monacoTheme, setMonacoTheme] = useState(() => getMonacoTheme());

  useEffect(() => {
    const unsubscribe = ThemeService.subscribe(() => {
      setMonacoTheme(getMonacoTheme());
    });
    return unsubscribe;
  }, []);

  return (
    <div
      className="h-full flex flex-col"
      style={{ backgroundColor: "var(--vsc-editor-background)" }}
    >
      {error && (
        <div
          className="flex items-center gap-2 px-4 py-1.5 text-[12px] flex-shrink-0 border-b"
          style={{
            backgroundColor: "var(--vsc-error-foreground)",
            color: "var(--vsc-editor-background)",
            borderColor: "var(--vsc-error-foreground)",
            opacity: 0.9,
          }}
        >
          <AlertTriangle size={13} className="flex-shrink-0" />
          <span>
            {error} — edits won&apos;t sync to Settings until this is valid
            JSON.
          </span>
        </div>
      )}
      <div className="flex-1 overflow-hidden">
        <Editor
          height="100%"
          path="settings.json"
          language="json"
          defaultValue={draft}
          onChange={handleChange}
          onMount={handleMount}
          theme={monacoTheme}
          options={{
            fontFamily: 'Consolas, "Courier New", monospace',
            fontSize: 13,
            lineHeight: 1.5,
            minimap: { enabled: false },
            tabSize: 2,
            insertSpaces: true,
            renderWhitespace: "selection",
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
};

export default SettingsJsonEditor;