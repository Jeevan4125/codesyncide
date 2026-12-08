export function getShortcutFocusContext(target: EventTarget | null, sidebarVisible: boolean) {
  const element = typeof Element !== "undefined" && target instanceof Element ? target : null;
  const editor = element?.closest(".monaco-editor");
  const searchFocus = Boolean(
    element?.closest(
      "[data-search-focus='true'], [data-search-input='true'], .search-view, .search-panel",
    ),
  );
  const debuggerFocus = Boolean(
    element?.closest(
      "[data-debugger-focus='true'], .debug-panel:focus-within, .debug-view:focus-within",
    ),
  );

  return {
    editorFocus: Boolean(editor),
    editorTextFocus: Boolean(editor),
    editorHasSelection: Boolean(editor?.querySelector(".selected-text")),
    editorHasMultipleSelections:
      (editor?.querySelectorAll(".selected-text").length ?? 0) > 1,
    editorHasNonEmptySelection: Boolean(editor?.querySelector(".selected-text")),
    editorReadonly: Boolean(element?.closest("[aria-readonly='true']")),
    editorHover: Boolean(element?.closest(".monaco-hover")),
    accessibleViewIsShown: false,
    cursorBeforeGhostText: false,
    inInlineEditsPreviewEditor: Boolean(element?.closest("[data-inline-edits-preview='true']")),
    inlineEditIsVisible: false,
    inlineSuggestionVisible: false,
    tabShouldAcceptInlineEdit: false,
    textInputFocus: Boolean(
      element?.closest("input, textarea, select, [contenteditable='true'], [role='textbox']"),
    ),
    terminalFocus: Boolean(element?.closest(".xterm, [data-terminal-focus='true']")),
    explorerFocus: Boolean(element?.closest("[data-explorer-focus='true'], .file-explorer")),
    sidebarVisible,
    searchFocus,
    debuggerFocus,
    scmFocus: Boolean(element?.closest("[data-scm-focus='true'], .source-control-panel")),
    outputFocus: Boolean(element?.closest("[data-output-focus='true'], .output-panel")),
    extensionEditorFocus: Boolean(element?.closest("[data-extension-editor-focus='true']")),
    isInDiffEditor: Boolean(element?.closest(".monaco-diff-editor")),
    accessibilityModeEnabled: false,
    browserHasUrl: Boolean(element?.closest("[data-browser-has-url='true']")),
    browserCanGoBack: Boolean(element?.closest("[data-browser-can-go-back='true']")),
    browserElementSelectionActive: false,
    chatIsEnabled: Boolean(element?.closest("[data-ai-chat='true']")),
    activeEditor:
      typeof document === "undefined" ? "" : document.body.dataset.activeEditor ?? "",
  };
}

export function matchesShortcutContext(
  when: string | undefined,
  target: EventTarget | null,
  sidebarVisible = false,
): boolean {
  if (!when) return true;
  const context = getShortcutFocusContext(target, sidebarVisible);
  const evaluateAtom = (rawAtom: string): boolean => {
    const atom = rawAtom.trim().replace(/^\((.*)\)$/, "$1").trim();
    if (!atom) return false;
    if (atom.startsWith("!")) {
      const key = atom.slice(1).trim();
      return key in context ? !evaluateAtom(key) : false;
    }

    const comparison = atom.match(/^(\w+)\s*(===|==|!==|!=)\s*['"]?([^'"]*)['"]?$/);
    if (comparison) {
      const [, key, operator, value] = comparison;
      if (!(key in context)) return false;
      const matches = String(context[key as keyof typeof context]) === value;
      return operator === "==" || operator === "===" ? matches : !matches;
    }

    return atom in context ? Boolean(context[atom as keyof typeof context]) : false;
  };

  return when.split(/\s*\|\|\s*/).some((alternative) =>
    alternative.split(/\s*&&\s*/).every(evaluateAtom),
  );
}

export function areShortcutContextsCompatible(
  first?: string,
  second?: string,
): boolean {
  if (!first || !second) return true;

  const toBranches = (expression: string) =>
    expression.split(/\s*\|\|\s*/).map((branch) =>
      branch.split(/\s*&&\s*/).map((clause) => clause.trim().replace(/^\((.*)\)$/, "$1")),
    );

  const hasContradiction = (clauses: string[]) => {
    const positive = new Set<string>();
    const negative = new Set<string>();
    const values = new Map<string, string>();

    for (const clause of clauses) {
      if (clause.startsWith("!")) {
        const key = clause.slice(1).trim();
        if (positive.has(key)) return true;
        negative.add(key);
        continue;
      }

      const equality = clause.match(/^(\w+)\s*={2,3}\s*['"]?([^'"]*)['"]?$/);
      if (equality) {
        const [, key, value] = equality;
        const previousValue = values.get(key);
        if (previousValue !== undefined && previousValue !== value) return true;
        values.set(key, value);
        continue;
      }

      if (negative.has(clause)) return true;
      positive.add(clause);
    }

    return false;
  };

  return toBranches(first).some((left) =>
    toBranches(second).some((right) => !hasContradiction([...left, ...right])),
  );
}
