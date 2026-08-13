import type * as monacoEditor from "monaco-editor";
import {
  BreadcrumbItem,
  BreadcrumbSymbol,
  BreadcrumbState,
  SymbolClickHandler,
} from "./types";
import {
  parseDocumentSymbols,
  findSymbolAtPosition,
  buildBreadcrumbPath,
} from "./symbolParser";

export class BreadcrumbService {
  private editor: monacoEditor.editor.IStandaloneCodeEditor | null = null;
  private model: monacoEditor.editor.ITextModel | null = null;
  private symbols: BreadcrumbItem[] = [];
  private currentSymbol: BreadcrumbItem | null = null;
  private workspaceName: string = "";
  private filePath: string = "";
  private isDisposed: boolean = false;
  private onUpdateCallbacks: ((state: BreadcrumbState) => void)[] = [];
  private onFileNavigateCallbacks: ((path: string) => void)[] = [];
  private onSymbolNavigateCallbacks: ((symbol: BreadcrumbItem) => void)[] = [];
  private cursorChangeDisposable: monacoEditor.IDisposable | null = null;
  private modelChangeDisposable: monacoEditor.IDisposable | null = null;
  private contentChangeDisposable: monacoEditor.IDisposable | null = null;

  /**
   * Initialize the breadcrumb service with an editor instance
   */
  initialize(
    editor: monacoEditor.editor.IStandaloneCodeEditor,
    workspaceName: string = "Workspace"
  ): void {
    this.editor = editor;
    this.workspaceName = workspaceName;
    this.model = editor.getModel();

    if (this.model) {
      this.filePath = this.model.uri.path || this.model.uri.toString();
      this.updateSymbols();
    }

    // Listen for cursor position changes
    this.cursorChangeDisposable = this.editor.onDidChangeCursorPosition(() => {
      this.updateCurrentSymbol();
    });

    // Listen for model changes
    this.modelChangeDisposable = this.editor.onDidChangeModel(() => {
      this.model = this.editor?.getModel() || null;
      if (this.model) {
        this.filePath = this.model.uri.path || this.model.uri.toString();
        this.updateSymbols();
      }
    });

    // Listen for content changes
    if (this.model) {
      this.contentChangeDisposable = this.model.onDidChangeContent(() => {
        this.updateSymbols();
      });
    }

    this.updateCurrentSymbol();
  }

  /**
   * Update document symbols from the current model
   */
  async updateSymbols(): Promise<void> {
    if (!this.model || !this.editor) return;

    try {
      // Use Monaco's Document Symbol API
      const symbols = await this.getDocumentSymbols();
      this.symbols = parseDocumentSymbols(symbols, this.filePath);
      this.updateCurrentSymbol();
      this.notifyUpdate();
    } catch (error) {
      console.warn("Failed to get document symbols:", error);
      this.symbols = [];
      this.notifyUpdate();
    }
  }

  /**
   * Get document symbols from Monaco using the correct API
   */
  private async getDocumentSymbols(): Promise<monacoEditor.languages.DocumentSymbol[]> {
    if (!this.model) return [];

    try {
      // Get symbols from the model
      const symbols = this.getSymbolsFromModel(this.model);
      return symbols;
    } catch (error) {
      console.warn("Error getting symbols:", error);
      return [];
    }
  }

