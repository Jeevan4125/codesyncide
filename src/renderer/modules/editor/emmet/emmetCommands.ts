import {
  expandAbbreviation,
  extractAbbreviation,
  getExpandOptions,
  isAbbreviationValid,
} from "@vscode/emmet-helper";
import type { EmmetSyntax } from "./types";

import {
  getModelFilePath,
  isStylesheetSyntax,
  lspRangeToMonaco,
  modelToTextDocument,
  monacoPositionToLsp,
  resolveEmmetSyntax,
} from "./emmetUtils";
import type { MonacoEditorInstance, MonacoNamespace } from "./types";

const TAB_EXPANSION_WHEN_CLAUSE =
  "editorTextFocus && !editorTabMovesFocus && !suggestWidgetVisible && !editorReadonly";

// Comprehensive special abbreviations
const SPECIAL_ABBREVIATIONS: Record<string, string> = {
  '!': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document</title>
</head>
<body>
  $0
</body>
</html>`,
  
  'html:5': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document</title>
</head>
<body>
  $0
</body>
</html>`,
};

function tryExpandAbbreviationAtCursor(editor: MonacoEditorInstance, monacoNS: MonacoNamespace): boolean {
  const model = editor.getModel();
  if (!model) return false;

  const position = editor.getPosition();
  if (!position) return false;

  const filePath = getModelFilePath(model);
  const languageId = model.getLanguageId();
  const syntax = resolveEmmetSyntax(filePath, languageId);
  
  if (!syntax) return false;

  const currentLine = model.getLineContent(position.lineNumber);
  const fullLineText = currentLine.trim();
  
  // Check for special abbreviations like "!" or "html:5"
  const matchedSpecial = Object.keys(SPECIAL_ABBREVIATIONS).find(key => fullLineText === key);
  if (matchedSpecial) {
    const expandedText = SPECIAL_ABBREVIATIONS[matchedSpecial];
    const range = new monacoNS.Range(
      position.lineNumber,
      1,
      position.lineNumber,
      currentLine.length + 1
    );
    
    const cleanText = expandedText.replace('$0', '');
    editor.executeEdits("emmet.expandAbbreviation", [
      { range, text: cleanText, forceMoveMarkers: true }
    ]);
    
    // Set cursor at the body tag content
    const bodyIndex = cleanText.toLowerCase().indexOf('<body>');
    if (bodyIndex !== -1) {
      const bodyText = cleanText.substring(bodyIndex);
      const bodyLines = bodyText.split('\n');
      const cursorLine = position.lineNumber + bodyLines.length - 1;
      editor.setPosition(new monacoNS.Position(cursorLine, 3));
    }
    return true;
  }

  const document = modelToTextDocument(model, syntax);
  const lspPosition = monacoPositionToLsp(position);

  const extracted = extractAbbreviation(document, lspPosition, {
    lookAhead: !isStylesheetSyntax(syntax),
    type: isStylesheetSyntax(syntax) ? "stylesheet" : "markup",
  });
  
  if (!extracted) return false;

  const { abbreviation, abbreviationRange, filter } = extracted;
  if (!abbreviation || !isAbbreviationValid(syntax, abbreviation)) {
    // Try word-based extraction
    const word = model.getWordAtPosition(position);
    if (word && word.word) {
      const wordExtracted = extractAbbreviation(document, lspPosition, {
        lookAhead: false,
        type: isStylesheetSyntax(syntax) ? "stylesheet" : "markup",
      });
      if (wordExtracted && wordExtracted.abbreviation && 
          isAbbreviationValid(syntax, wordExtracted.abbreviation)) {
        // Use the word-based extraction
        const result = expandAbbreviationInternal(
          editor,
          monacoNS,
          syntax,
          wordExtracted,
          document,
          lspPosition
        );
        if (result) return true;
      }
    }
    return false;
  }

  return expandAbbreviationInternal(
    editor,
    monacoNS,
    syntax,
    extracted,
    document,
    lspPosition
  );
}

