import React, { useEffect, useRef } from "react";
import type * as monacoEditor from "monaco-editor";
import * as monaco from "monaco-editor";
import { setActiveDiffEditor, unregisterEditor } from "./editorAccess";

interface MonacoDiffViewProps {
  original: string;
  modified: string;
  language: string;
  theme: string;
  options?: monacoEditor.editor.IDiffEditorConstructionOptions;
  onMount?: (
    editor: monacoEditor.editor.IStandaloneDiffEditor,
    monaco: typeof monacoEditor,
  ) => void;
}

const MonacoDiffView: React.FC<MonacoDiffViewProps> = ({
  original,
  modified,
  language,
  theme,
  options,
  onMount,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monacoEditor.editor.IStandaloneDiffEditor | null>(null);
  const originalModelRef = useRef<monacoEditor.editor.ITextModel | null>(null);
  const modifiedModelRef = useRef<monacoEditor.editor.ITextModel | null>(null);
  const onMountRef = useRef(onMount);
  onMountRef.current = onMount;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const modelId = `diff-${crypto.randomUUID()}`;
    const originalModel = monaco.editor.createModel(
      original,
      language,
      monaco.Uri.parse(`inmemory://codesync/${modelId}/original`),
    );
    const modifiedModel = monaco.editor.createModel(
      modified,
      language,
      monaco.Uri.parse(`inmemory://codesync/${modelId}/modified`),
    );
    const editor = monaco.editor.createDiffEditor(container, {
      automaticLayout: true,
      ...options,
      theme,
    });

    originalModelRef.current = originalModel;
    modifiedModelRef.current = modifiedModel;
    editorRef.current = editor;
    editor.setModel({ original: originalModel, modified: modifiedModel });
    const modifiedEditor = editor.getModifiedEditor();
    const focusListeners = [
      editor.getOriginalEditor().onDidFocusEditorText(() => setActiveDiffEditor(editor, monaco)),
      modifiedEditor.onDidFocusEditorText(() => setActiveDiffEditor(editor, monaco)),
    ];
    setActiveDiffEditor(editor, monaco);
    onMountRef.current?.(editor, monaco);

    return () => {
      focusListeners.forEach((listener) => listener.dispose());
      unregisterEditor(modifiedEditor);
      editor.setModel(null);
      editor.dispose();
      originalModel.dispose();
      modifiedModel.dispose();
      editorRef.current = null;
      originalModelRef.current = null;
      modifiedModelRef.current = null;
    };
  }, []);

  useEffect(() => {
    const originalModel = originalModelRef.current;
    const modifiedModel = modifiedModelRef.current;
    if (!originalModel || !modifiedModel) return;

    if (originalModel.getValue() !== original) originalModel.setValue(original);
    if (modifiedModel.getValue() !== modified) modifiedModel.setValue(modified);

    monaco.editor.setModelLanguage(originalModel, language);
    monaco.editor.setModelLanguage(modifiedModel, language);
  }, [language, modified, original]);

  useEffect(() => {
    editorRef.current?.updateOptions(options ?? {});
    monaco.editor.setTheme(theme);
  }, [options, theme]);

  return <div ref={containerRef} className="h-full w-full" />;
};

export default MonacoDiffView;
