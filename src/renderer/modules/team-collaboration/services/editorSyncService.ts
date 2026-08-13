import * as monaco from "monaco-editor";
import { EditorSyncData, CursorData } from "../types";

export class EditorSyncService {
  private editor: monaco.editor.IStandaloneCodeEditor | null = null;
  private roomId: string | null = null;
  private userId: string | null = null;
  private remoteDecorations: Record<string, string[]> = {};
  private onEditorUpdate: ((data: EditorSyncData) => void) | null = null;
  private onCursorMove: ((data: CursorData) => void) | null = null;

  initialize(
    editor: monaco.editor.IStandaloneCodeEditor,
    roomId: string,
    userId: string,
  ) {
    this.editor = editor;
    this.roomId = roomId;
    this.userId = userId;

    // Listen to editor changes
    this.editor.onDidChangeModelContent(() => {
      if (this.onEditorUpdate) {
        const model = this.editor!.getModel();
        if (model) {
          this.onEditorUpdate({
            filePath: model.uri.path,
            content: model.getValue(),
            version: model.getVersionId(),
          });
        }
      }
    });

    // Listen to cursor changes
    this.editor.onDidChangeCursorPosition((e) => {
      if (this.onCursorMove) {
        const position = e.position;
        this.onCursorMove({
          filePath: this.editor!.getModel()?.uri.path || "",
          position: { line: position.lineNumber, column: position.column },
        });
      }
    });
  }

  setCallbacks(
    onEditorUpdate: (data: EditorSyncData) => void,
    onCursorMove: (data: CursorData) => void,
  ) {
    this.onEditorUpdate = onEditorUpdate;
    this.onCursorMove = onCursorMove;
  }

  applyRemoteUpdate(
    data: EditorSyncData & { userId: string; username: string },
  ) {
    if (!this.editor) return;

    const model = this.editor.getModel();
    if (!model) return;

    // Check if this is from the current user
    if (data.userId === this.userId) return;

    // Apply content change if provided
    if (data.content !== undefined && model.getValue() !== data.content) {
      model.setValue(data.content);
    }

    // Apply delta if provided
    if (data.delta) {
      // Apply delta operations
      // This would require more sophisticated delta handling
    }
  }

  applyRemoteCursor(
    data: CursorData & { userId: string; username: string; guestId?: string },
  ) {
    if (!this.editor) return;

    const model = this.editor.getModel();
    if (!model) return;

    // Skip if from current user
    if (data.userId === this.userId) return;

    const userId = data.userId || data.guestId || "unknown";
    const color = this.getUserColor(userId);

    // Add cursor decoration
    const decorations = this.editor.deltaDecorations(
      this.remoteDecorations[userId] || [],
      [
        {
          range: new monaco.Range(
            data.position.line,
            data.position.column,
            data.position.line,
            data.position.column,
          ),
          options: {
            className: `remote-cursor-${userId}`,
            hoverMessage: { value: `${data.username} is here` },
            // Add cursor style
            before: {
              content: `▎`,
              inlineClassName: `remote-cursor-before-${userId}`,
            },
          },
        },
      ],
    );

    this.remoteDecorations[userId] = decorations;

    // Add selection if provided
    if (data.selection) {
      const selectionDecorations = this.editor.deltaDecorations(
        this.remoteDecorations[`selection-${userId}`] || [],
        [
          {
            range: new monaco.Range(
              data.selection.startLine,
              data.selection.startColumn,
              data.selection.endLine,
              data.selection.endColumn,
            ),
            options: {
              className: `remote-selection-${userId}`,
              inlineClassName: `remote-selection-inline-${userId}`,
            },
          },
        ],
      );

      this.remoteDecorations[`selection-${userId}`] = selectionDecorations;
    }

    // Inject CSS for the remote cursor colors
    this.injectCursorStyles(userId, color);
  }

  private injectedStyles: Set<string> = new Set();

  private injectCursorStyles(userId: string, color: string) {
    if (this.injectedStyles.has(userId)) return;

    const styleId = `remote-cursor-style-${userId}`;
    const styleElement = document.createElement("style");
    styleElement.id = styleId;
    styleElement.textContent = `
      .remote-cursor-${userId} {
        background-color: ${color};
        width: 2px !important;
        border-left: 2px solid ${color} !important;
      }
      .remote-cursor-before-${userId} {
        color: ${color};
        font-weight: bold;
      }
      .remote-selection-${userId} {
        background-color: ${color} !important;
        opacity: 0.3;
      }
      .remote-selection-inline-${userId} {
        background-color: ${color} !important;
        opacity: 0.3;
      }
    `;
    document.head.appendChild(styleElement);
    this.injectedStyles.add(userId);
  }

  removeRemoteCursor(userId: string) {
    if (!this.editor) return;

    const cursorId = `cursor-${userId}`;
    const selectionId = `selection-${userId}`;

    if (this.remoteDecorations[cursorId]) {
      this.editor.deltaDecorations(this.remoteDecorations[cursorId], []);
      delete this.remoteDecorations[cursorId];
    }

    if (this.remoteDecorations[selectionId]) {
      this.editor.deltaDecorations(this.remoteDecorations[selectionId], []);
      delete this.remoteDecorations[selectionId];
    }

    // Remove injected styles
    const styleId = `remote-cursor-style-${userId}`;
    const styleElement = document.getElementById(styleId);
    if (styleElement) {
      styleElement.remove();
      this.injectedStyles.delete(userId);
    }
  }

  clearAllRemoteCursors() {
    if (!this.editor) return;

    Object.keys(this.remoteDecorations).forEach((key) => {
      this.editor?.deltaDecorations(this.remoteDecorations[key], []);
    });
    this.remoteDecorations = {};

    // Remove all injected styles
    this.injectedStyles.forEach((userId) => {
      const styleId = `remote-cursor-style-${userId}`;
      const styleElement = document.getElementById(styleId);
      if (styleElement) {
        styleElement.remove();
      }
    });
    this.injectedStyles.clear();
  }

  private getUserColor(userId: string): string {
    // Generate consistent color based on userId
    const colors = [
      "#FF6B6B", // Red
      "#4ECDC4", // Teal
      "#45B7D1", // Blue
      "#96CEB4", // Green
      "#FFEAA7", // Yellow
      "#DDA0DD", // Plum
      "#FF9FF3", // Pink
      "#54A0FF", // Light Blue
      "#5F27CD", // Purple
      "#FF9F43", // Orange
    ];

    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }

  dispose() {
    this.clearAllRemoteCursors();
    this.editor = null;
    this.roomId = null;
    this.userId = null;
    this.onEditorUpdate = null;
    this.onCursorMove = null;
  }
}

export const editorSyncService = new EditorSyncService();
