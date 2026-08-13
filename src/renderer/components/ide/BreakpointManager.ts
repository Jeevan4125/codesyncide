// src/renderer/components/ide/BreakpointManager.ts

import type * as monacoEditor from 'monaco-editor';

export interface Breakpoint {
  id: string;
  filePath: string;
  line: number;
  enabled: boolean;
  condition?: string;
  hitCount?: number;
  logMessage?: string;
}

export interface BreakpointChangeEvent {
  type: 'added' | 'removed' | 'updated' | 'cleared' | 'enabled' | 'disabled';
  breakpoint?: Breakpoint;
  filePath?: string;
  breakpoints?: Breakpoint[];
}

type BreakpointListener = (event: BreakpointChangeEvent) => void;

class BreakpointManager {
  private static instance: BreakpointManager;
  private breakpoints: Map<string, Breakpoint[]> = new Map(); // filePath -> Breakpoint[]
  private listeners: Set<BreakpointListener> = new Set();
  private editorRef: monacoEditor.editor.IStandaloneCodeEditor | null = null;
  private monacoRef: typeof monacoEditor | null = null;
  private decorationIds: Map<string, string[]> = new Map(); // filePath -> decoration ids
  private hoverDecorationIds: Map<string, string[]> = new Map(); // filePath -> hover decoration ids
  private breakpointIdCounter = 0;
  private disposables: monacoEditor.IDisposable[] = [];

  private constructor() {}

  static getInstance(): BreakpointManager {
    if (!BreakpointManager.instance) {
      BreakpointManager.instance = new BreakpointManager();
    }
    return BreakpointManager.instance;
  }

  // ===== INITIALIZATION =====
  // ===== INITIALIZATION =====
  initialize(editor: monacoEditor.editor.IStandaloneCodeEditor, monaco: typeof monacoEditor) {
    // Dispose any listeners attached to a previous editor instance first —
    // otherwise every tab switch stacks another set of handlers on top.
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];

