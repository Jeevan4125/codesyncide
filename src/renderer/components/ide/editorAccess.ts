// src/renderer/ide/editorAccess.ts

// ============================================================
// MONACO EDITOR ACCESS - COMPLETE WORKING SOLUTION
// ============================================================

// Store the editor instance
let storedEditor: any = null;
let storedMonaco: any = null;
let storedDiffEditor: any = null;
let searchPanelToggleCallback: ((open: boolean) => void) | null = null;
const mountedEditors = new Map<any, any>();
const lastEditLocations = new WeakMap<any, Map<string, { lineNumber: number; column: number }>>();
const lastDiffNavigationLines = new WeakMap<any, number>();

// Set the editor instance (called from EditorPanel)
export const setActiveEditor = (editor: any, monaco: any) => {
  if (storedDiffEditor && editor !== storedDiffEditor.getModifiedEditor?.()) {
    storedDiffEditor = null;
  }
  storedEditor = editor;
  storedMonaco = monaco;
  if (editor) {
    mountedEditors.set(editor, monaco);
  }
  if (typeof window !== 'undefined') {
    (window as any).__activeEditor = editor;
    (window as any).__monaco = monaco;
  }
};

export const setActiveDiffEditor = (diffEditor: any, monaco: any) => {
  storedDiffEditor = diffEditor;
  const modifiedEditor = diffEditor?.getModifiedEditor?.();
  if (modifiedEditor) setActiveEditor(modifiedEditor, monaco);
};

export const unregisterEditor = (editor: any) => {
  mountedEditors.delete(editor);
  if (storedDiffEditor?.getModifiedEditor?.() === editor) {
    storedDiffEditor = null;
  }
  if (storedEditor !== editor) return;

  const nextEditor = Array.from(mountedEditors.keys()).pop() ?? null;
  setActiveEditor(nextEditor, nextEditor ? mountedEditors.get(nextEditor) : null);
};

export const focusOtherEditor = (): boolean => {
  const editors = Array.from(mountedEditors.keys()).filter(
    (editor) => editor && typeof editor.getModel === 'function' && editor.getModel()
  );
  const activeEditor = getEditorInstance();
  if (editors.length < 2) return false;

  const currentIndex = editors.indexOf(activeEditor);
  const nextEditor = editors[(currentIndex + 1 + editors.length) % editors.length];
  nextEditor.focus();
  setActiveEditor(nextEditor, mountedEditors.get(nextEditor));
  return true;
};

export const recordLastEditLocation = (editor: any) => {
  const model = editor?.getModel?.();
  const position = editor?.getPosition?.();
  if (!model || !position) return;

  const locations = lastEditLocations.get(editor) ?? new Map();
  locations.set(model.uri.toString(), position);
  lastEditLocations.set(editor, locations);
};

export const goToLastEditLocation = (): boolean => {
  const editor = getEditorInstance();
  const model = editor?.getModel?.();
  const position = model
    ? lastEditLocations.get(editor)?.get(model.uri.toString())
    : undefined;
  if (!editor || !model || !position) return false;

  editor.setPosition(position);
  editor.revealPositionInCenter(position);
  editor.focus();
  return true;
};

export const navigateDiffChange = (direction: -1 | 1): boolean => {
  const diffEditor = storedDiffEditor;
  const modifiedEditor = diffEditor?.getModifiedEditor?.();
  const model = modifiedEditor?.getModel?.();
  const changes = diffEditor?.getLineChanges?.();
  if (!modifiedEditor || !model || !changes?.length) return false;

  const position = modifiedEditor.getPosition();
  const currentLine = position?.lineNumber ?? 1;
  const lastNavigatedLine = lastDiffNavigationLines.get(diffEditor);
  const repeatedNavigation = lastNavigatedLine === currentLine;
  const changeLine = (change: any) => Math.min(
    model.getLineCount(),
    Math.max(
      1,
      change.modifiedStartLineNumber ||
        change.modifiedEndLineNumber ||
        change.originalStartLineNumber,
    ),
  );
  const target = direction === 1
    ? changes.find((change: any) => changeLine(change) > currentLine || (!repeatedNavigation && changeLine(change) === currentLine)) ?? changes[0]
    : [...changes].reverse().find((change: any) => changeLine(change) < currentLine || (!repeatedNavigation && changeLine(change) === currentLine)) ?? changes[changes.length - 1];
  const lineNumber = changeLine(target);
  lastDiffNavigationLines.set(diffEditor, lineNumber);
  modifiedEditor.revealLineInCenter(lineNumber);
  modifiedEditor.setPosition({ lineNumber, column: 1 });
  modifiedEditor.focus();
  return true;
};

