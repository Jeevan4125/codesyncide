import type { Socket } from "socket.io-client";

const STOP_TYPING_DELAY_MS = 1400;
const UPDATE_INTERVAL_MS = 2000;

export class EditorTypingReporter {
  private active = false;
  private stopTimer: number | null = null;
  private lastUpdateAt = 0;
  private readonly onDisconnect: () => void;

  constructor(
    private readonly socket: Socket,
    private readonly roomId: string,
    private readonly filePath: string,
  ) {
    this.onDisconnect = () => {
      this.active = false;
      this.clearStopTimer();
    };
    socket.on("disconnect", this.onDisconnect);
  }

  notifyEdit(): void {
    if (!this.socket.connected) return;

    const now = Date.now();
    if (!this.active) {
      this.active = true;
      this.lastUpdateAt = now;
      this.socket.emit("editor:typing:start", {
        roomId: this.roomId,
        filePath: this.filePath,
      });
    } else if (now - this.lastUpdateAt >= UPDATE_INTERVAL_MS) {
      this.lastUpdateAt = now;
      this.socket.emit("editor:typing:update", {
        roomId: this.roomId,
        filePath: this.filePath,
      });
    }

    this.clearStopTimer();
    this.stopTimer = window.setTimeout(() => this.stop(), STOP_TYPING_DELAY_MS);
  }

  stop(): void {
    this.clearStopTimer();
    if (!this.active) return;
    this.active = false;
    if (this.socket.connected) {
      this.socket.emit("editor:typing:stop", {
        roomId: this.roomId,
        filePath: this.filePath,
      });
    }
  }

  dispose(): void {
    this.stop();
    this.socket.off("disconnect", this.onDisconnect);
  }

  private clearStopTimer(): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
  }
}