    this.editorRef = editor;
    this.monacoRef = monaco;
    this.setupGutterListeners(editor, monaco);
  }

  // ===== SETUP GUTTER LISTENERS =====
 private setupGutterListeners(
    editor: monacoEditor.editor.IStandaloneCodeEditor,
    monaco: typeof monacoEditor
  ) {
    // Click to toggle breakpoint
    this.disposables.push(
      editor.onMouseDown((e) => {
        const isGutterClick =
          e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
          e.target.type === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS;
        if (!isGutterClick) return;
        const line = e.target.position?.lineNumber;
        if (line == null) return;
        this.toggleBreakpoint(line);
      })
    );

    // Hover preview
    this.disposables.push(
      editor.onMouseMove((e) => {
        const isGutterHover =
          e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
          e.target.type === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS;

        const model = editor.getModel();
        if (!model) return;

        const filePath = model.uri.path;

        if (!isGutterHover || !e.target.position) {
          this.clearHoverDecoration(filePath);
          return;
        }

        const line = e.target.position.lineNumber;
        const hasBreakpoint = this.hasBreakpoint(filePath, line);

        if (!hasBreakpoint) {
          this.showHoverDecoration(filePath, line);
        } else {
          this.clearHoverDecoration(filePath);
        }
      })
    );

    this.disposables.push(
      editor.onMouseLeave(() => {
        const model = editor.getModel();
        if (model) {
          this.clearHoverDecoration(model.uri.path);
        }
      })
    );
  }

  // ===== BREAKPOINT CRUD OPERATIONS =====
  getBreakpoints(filePath?: string): Breakpoint[] {
    if (filePath) {
      return this.breakpoints.get(filePath) || [];
    }
    const all: Breakpoint[] = [];
    for (const [, bps] of this.breakpoints) {
      all.push(...bps);
    }
    return all;
  }

  getBreakpoint(filePath: string, line: number): Breakpoint | undefined {
    const bps = this.breakpoints.get(filePath);
    return bps?.find(bp => bp.line === line);
  }

  hasBreakpoint(filePath: string, line: number): boolean {
    const bps = this.breakpoints.get(filePath);
    return bps?.some(bp => bp.line === line) || false;
  }

  addBreakpoint(filePath: string, line: number, condition?: string, logMessage?: string): Breakpoint {
    // Remove existing breakpoint at this line first
    this.removeBreakpoint(filePath, line);

    const breakpoint: Breakpoint = {
      id: `bp-${++this.breakpointIdCounter}`,
      filePath,
      line,
      enabled: true,
      condition,
      hitCount: 0,
      logMessage,
    };

    const bps = this.breakpoints.get(filePath) || [];
    bps.push(breakpoint);
    this.breakpoints.set(filePath, bps);

    this.renderBreakpoints(filePath);
    this.notifyListeners({ type: 'added', breakpoint, filePath });
    this.notifyListeners({ type: 'updated', filePath, breakpoints: bps });

    return breakpoint;
  }

  removeBreakpoint(filePath: string, line: number): boolean {
    const bps = this.breakpoints.get(filePath);
    if (!bps) return false;

    const index = bps.findIndex(bp => bp.line === line);
    if (index === -1) return false;

    const [removed] = bps.splice(index, 1);
    if (bps.length === 0) {
      this.breakpoints.delete(filePath);
    }

    this.renderBreakpoints(filePath);
    this.notifyListeners({ type: 'removed', breakpoint: removed, filePath });
    
    const remaining = this.breakpoints.get(filePath) || [];
    this.notifyListeners({ type: 'updated', filePath, breakpoints: remaining });

    return true;
  }

  toggleBreakpoint(line: number): void {
    const editor = this.editorRef;
    const model = editor?.getModel();
    if (!editor || !model) return;

    const filePath = model.uri.path;
    if (this.hasBreakpoint(filePath, line)) {
      this.removeBreakpoint(filePath, line);
    } else {
      this.addBreakpoint(filePath, line);
    }
  }

  toggleBreakpointEnabled(filePath: string, line: number): boolean {
    const bp = this.getBreakpoint(filePath, line);
    if (!bp) return false;

    bp.enabled = !bp.enabled;
    this.renderBreakpoints(filePath);
    this.notifyListeners({ 
      type: bp.enabled ? 'enabled' : 'disabled', 
      breakpoint: bp, 
      filePath 
    });
    return bp.enabled;
  }

  updateBreakpointCondition(filePath: string, line: number, condition: string): boolean {
    const bp = this.getBreakpoint(filePath, line);
    if (!bp) return false;

    bp.condition = condition;
    this.notifyListeners({ type: 'updated', breakpoint: bp, filePath });
    return true;
  }

  updateBreakpointLogMessage(filePath: string, line: number, logMessage: string): boolean {
    const bp = this.getBreakpoint(filePath, line);
    if (!bp) return false;

    bp.logMessage = logMessage;
    this.notifyListeners({ type: 'updated', breakpoint: bp, filePath });
    return true;
  }

  clearBreakpoints(filePath?: string): void {
    if (filePath) {
      this.breakpoints.delete(filePath);
      this.clearDecorations(filePath);
      this.notifyListeners({ type: 'cleared', filePath });
    } else {
      for (const [path] of this.breakpoints) {
        this.clearDecorations(path);
      }
      this.breakpoints.clear();
      this.notifyListeners({ type: 'cleared' });
    }
  }

  incrementHitCount(filePath: string, line: number): void {
    const bp = this.getBreakpoint(filePath, line);
    if (bp) {
      bp.hitCount = (bp.hitCount || 0) + 1;
      this.notifyListeners({ type: 'updated', breakpoint: bp, filePath });
    }
  }

  // ===== DECORATION RENDERING =====
  private renderBreakpoints(filePath: string): void {
    const editor = this.editorRef;
    const monaco = this.monacoRef;
    if (!editor || !monaco) return;

    const model = editor.getModel();
    if (!model || model.uri.path !== filePath) return;

    const bps = this.breakpoints.get(filePath) || [];
    const lines = bps.filter(bp => bp.enabled).map(bp => bp.line);

    const decorations: monacoEditor.editor.IModelDeltaDecoration[] = lines.map((line) => ({
      range: new monaco.Range(line, 1, line, 1),
      options: {
        isWholeLine: true,
        glyphMarginClassName: 'breakpoint-glyph',
        glyphMarginHoverMessage: { value: this.getBreakpointHoverMessage(filePath, line) },
        className: 'breakpoint-line-decoration',
        stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
      },
    }));

    const existingIds = this.decorationIds.get(filePath) || [];
    const newIds = editor.deltaDecorations(existingIds, decorations);
    this.decorationIds.set(filePath, newIds);
  }

  private getBreakpointHoverMessage(filePath: string, line: number): string {
    const bp = this.getBreakpoint(filePath, line);
    if (!bp) return 'Breakpoint';
    
    let message = `Breakpoint at line ${line}`;
    if (bp.condition) {
      message += `\nCondition: ${bp.condition}`;
    }
    if (bp.logMessage) {
      message += `\nLog: ${bp.logMessage}`;
    }
    if (bp.hitCount && bp.hitCount > 0) {
      message += `\nHit ${bp.hitCount} times`;
    }
    return message;
  }

  private showHoverDecoration(filePath: string, line: number): void {
    const editor = this.editorRef;
    const monaco = this.monacoRef;
    if (!editor || !monaco) return;

    const decorations: monacoEditor.editor.IModelDeltaDecoration[] = [
      {
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          glyphMarginClassName: 'breakpoint-glyph-hover',
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      },
    ];

    const existingIds = this.hoverDecorationIds.get(filePath) || [];
    const newIds = editor.deltaDecorations(existingIds, decorations);
    this.hoverDecorationIds.set(filePath, newIds);
  }

  private clearHoverDecoration(filePath: string): void {
    const editor = this.editorRef;
    if (!editor) return;

    const existingIds = this.hoverDecorationIds.get(filePath) || [];
    if (existingIds.length > 0) {
      const newIds = editor.deltaDecorations(existingIds, []);
      this.hoverDecorationIds.set(filePath, newIds);
    }
  }

  private clearDecorations(filePath: string): void {
    const editor = this.editorRef;
    if (!editor) return;

    const ids = this.decorationIds.get(filePath) || [];
    if (ids.length > 0) {
      const newIds = editor.deltaDecorations(ids, []);
      this.decorationIds.set(filePath, newIds);
    }

    this.clearHoverDecoration(filePath);
  }

  // ===== LISTENER MANAGEMENT =====
  addListener(listener: BreakpointListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(event: BreakpointChangeEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('Error in breakpoint listener:', error);
      }
    }
  }

  // ===== UTILITY =====
  getTotalBreakpointCount(): number {
    let count = 0;
    for (const [, bps] of this.breakpoints) {
      count += bps.filter(bp => bp.enabled).length;
    }
    return count;
  }

  getBreakpointSummary(): { filePath: string; count: number; lines: number[] }[] {
    const summary: { filePath: string; count: number; lines: number[] }[] = [];
    for (const [filePath, bps] of this.breakpoints) {
      const enabled = bps.filter(bp => bp.enabled);
      if (enabled.length > 0) {
        summary.push({
          filePath,
          count: enabled.length,
          lines: enabled.map(bp => bp.line).sort((a, b) => a - b),
        });
      }
    }
    return summary;
  }

  // ===== SERIALIZATION =====
  serialize(): string {
    const data: Record<string, Breakpoint[]> = {};
    for (const [filePath, bps] of this.breakpoints) {
      data[filePath] = bps;
    }
    return JSON.stringify(data);
  }

  deserialize(json: string): void {
    try {
      const data = JSON.parse(json);
      this.breakpoints.clear();
      for (const [filePath, bps] of Object.entries(data)) {
        this.breakpoints.set(filePath, bps as Breakpoint[]);
      }
      // Re-render all breakpoints
      for (const [filePath] of this.breakpoints) {
        this.renderBreakpoints(filePath);
      }
      this.notifyListeners({ type: 'cleared' });
    } catch (error) {
      console.error('Failed to deserialize breakpoints:', error);
    }
  }

  // ===== CLEANUP =====
  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.breakpoints.clear();
    this.decorationIds.clear();
    this.hoverDecorationIds.clear();
    this.listeners.clear();
    this.editorRef = null;
    this.monacoRef = null;
  }
}

// ===== CSS STYLES FOR BREAKPOINTS =====
export const BREAKPOINT_STYLES = `
  .breakpoint-glyph {
    cursor: pointer;
  }
  .breakpoint-glyph::before {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e51400;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
    transition: all 0.15s ease;
  }
  .breakpoint-glyph:hover::before {
    transform: translate(-50%, -50%) scale(1.15);
    box-shadow: 0 0 0 2px rgba(229, 20, 0, 0.3);
  }
  .breakpoint-glyph-disabled::before {
    background: #6b6b6b;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  }
  .breakpoint-glyph-hover::before {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: rgba(229, 20, 0, 0.35);
    transition: all 0.15s ease;
  }
  .breakpoint-line-decoration {
    background: rgba(229, 20, 0, 0.08);
  }
  .breakpoint-line-decoration-disabled {
    background: rgba(100, 100, 100, 0.08);
  }
`;

export default BreakpointManager;