  /**
   * Get symbols from the model using regex-based detection
   */
  private getSymbolsFromModel(
    model: monacoEditor.editor.ITextModel
  ): monacoEditor.languages.DocumentSymbol[] {
    const symbols: monacoEditor.languages.DocumentSymbol[] = [];
    
    try {
      const languageId = model.getLanguageId();
      const text = model.getValue();
      const lines = text.split('\n');
      
      // Only process TypeScript/JavaScript files
      if (languageId === 'typescript' || languageId === 'javascript' || 
          languageId === 'typescriptreact' || languageId === 'javascriptreact') {
        
        // Regex patterns for different symbol types
        const classRegex = /^\s*(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/;
        const interfaceRegex = /^\s*(?:export\s+)?interface\s+(\w+)/;
        const enumRegex = /^\s*(?:export\s+)?enum\s+(\w+)/;
        const functionRegex = /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)/;
        const methodRegex = /^\s*(?:async\s+)?(\w+)\s*\([^)]*\)\s*[:{]/;
        const variableRegex = /^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)/;
        const typeRegex = /^\s*(?:export\s+)?type\s+(\w+)/;
        const namespaceRegex = /^\s*(?:export\s+)?namespace\s+(\w+)/;
        const moduleRegex = /^\s*(?:export\s+)?module\s+(\w+)/;
        const arrowFunctionRegex = /^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\(/;
        const componentRegex = /^\s*(?:export\s+)?(?:const|function)\s+(\w+)\s*[:=]\s*(?:React\.)?(?:FC|FunctionComponent)/;
        
        let currentClass: monacoEditor.languages.DocumentSymbol | null = null;
        let classStartLine = 0;
        let braceCount = 0;
        let inClass = false;
        
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const trimmed = line.trim();
          
          // Skip empty lines and comments
          if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
            continue;
          }
          
          // Check for class
          const classMatch = trimmed.match(classRegex);
          if (classMatch) {
            const symbol: monacoEditor.languages.DocumentSymbol = {
              name: classMatch[1],
              detail: 'class',
              kind: 4, // Class
              range: {
                startLineNumber: i + 1,
                startColumn: 1,
                endLineNumber: i + 1,
                endColumn: line.length + 1,
              },
              selectionRange: {
                startLineNumber: i + 1,
                startColumn: 1,
                endLineNumber: i + 1,
                endColumn: classMatch[1].length + 1,
              },
              children: [],
              tags: [],
            };
            symbols.push(symbol);
            currentClass = symbol;
            classStartLine = i + 1;
            inClass = true;
            braceCount = 0;
            continue;
          }
          
          // Track braces to find class end
          if (inClass && currentClass) {
            for (const char of line) {
              if (char === '{') braceCount++;
              if (char === '}') braceCount--;
            }
            
            // Check for interface
            const interfaceMatch = trimmed.match(interfaceRegex);
            if (interfaceMatch) {
              symbols.push({
                name: interfaceMatch[1],
                detail: 'interface',
                kind: 10, // Interface
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: interfaceMatch[1].length + 1,
                },
                children: [],
                tags: [],
              });
              continue;
            }
            
            // Check for enum
            const enumMatch = trimmed.match(enumRegex);
            if (enumMatch) {
              symbols.push({
                name: enumMatch[1],
                detail: 'enum',
                kind: 9, // Enum
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: enumMatch[1].length + 1,
                },
                children: [],
                tags: [],
              });
              continue;
            }
            
            // Check for function
            const functionMatch = trimmed.match(functionRegex);
            if (functionMatch) {
              const symbol: monacoEditor.languages.DocumentSymbol = {
                name: functionMatch[1],
                detail: 'function',
                kind: 11, // Function
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: functionMatch[1].length + 1,
                },
                children: [],
                tags: [],
              };
              
              // If inside a class, add as method
              if (currentClass && inClass && i > classStartLine && braceCount > 0) {
                if (!currentClass.children) currentClass.children = [];
                currentClass.children.push(symbol);
              } else {
                symbols.push(symbol);
              }
              continue;
            }
            
            // Check for method inside class
            if (currentClass && inClass && i > classStartLine && braceCount > 0) {
              const methodMatch = trimmed.match(methodRegex);
              if (methodMatch && !trimmed.includes('function') && !trimmed.includes('if') && !trimmed.includes('for')) {
                const symbol: monacoEditor.languages.DocumentSymbol = {
                  name: methodMatch[1],
                  detail: 'method',
                  kind: 5, // Method
                  range: {
                    startLineNumber: i + 1,
                    startColumn: 1,
                    endLineNumber: i + 1,
                    endColumn: line.length + 1,
                  },
                  selectionRange: {
                    startLineNumber: i + 1,
                    startColumn: 1,
                    endLineNumber: i + 1,
                    endColumn: methodMatch[1].length + 1,
                  },
                  children: [],
                  tags: [],
                };
                if (!currentClass.children) currentClass.children = [];
                currentClass.children.push(symbol);
                continue;
              }
              
              // Check for constructor
              const constructorMatch = trimmed.match(/^\s*constructor\s*\(/);
              if (constructorMatch) {
                const symbol: monacoEditor.languages.DocumentSymbol = {
                  name: 'constructor',
                  detail: 'constructor',
                  kind: 8, // Constructor
                  range: {
                    startLineNumber: i + 1,
                    startColumn: 1,
                    endLineNumber: i + 1,
                    endColumn: line.length + 1,
                  },
                  selectionRange: {
                    startLineNumber: i + 1,
                    startColumn: 1,
                    endLineNumber: i + 1,
                    endColumn: 11,
                  },
                  children: [],
                  tags: [],
                };
                if (!currentClass.children) currentClass.children = [];
                currentClass.children.push(symbol);
                continue;
              }
            }
            
            // Check for React component (function component)
            const componentMatch = trimmed.match(componentRegex);
            if (componentMatch) {
              const symbol: monacoEditor.languages.DocumentSymbol = {
                name: componentMatch[1],
                detail: 'component',
                kind: 11, // Function
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: componentMatch[1].length + 1,
                },
                children: [],
                tags: [],
              };
              symbols.push(symbol);
              continue;
            }
            