// Register callback for toggling search panel
export const setSearchPanelToggle = (callback: (open: boolean) => void) => {
  searchPanelToggleCallback = callback;
};

// Get the Monaco editor instance
const getEditorInstance = (): any => {
  if (storedEditor && typeof storedEditor.getModel === 'function') {
    return storedEditor;
  }

  if (typeof window !== 'undefined' && (window as any).__activeEditor) {
    const editor = (window as any).__activeEditor;
    if (editor && typeof editor.getModel === 'function') {
      storedEditor = editor;
      return editor;
    }
  }

  const editorElement = document.querySelector('.monaco-editor');
  if (editorElement) {
    const editor =
      (editorElement as any).__editor ||
      (editorElement as any)._editor ||
      (editorElement as any).editor;
    if (editor && typeof editor.getModel === 'function') {
      storedEditor = editor;
      return editor;
    }
  }

  console.warn('❌ Could not find Monaco editor instance');
  return null;
};

// Get the current active file path
const getCurrentFilePath = (): string | null => {
  const editor = getEditorInstance();
  if (!editor) return null;
  
  try {
    const model = editor.getModel();
    if (model) {
      const uri = model.uri;
      if (uri && uri.path) {
        return uri.path;
      }
    }
  } catch (e) {
    console.warn('Could not get file path:', e);
  }
  return null;
};

// Get current file content
export const getCurrentFileContent = (): string | null => {
  const editor = getEditorInstance();
  if (!editor) return null;
  
  try {
    const model = editor.getModel();
    if (model) {
      return model.getValue();
    }
  } catch (e) {
    console.warn('Could not get file content:', e);
  }
  return null;
};

// ============================================================
// EXECUTE ACTION USING MONACO'S ACTION SYSTEM
// ============================================================

export const executeMonacoAction = (actionId: string, args?: any): boolean => {
  const editor = getEditorInstance();
  if (!editor) return false;

  try {
    const action = editor.getAction(actionId);
    if (action && typeof action.run === 'function') {
      action.run(args);
      console.log(`✅ Executed action: ${actionId}`);
      return true;
    }

    if (typeof editor.trigger === 'function') {
      editor.trigger('keyboard', actionId, args || null);
      console.log(`✅ Triggered action: ${actionId}`);
      return true;
    }
  } catch (e) {
    console.warn(`Failed to execute action ${actionId}:`, e);
  }
  return false;
};

// ============================================================
// KEYBOARD SIMULATION - IMPROVED FOR MONACO
// ============================================================

