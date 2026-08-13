export type RecorderState = "idle" | "recording" | "awaiting-second-chord" | "timeout";

export interface ShortcutRecorderCallbacks {
  onChordCaptured: (chords: string[], state: RecorderState) => void;
  onTimeout?: () => void;
}

export class ShortcutRecorder {
  private chords: string[] = [];
  private currentChordKeys: Set<string> = new Set();
  private timeoutId: NodeJS.Timeout | null = null;
  private state: RecorderState = "idle";
  private callbacks: ShortcutRecorderCallbacks;
  private isRecording: boolean = false;

  constructor(callbacks: ShortcutRecorderCallbacks) {
    this.callbacks = callbacks;
    this.startRecording();
  }

  private startRecording(): void {
    this.isRecording = true;
    this.state = "recording";
    this.chords = [];
    this.currentChordKeys.clear();
    this.resetTimeout();
  }

  private resetTimeout(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    // Set timeout for 2 seconds of inactivity
    this.timeoutId = setTimeout(() => {
      if (this.isRecording) {
        this.handleTimeout();
      }
    }, 2000);
  }

  private handleTimeout(): void {
    this.state = "timeout";
    this.isRecording = false;
    if (this.callbacks.onTimeout) {
      this.callbacks.onTimeout();
    }
    // Reset after timeout
    this.chords = [];
    this.currentChordKeys.clear();
    this.state = "idle";
    this.callbacks.onChordCaptured(this.chords, this.state);
  }

  public handleKeyDown(event: KeyboardEvent): void {
    if (!this.isRecording) {
      return;
    }

    // Ignore modifier keys alone
    if (["Control", "Shift", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock"].includes(event.key)) {
      return;
    }

    // Ignore if key is already down (prevent duplicate)
    const keyId = this.getKeyId(event);
    if (this.currentChordKeys.has(keyId)) {
      return;
    }

    // Prevent default for most keys
    if (!["Escape"].includes(event.key)) {
      event.preventDefault();
    }

    // Add to current chord
    this.currentChordKeys.add(keyId);

    // Build chord from current keys
    const chordKeys = this.getChordKeys(event);
    const chordString = chordKeys.join("+");

    // Reset timeout
    this.resetTimeout();

    // Handle different states
    if (this.state === "recording") {
      // First chord of a sequence
      this.chords = [chordString];
      this.state = "awaiting-second-chord";
      this.callbacks.onChordCaptured(this.chords, this.state);
    } else if (this.state === "awaiting-second-chord") {
      // Second chord - complete the sequence
      this.chords = [...this.chords, chordString];
      this.state = "idle";
      this.isRecording = false;
      if (this.timeoutId) {
        clearTimeout(this.timeoutId);
        this.timeoutId = null;
      }
      this.callbacks.onChordCaptured(this.chords, this.state);
    }
  }

  private getKeyId(event: KeyboardEvent): string {
    const parts: string[] = [];
    if (event.ctrlKey) parts.push("Control");
    if (event.shiftKey) parts.push("Shift");
    if (event.altKey) parts.push("Alt");
    if (event.metaKey) parts.push("Meta");
    parts.push(event.key);
    return parts.join("+");
  }

  private getChordKeys(event: KeyboardEvent): string[] {
    const parts: string[] = [];
    if (event.ctrlKey) parts.push("Ctrl");
    if (event.shiftKey) parts.push("Shift");
    if (event.altKey) parts.push("Alt");
    if (event.metaKey) parts.push("Cmd");
    parts.push(this.normalizeKey(event.key));
    return parts;
  }

  private normalizeKey(key: string): string {
    // Map special keys to readable names
    const keyMap: Record<string, string> = {
      " ": "Space",
      "Escape": "Esc",
      "ArrowUp": "Up",
      "ArrowDown": "Down",
      "ArrowLeft": "Left",
      "ArrowRight": "Right",
      "Control": "Ctrl",
      "Shift": "Shift",
      "Alt": "Alt",
      "Meta": "Cmd",
      "Tab": "Tab",
      "Enter": "Enter",
      "Backspace": "Backspace",
      "Delete": "Delete",
      "Home": "Home",
      "End": "End",
      "PageUp": "PageUp",
      "PageDown": "PageDown",
      "F1": "F1",
      "F2": "F2",
      "F3": "F3",
      "F4": "F4",
      "F5": "F5",
      "F6": "F6",
      "F7": "F7",
      "F8": "F8",
      "F9": "F9",
      "F10": "F10",
      "F11": "F11",
      "F12": "F12",
    };
    return keyMap[key] || key;
  }

  public reset(): void {
    this.isRecording = false;
    this.chords = [];
    this.currentChordKeys.clear();
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.state = "idle";
  }

  public dispose(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.isRecording = false;
    this.chords = [];
    this.currentChordKeys.clear();
  }

  public getState(): RecorderState {
    return this.state;
  }

  public getChords(): string[] {
    return this.chords;
  }
}