            // Check for arrow function variable
            const arrowMatch = trimmed.match(arrowFunctionRegex);
            if (arrowMatch) {
              const symbol: monacoEditor.languages.DocumentSymbol = {
                name: arrowMatch[1],
                detail: 'function',
                kind: 11, // Function
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: arrowMatch[1].length + 1,
                },
                children: [],
                tags: [],
              };
              symbols.push(symbol);
              continue;
            }
            
            // Check for variable
            const variableMatch = trimmed.match(variableRegex);
            if (variableMatch && !trimmed.includes('function') && !trimmed.includes('class') && !trimmed.includes('=>')) {
              symbols.push({
                name: variableMatch[1],
                detail: 'variable',
                kind: 12, // Variable
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: variableMatch[1].length + 1,
                },
                children: [],
                tags: [],
              });
              continue;
            }
            
            // Check for type alias
            const typeMatch = trimmed.match(typeRegex);
            if (typeMatch) {
              symbols.push({
                name: typeMatch[1],
                detail: 'type',
                kind: 25, // TypeParameter
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: typeMatch[1].length + 1,
                },
                children: [],
                tags: [],
              });
              continue;
            }
            
            // Check for namespace
            const namespaceMatch = trimmed.match(namespaceRegex);
            if (namespaceMatch) {
              symbols.push({
                name: namespaceMatch[1],
                detail: 'namespace',
                kind: 2, // Namespace
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: namespaceMatch[1].length + 1,
                },
                children: [],
                tags: [],
              });
              continue;
            }
            
            // Check for module
            const moduleMatch = trimmed.match(moduleRegex);
            if (moduleMatch) {
              symbols.push({
                name: moduleMatch[1],
                detail: 'module',
                kind: 1, // Module
                range: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: line.length + 1,
                },
                selectionRange: {
                  startLineNumber: i + 1,
                  startColumn: 1,
                  endLineNumber: i + 1,
                  endColumn: moduleMatch[1].length + 1,
                },
                children: [],
                tags: [],
              });
              continue;
            }
            
            // Reset class context when we exit the class
            if (currentClass && braceCount === 0 && inClass) {
              inClass = false;
              currentClass = null;
              classStartLine = 0;
            }
          }
        }
      }
    } catch (error) {
      console.warn("Error in getSymbolsFromModel:", error);
    }
    
    return symbols;
  }

  /**
   * Update the current symbol based on cursor position
   */
  private updateCurrentSymbol(): void {
    if (!this.editor || !this.model) {
      this.currentSymbol = null;
      this.notifyUpdate();
      return;
    }

    const position = this.editor.getPosition();
    if (!position) {
      this.currentSymbol = null;
      this.notifyUpdate();
      return;
    }

    const symbol = findSymbolAtPosition(this.symbols, position);
    this.currentSymbol = symbol;
    this.notifyUpdate();
  }

  /**
   * Get the current breadcrumb state
   */
  getState(): BreadcrumbState {
    const items = buildBreadcrumbPath(
      this.workspaceName,
      this.filePath,
      this.currentSymbol
    );

    return {
      items,
      activeIndex: items.length - 1,
      isLoading: false,
    };
  }

  /**
   * Get all available symbols for dropdown
   */
  getAllSymbols(): BreadcrumbItem[] {
    return this.symbols;
  }

  /**
   * Get symbols at a specific level
   */
  getSymbolsAtLevel(level: number): BreadcrumbItem[] {
    if (level <= 0) return [];

    let current = this.symbols;
    for (let i = 0; i < level - 1; i++) {
      if (current.length === 0) return [];
      const allChildren: BreadcrumbItem[] = [];
      current.forEach((item) => {
        if (item.children) {
          allChildren.push(...item.children);
        }
      });
      current = allChildren;
    }

    return current;
  }

  /**
   * Register a callback for state updates
   */
  onUpdate(callback: (state: BreadcrumbState) => void): void {
    this.onUpdateCallbacks.push(callback);
  }

  /**
   * Remove a callback
   */
  offUpdate(callback: (state: BreadcrumbState) => void): void {
    const index = this.onUpdateCallbacks.indexOf(callback);
    if (index !== -1) {
      this.onUpdateCallbacks.splice(index, 1);
    }
  }

  /**
   * Notify all subscribers of state changes
   */
  private notifyUpdate(): void {
    const state = this.getState();
    this.onUpdateCallbacks.forEach((callback) => {
      try {
        callback(state);
      } catch (error) {
        console.error("Error in breadcrumb update callback:", error);
      }
    });
  }

  /**
   * Dispose the service
   */
  dispose(): void {
    this.isDisposed = true;
    this.editor = null;
    this.model = null;
    this.symbols = [];
    this.currentSymbol = null;
    this.onUpdateCallbacks = [];
    this.onFileNavigateCallbacks = [];
    this.onSymbolNavigateCallbacks = [];
    
    if (this.cursorChangeDisposable) {
      this.cursorChangeDisposable.dispose();
      this.cursorChangeDisposable = null;
    }
    if (this.modelChangeDisposable) {
      this.modelChangeDisposable.dispose();
      this.modelChangeDisposable = null;
    }
    if (this.contentChangeDisposable) {
      this.contentChangeDisposable.dispose();
      this.contentChangeDisposable = null;
    }
  }

  /**
   * Navigate to a symbol in the editor
   * This is the main method called when clicking a symbol breadcrumb
   */
  navigateToSymbol(symbol: BreadcrumbItem): void {
    if (!this.editor || !symbol.range) {
      console.warn("Cannot navigate to symbol: editor or range is null");
      return;
    }
    
    try {
      // Reveal the symbol in the center of the editor
      this.editor.revealRangeInCenter(symbol.range);
      
      // Select the symbol
      this.editor.setSelection(symbol.range);
      
      // Focus the editor
      this.editor.focus();
      
      // Update the current symbol
      this.currentSymbol = symbol;
      this.notifyUpdate();
      
      // Notify parent component
      this.onSymbolNavigateCallbacks.forEach((callback) => {
        try {
          callback(symbol);
        } catch (error) {
          console.error("Error in symbol navigation callback:", error);
        }
      });
    } catch (error) {
      console.error("Error navigating to symbol:", error);
    }
  }

  /**
   * Navigate to a file path
   */
  navigateToPath(path: string): void {
    this.onFileNavigateCallbacks.forEach((callback) => {
      try {
        callback(path);
      } catch (error) {
        console.error("Error in file navigation callback:", error);
      }
    });
  }

  /**
   * Register a file navigation callback
   */
  onFileNavigate(callback: (path: string) => void): void {
    this.onFileNavigateCallbacks.push(callback);
  }

  /**
   * Register a symbol navigation callback
   */
  onSymbolNavigate(callback: (symbol: BreadcrumbItem) => void): void {
    this.onSymbolNavigateCallbacks.push(callback);
  }

  /**
   * Get the current symbol
   */
  getCurrentSymbol(): BreadcrumbItem | null {
    return this.currentSymbol;
  }

  /**
   * Get the current file path
   */
  getFilePath(): string {
    return this.filePath;
  }

  /**
   * Get the workspace name
   */
  getWorkspaceName(): string {
    return this.workspaceName;
  }

  /**
   * Check if the service is disposed
   */
  getIsDisposed(): boolean {
    return this.isDisposed;
  }

  /**
   * Refresh symbols manually
   */
  refresh(): void {
    this.updateSymbols();
  }
}

// Export a singleton instance
export const breadcrumbService = new BreadcrumbService();