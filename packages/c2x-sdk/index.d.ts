export interface Disposable {
  dispose(): void;
}

export interface C2XTextDocument {
  uri: string;
  fileName: string;
  languageId: string;
  version: number;
  lineCount: number;
  text: string;
  position: { lineNumber: number; column: number } | null;
  selection: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  } | null;
}

export interface C2XDiagnostic {
  message: string;
  severity?: 'error' | 'warning' | 'info' | 'hint';
  startLineNumber: number;
  startColumn: number;
  endLineNumber?: number;
  endColumn?: number;
  code?: string | number;
}

export interface C2XApi {
  readonly apiVersion: '1.0.0';
  readonly commands: {
    registerCommand(id: string, handler: () => void | Promise<void>): Promise<Disposable>;
  };
  readonly window: {
    showInformationMessage(message: string): Promise<true>;
    showWarningMessage(message: string): Promise<true>;
    showErrorMessage(message: string): Promise<true>;
  };
  readonly workspace: {
    getRoot(): Promise<string | null>;
    readFile(relativePath: string): Promise<string>;
    writeFile(relativePath: string, content: string): Promise<true>;
    listFiles(relativePath?: string): Promise<Array<{ path: string; type: 'file' | 'directory' | 'other' }>>;
  };
  readonly editor: {
    getActiveTextDocument(): Promise<C2XTextDocument>;
    insertText(text: string): Promise<boolean>;
    setSelection(range: Pick<C2XDiagnostic, 'startLineNumber' | 'startColumn' | 'endLineNumber' | 'endColumn'>): Promise<true>;
    revealLine(lineNumber: number): Promise<true>;
  };
  readonly languages: {
    registerLanguageConfiguration(languageId: string, configuration: {
      brackets?: Array<[string, string]>;
      comments?: { lineComment?: string; blockComment?: [string, string] };
      autoClosingPairs?: Array<{ open: string; close: string; notIn?: string[] }>;
      surroundingPairs?: Array<{ open: string; close: string }>;
    }): Promise<Disposable>;
  };
  readonly diagnostics: {
    publish(uri: string, diagnostics: C2XDiagnostic[]): Promise<true>;
  };
  readonly terminal: {
    create(options?: { cwd?: string; profile?: string; cols?: number; rows?: number }): Promise<{ terminalId: string; pid?: number; cwd?: string }>;
    write(terminalId: string, data: string): Promise<true>;
    dispose(terminalId: string): Promise<true>;
    onData(callback: (terminalId: string, data: string) => void | Promise<void>): Disposable;
  };
  readonly debug: {
    log(message: string): Promise<true>;
  };
  readonly git: {
    status(workspacePath?: string): Promise<unknown>;
    stage(files: string[]): Promise<unknown>;
    commit(message: string): Promise<unknown>;
  };
  readonly settings: {
    get<T extends string | number | boolean>(id: string): Promise<T>;
    set<T extends string | number | boolean>(id: string, value: T, scope?: 'user' | 'workspace'): Promise<true | T>;
  };
  readonly extensions: {
    list(): Promise<Array<{ id: string; name: string; version: string; enabled: boolean; status: string }>>;
    get(id: string): Promise<{
      id: string;
      name: string;
      version: string;
      enabled: boolean;
      status: string;
    } | null>;
    enable(id: string): Promise<unknown>;
    disable(id: string): Promise<unknown>;
  };
  readonly storage: {
    get<T = unknown>(key: string): Promise<T | undefined>;
    set(key: string, value: unknown): Promise<true>;
    delete(key: string): Promise<boolean>;
  };
  readonly events: {
    on(name: 'workspace.changed', callback: (event: { path: string | null }) => void | Promise<void>): Promise<Disposable>;
    on(name: 'editor.changed', callback: (event: {
      path: string | null;
      language: string | null;
      position: { lineNumber: number; column: number } | null;
    }) => void | Promise<void>): Promise<Disposable>;
    on(name: 'file.opened', callback: (event: { path: string; language: string | null }) => void | Promise<void>): Promise<Disposable>;
    on(name: 'view.opened', callback: (event: { viewId: string }) => void | Promise<void>): Promise<Disposable>;
  };
}

declare global {
  interface Window {
    readonly c2x: C2XApi;
  }
}

export {};