function expandAbbreviationInternal(
  editor: MonacoEditorInstance,
  monacoNS: MonacoNamespace,
  syntax: EmmetSyntax,
  extracted: any,
  document: any,
  lspPosition: any
): boolean {
  const { abbreviation, abbreviationRange, filter } = extracted;

  try {
    const expandOptions = getExpandOptions(syntax, undefined, filter);
    let expandedText = expandAbbreviation(abbreviation, expandOptions);
    
    if (!expandedText) {
      // Try alternative syntax
      const altSyntax = isStylesheetSyntax(syntax) ? "css" : "html";
      const altOptions = getExpandOptions(altSyntax, undefined, filter);
      expandedText = expandAbbreviation(abbreviation, altOptions);
    }
    
    if (!expandedText) return false;

    const range = lspRangeToMonaco(abbreviationRange);

    // Delete the abbreviation text
    editor.executeEdits("emmet.expandAbbreviation", [
      { range, text: "", forceMoveMarkers: true }
    ]);

    const currentPosition = editor.getPosition();
    if (!currentPosition) return false;

    // Insert expanded text
    try {
      editor.trigger("emmet", "editor.action.insertSnippet", {
        snippet: expandedText,
      });
    } catch {
      const insertRange = new monacoNS.Range(
        currentPosition.lineNumber,
        currentPosition.column,
        currentPosition.lineNumber,
        currentPosition.column
      );
      editor.executeEdits("emmet.expandAbbreviation", [
        { range: insertRange, text: expandedText, forceMoveMarkers: true }
      ]);
      
      // Move cursor to $0 position
      const cursorIndex = expandedText.indexOf('$0');
      if (cursorIndex !== -1) {
        const textBefore = expandedText.substring(0, cursorIndex);
        const lines = textBefore.split('\n');
        const cursorLine = currentPosition.lineNumber + lines.length - 1;
        const cursorColumn = lines[lines.length - 1].length + 1;
        editor.setPosition(new monacoNS.Position(cursorLine, cursorColumn));
      }
    }

    return true;
  } catch (error) {
    console.error("Failed to expand abbreviation:", error);
    return false;
  }
}

export function registerEmmetTabExpansion(editor: MonacoEditorInstance, monacoNS: MonacoNamespace): void {
  // Tab expansion
  editor.addCommand(
    monacoNS.KeyCode.Tab,
    () => {
      try {
        const expanded = tryExpandAbbreviationAtCursor(editor, monacoNS);
        if (!expanded) {
          editor.trigger("emmet", "tab", null);
        }
      } catch (error) {
        console.error("Emmet expansion error:", error);
        editor.trigger("emmet", "tab", null);
      }
    },
    TAB_EXPANSION_WHEN_CLAUSE
  );

  // Ctrl+E / Cmd+E - Expand Abbreviation
  editor.addAction({
    id: "emmet.expandAbbreviation",
    label: "Emmet: Expand Abbreviation",
    keybindings: [monacoNS.KeyMod.CtrlCmd | monacoNS.KeyCode.KeyE],
    contextMenuGroupId: "1_modification",
    contextMenuOrder: 1.5,
    run: (ed) => {
      tryExpandAbbreviationAtCursor(ed as MonacoEditorInstance, monacoNS);
    },
  });

  // Shift+Tab for expanding abbreviations (alternative)
  editor.addCommand(
    monacoNS.KeyMod.Shift | monacoNS.KeyCode.Tab,
    () => {
      try {
        tryExpandAbbreviationAtCursor(editor, monacoNS);
      } catch (error) {
        console.error("Emmet expansion error:", error);
      }
    },
    TAB_EXPANSION_WHEN_CLAUSE
  );

  // Ctrl+Shift+P - Show suggestions
  editor.addAction({
    id: "emmet.showSuggestions",
    label: "Emmet: Show Abbreviation Suggestions",
    keybindings: [monacoNS.KeyMod.CtrlCmd | monacoNS.KeyMod.Shift | monacoNS.KeyCode.KeyP],
    contextMenuGroupId: "1_modification",
    contextMenuOrder: 1.6,
    run: (ed) => {
      ed.trigger("emmet", "editor.action.triggerSuggest", null);
    },
  });
}