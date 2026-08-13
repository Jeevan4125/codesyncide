import type * as monacoEditor from "monaco-editor";

export function registerSnippetProvider(monacoNS: typeof monacoEditor): void {
  // Register the insertSnippet command if it doesn't exist
  try {
    monacoNS.editor.registerCommand("editor.action.insertSnippet", (accessor: any, ...args: any[]) => {
      const editor = accessor.get(monacoNS.editor);
      const snippet = args[0]?.snippet || args[0] || "";
      
      if (editor && snippet) {
        const position = editor.getPosition();
        if (position) {
          editor.executeEdits("insertSnippet", [
            {
              range: new monacoNS.Range(
                position.lineNumber,
                position.column,
                position.lineNumber,
                position.column
              ),
              text: snippet,
            },
          ]);
        }
      }
    });
  } catch (error) {
    console.warn("Failed to register insertSnippet command:", error);
  }
}