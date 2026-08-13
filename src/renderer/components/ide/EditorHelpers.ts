// src/renderer/ide/EditorHelpers.ts

// Get the Monaco editor instance
export const getMonacoEditor = (): any => {
  // Try multiple ways to find the editor
  const editorElement = document.querySelector('.monaco-editor');
  if (editorElement) {
    // Try different property names
    const editor =
      (editorElement as any).__editor ||
      (editorElement as any)._editor ||
      (editorElement as any).editor;
    if (editor && typeof editor.getModel === 'function') {
      return editor;
    }
  }

  // Try from the global monaco object
  if ((window as any).monaco) {
    try {
      const editors = (window as any).monaco.editor.getEditors?.();
      if (editors && editors.length > 0) {
        return editors[0];
      }
    } catch (e) {
      console.warn('Error getting editors from monaco:', e);
    }
  }

  return null;
};

// Execute a Monaco editor command
export const executeMonacoCommand = (command: string): boolean => {
  const editor = getMonacoEditor();
  if (!editor) {
    console.warn('No editor found for command:', command);
    return false;
  }

  try {
    // Method 1: Using trigger
    if (typeof editor.trigger === 'function') {
      editor.trigger('keyboard', command, null);
      return true;
    }

    // Method 2: Using _commandService (internal)
    if (editor._commandService && typeof editor._commandService.executeCommand === 'function') {
      editor._commandService.executeCommand(command);
      return true;
    }

    // Method 3: Using the global monaco command service
    if ((window as any).monaco && (window as any).monaco.editor) {
      try {
        const commands = (window as any).monaco.editor._commandService;
        if (commands && typeof commands.executeCommand === 'function') {
          commands.executeCommand(command);
          return true;
        }
      } catch (e) {
        // Ignore
      }
    }

    console.warn('Could not execute command:', command);
    return false;
  } catch (e) {
    console.warn(`Failed to execute command ${command}:`, e);
    return false;
  }
};

// Update editor options
export const updateEditorOption = (option: string, value: any): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.updateOptions === 'function') {
    try {
      editor.updateOptions({ [option]: value });
      return true;
    } catch (e) {
      console.warn(`Failed to update option ${option}:`, e);
      return false;
    }
  }
  return false;
};

// Get editor option
export const getEditorOption = (option: string): any => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.getOption === 'function') {
    try {
      return editor.getOption(option);
    } catch (e) {
      return null;
    }
  }
  return null;
};

// Select all text in editor
export const selectAllInEditor = (): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.setSelection === 'function') {
    try {
      const model = editor.getModel();
      if (model) {
        const lineCount = model.getLineCount();
        const lastLineLength = model.getLineMaxColumn(lineCount);
        editor.setSelection({
          startLineNumber: 1,
          startColumn: 1,
          endLineNumber: lineCount,
          endColumn: lastLineLength,
        });
        editor.focus();
        return true;
      }
    } catch (e) {
      console.warn('Failed to select all:', e);
    }
  }
  return false;
};

// Go to line in editor
export const goToLineInEditor = (line: number): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.setPosition === 'function') {
    try {
      const model = editor.getModel();
      if (model) {
        const lineCount = model.getLineCount();
        if (line <= lineCount) {
          editor.setPosition({ lineNumber: line, column: 1 });
          editor.revealLine(line, 1);
          editor.focus();
          return true;
        }
      }
    } catch (e) {
      console.warn('Failed to go to line:', e);
    }
  }
  return false;
};