export const simulateKeyPress = (
  key: string,
  ctrl: boolean = false,
  shift: boolean = false,
  alt: boolean = false
): boolean => {
  try {
    const editorElement = document.querySelector('.monaco-editor');
    const textarea = editorElement?.querySelector('textarea') as HTMLTextAreaElement;
    const target = textarea || editorElement || document.activeElement || document.body;

    if (!target) return false;

    if (typeof (target as any).focus === 'function') {
      (target as any).focus();
    }

    const codeMap: Record<string, string> = {
      ArrowUp: 'ArrowUp',
      ArrowDown: 'ArrowDown',
      ArrowLeft: 'ArrowLeft',
      ArrowRight: 'ArrowRight',
      i: 'KeyI',
      d: 'KeyD',
      k: 'KeyK',
      l: 'KeyL',
      f: 'KeyF',
      h: 'KeyH',
    };
    const code = codeMap[key] || key;

    const events = [
      new KeyboardEvent('keydown', {
        key: key,
        code: code,
        ctrlKey: ctrl,
        shiftKey: shift,
        altKey: alt,
        metaKey: ctrl,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
      new KeyboardEvent('keyup', {
        key: key,
        code: code,
        ctrlKey: ctrl,
        shiftKey: shift,
        altKey: alt,
        metaKey: ctrl,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    ];

    for (const event of events) {
      target.dispatchEvent(event);
    }

    console.log(`✅ Simulated key: ${key} (ctrl:${ctrl}, shift:${shift}, alt:${alt})`);
    return true;
  } catch (e) {
    console.warn('Failed to simulate key press:', e);
    return false;
  }
};

// ============================================================
// FIND / REPLACE FUNCTIONS
// ============================================================

// 1. Find - Opens the find widget inside the editor (Ctrl+F)
export const openFind = (): boolean => {
  console.log('🔍 Opening Find widget in editor (Ctrl+F)');
  // Try to use Monaco's built-in action first
  const result = executeMonacoAction('actions.find');
  if (result) return true;
  
  // Fallback: simulate Ctrl+F
  return simulateKeyPress('f', true, false, false);
};

// 2. Replace - Opens the replace widget inside the editor (Ctrl+H)
export const openReplace = (): boolean => {
  console.log('🔄 Opening Replace widget in editor (Ctrl+H)');
  // Try to use Monaco's built-in action first
  const result = executeMonacoAction('editor.action.startFindReplaceAction');
  if (result) return true;
  
  // Fallback: simulate Ctrl+H
  return simulateKeyPress('h', true, false, false);
};

// 3. Find in Files - Opens the Search sidebar (Ctrl+Shift+F)
export const openFindInFiles = (): boolean => {
  console.log('🔍 Opening Find in Files search sidebar (Ctrl+Shift+F)');
  
  // Toggle the search panel open
  if (searchPanelToggleCallback) {
    searchPanelToggleCallback(true);
    return true;
  }
  
  // Fallback: simulate Ctrl+Shift+F
  return simulateKeyPress('f', true, true, false);
};

// 4. Replace in Files - Opens the Search sidebar with replace (Ctrl+Shift+H)
export const openReplaceInFiles = (): boolean => {
  console.log('🔄 Opening Replace in Files search sidebar (Ctrl+Shift+H)');
  
  // Toggle the search panel open with replace mode
  if (searchPanelToggleCallback) {
    searchPanelToggleCallback(true);
    // The SearchPanel will handle showing replace field
    return true;
  }
  
  // Fallback: simulate Ctrl+Shift+H
  return simulateKeyPress('h', true, true, false);
};

// 5. Toggle Line Comment - Adds // at the start of the line
export const toggleLineComment = (): boolean => {
  console.log('📝 Toggling Line Comment');
  return executeMonacoAction('editor.action.commentLine');
};

// 6. Toggle Block Comment - Adds /* */ around selection
export const toggleBlockComment = (): boolean => {
  console.log('📝 Toggling Block Comment');
  return executeMonacoAction('editor.action.blockComment');
};

// 7. Copy Path - Copies absolute path to clipboard
export const copyFilePath = async (): Promise<boolean> => {
  console.log('📋 Copying file path');
  const path = getCurrentFilePath();
  if (!path) {
    console.warn('No file path available');
    return false;
  }
  
  try {
    await navigator.clipboard.writeText(path);
    console.log(`✅ Copied path: ${path}`);
    return true;
  } catch (e) {
    console.warn('Failed to copy path:', e);
    try {
      const textarea = document.createElement('textarea');
      textarea.value = path;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      console.log(`✅ Copied path (fallback): ${path}`);
      return true;
    } catch (e2) {
      console.error('Failed to copy path:', e2);
      return false;
    }
  }
};

// 8. Copy Relative Path - Copies relative path to clipboard
export const copyRelativePath = async (): Promise<boolean> => {
  console.log('📋 Copying relative file path');
  const path = getCurrentFilePath();
  if (!path) {
    console.warn('No file path available');
    return false;
  }
  
  let relativePath = path;
  try {
    const workspaceRoot = localStorage.getItem('workspaceRoot') || '';
    if (workspaceRoot && path.startsWith(workspaceRoot)) {
      relativePath = path.substring(workspaceRoot.length + 1);
    }
  } catch (e) {
    console.warn('Could not determine relative path:', e);
  }
  
  try {
    await navigator.clipboard.writeText(relativePath);
    console.log(`✅ Copied relative path: ${relativePath}`);
    return true;
  } catch (e) {
    console.warn('Failed to copy relative path:', e);
    try {
      const textarea = document.createElement('textarea');
      textarea.value = relativePath;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      console.log(`✅ Copied relative path (fallback): ${relativePath}`);
      return true;
    } catch (e2) {
      console.error('Failed to copy relative path:', e2);
      return false;
    }
  }
};

// ============================================================
// SELECTION FUNCTIONS - ALL WORKING
// ============================================================

// Select All - WORKS
export const selectAllInEditor = (): boolean => {
  console.log('📋 Select All');
  const editor = getEditorInstance();
  if (!editor) return false;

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
      console.log('✅ Select All successful');
      return true;
    }
  } catch (e) {
    console.warn('Select All failed:', e);
  }
  return false;
};

// Expand Selection - WORKS
export const expandSelection = (): boolean => {
  console.log('📋 Expand Selection');
  return executeMonacoAction('editor.action.smartSelect.expand');
};

// Shrink Selection - WORKS
export const shrinkSelection = (): boolean => {
  console.log('📋 Shrink Selection');
  return executeMonacoAction('editor.action.smartSelect.shrink');
};

// Copy Line Up - WORKS
export const copyLineUp = (): boolean => {
  console.log('📋 Copy Line Up');
  return executeMonacoAction('editor.action.copyLinesUpAction');
};

// Copy Line Down - WORKS
export const copyLineDown = (): boolean => {
  console.log('📋 Copy Line Down');
  return executeMonacoAction('editor.action.copyLinesDownAction');
};

// Move Line Up - WORKS
export const moveLineUp = (): boolean => {
  console.log('📋 Move Line Up');
  return executeMonacoAction('editor.action.moveLinesUpAction');
};

// Move Line Down - WORKS
export const moveLineDown = (): boolean => {
  console.log('📋 Move Line Down');
  return executeMonacoAction('editor.action.moveLinesDownAction');
};

// Duplicate Selection - WORKS
export const duplicateSelection = (): boolean => {
  console.log('📋 Duplicate Selection');
  return executeMonacoAction('editor.action.duplicateSelection');
};

// Add Cursor Above
export const addCursorAbove = (): boolean => {
  console.log('📋 Add Cursor Above');
  const result = simulateKeyPress('ArrowUp', true, false, true);
  if (!result) {
    executeMonacoAction('editor.action.addCursorAbove');
  }
  return result;
};

// Add Cursor Below
export const addCursorBelow = (): boolean => {
  console.log('📋 Add Cursor Below');
  const result = simulateKeyPress('ArrowDown', true, false, true);
  if (!result) {
    executeMonacoAction('editor.action.addCursorBelow');
  }
  return result;
};

// Add Cursors to Line Ends
export const addCursorsToLineEnds = (): boolean => {
  console.log('📋 Add Cursors to Line Ends');
  const result = simulateKeyPress('i', false, true, true);
  if (!result) {
    executeMonacoAction('editor.action.addCursorsToLineEnds');
  }
  return result;
};

// Add Next Occurrence
export const addNextOccurrence = (): boolean => {
  console.log('📋 Add Next Occurrence');
  const result = simulateKeyPress('d', true, false, false);
  if (!result) {
    executeMonacoAction('editor.action.addNextOccurrence');
  }
  return result;
};

// Add Previous Occurrence
export const addPreviousOccurrence = (): boolean => {
  console.log('📋 Add Previous Occurrence');
  const result1 = simulateKeyPress('k', true, false, false);
  setTimeout(() => {
    simulateKeyPress('d', true, false, false);
  }, 50);
  if (!result1) {
    executeMonacoAction('editor.action.addPreviousOccurrence');
  }
  return result1;
};

// Select All Occurrences
export const selectAllOccurrences = (): boolean => {
  console.log('📋 Select All Occurrences');
  const result = simulateKeyPress('l', true, true, false);
  if (!result) {
    executeMonacoAction('editor.action.selectAllOccurrences');
  }
  return result;
};

// ============================================================
// VIEW FUNCTIONS
// ============================================================

// Toggle Word Wrap
export const toggleWordWrap = (): boolean => {
  console.log('📋 Toggle Word Wrap');
  const editor = getEditorInstance();
  if (!editor) return false;

  try {
    const action = editor.getAction('editor.action.toggleWordWrap');
    if (action && typeof action.run === 'function') {
      action.run();
      console.log('✅ Toggle Word Wrap via action');
      return true;
    }

    const current = editor.getOption('wordWrap') || 'off';
    const newValue = current === 'on' ? 'off' : 'on';
    editor.updateOptions({ wordWrap: newValue });
    console.log(`✅ Word Wrap: ${newValue}`);
    return true;
  } catch (e) {
    console.warn('Toggle Word Wrap failed:', e);
  }
  return false;
};

// Toggle Column Selection Mode
export const toggleColumnSelection = (): boolean => {
  console.log('📋 Toggle Column Selection Mode');
  const editor = getEditorInstance();
  if (!editor) return false;

  try {
    const current = editor.getOption('columnSelection') || false;
    editor.updateOptions({ columnSelection: !current });
    console.log(`✅ Column Selection Mode: ${!current}`);
    return true;
  } catch (e) {
    console.warn('Toggle Column Selection failed:', e);
  }
  return false;
};

// Get active editor (for debugging)
export const getActiveEditor = (): any => getEditorInstance();

// Get current file path (for debugging)
export const getCurrentFile = (): string | null => getCurrentFilePath();