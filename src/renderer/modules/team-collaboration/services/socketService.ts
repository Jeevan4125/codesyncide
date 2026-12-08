import { io, Socket } from "socket.io-client";
import { SocketEventMap } from "../types";

const resolveSocketUrl = (): string => {
  const fallbackApiUrl = import.meta.env.DEV
    ? "http://localhost:5000/api"
    : "https://codesync-backend-iuc4.onrender.com/api";
  const apiUrl = import.meta.env.VITE_API_URL || fallbackApiUrl;

  try {
    return new URL(apiUrl).origin;
  } catch {
    return new URL(fallbackApiUrl).origin;
  }
};

class SocketService {
  private socket: Socket | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private currentRoomId: string | null = null;
  private joinedRoomId: string | null = null;
  private roomJoinPromise: Promise<void> | null = null;
  private cancelRoomJoin: ((error: Error) => void) | null = null;

  connect(token: string | null, guestId: string | null): Socket {
    if (this.socket && this.isConnected) {
      return this.socket;
    }

    const auth: any = {};
    if (token) {
      auth.token = token;
    } else if (guestId) {
      auth.guestId = guestId;
    }

    const socketUrl = resolveSocketUrl();

    this.socket = io(socketUrl, {
      auth,
      reconnection: true,
      reconnectionAttempts: this.maxReconnectAttempts,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    this.socket.on("connect", () => {
      console.log("🔌 Socket connected");
      this.isConnected = true;
      this.reconnectAttempts = 0;

      // Re-join the room if we had one before
      if (this.currentRoomId) {
        console.log(`🔄 Re-joining room: ${this.currentRoomId}`);
        void this.ensureRoomJoined().catch((error) => {
          console.error("❌ Failed to re-join room:", error);
        });
      }
    });

    this.socket.on("disconnect", (reason: string) => {
      console.log(`🔌 Socket disconnected: ${reason}`);
      this.isConnected = false;
      this.joinedRoomId = null;
      this.cancelRoomJoin?.(new Error("Socket disconnected while joining the collaboration room"));
    });

    this.socket.on("connect_error", (error: Error) => {
      console.error("Socket connection error:", error);
      this.reconnectAttempts++;
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        console.error("Max reconnection attempts reached");
      }
    });

    return this.socket;
  }

  disconnect(): void {
    this.cancelRoomJoin?.(new Error("Socket disconnected"));
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
      this.currentRoomId = null;
      this.joinedRoomId = null;
    }
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  isSocketConnected(): boolean {
    return this.isConnected && this.socket?.connected === true;
  }

  setRoomId(roomId: string): void {
    if (this.currentRoomId !== roomId) this.joinedRoomId = null;
    this.currentRoomId = roomId;
    console.log(`📌 Room ID set: ${roomId}`);
  }

  markRoomJoined(roomId: string): void {
    if (this.currentRoomId === roomId) this.joinedRoomId = roomId;
  }

  getRoomId(): string | null {
    return this.currentRoomId;
  }

  ensureRoomJoined(roomId?: string, force = false): Promise<void> {
    if (roomId && this.currentRoomId !== roomId) {
      this.setRoomId(roomId);
    }
    if (!this.currentRoomId) return Promise.reject(new Error("No collaboration room is selected"));
    if (!this.socket?.connected) return Promise.reject(new Error("Collaboration socket is offline"));
    if (!force && this.joinedRoomId === this.currentRoomId) return Promise.resolve();
    if (this.roomJoinPromise) return this.roomJoinPromise;

    const targetRoomId = this.currentRoomId;
    let pending: Promise<void>;
    pending = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        this.cancelRoomJoin?.(new Error("Timed out while reconnecting to the collaboration room"));
      }, 15000);
      this.cancelRoomJoin = (error) => {
        window.clearTimeout(timeout);
        reject(error);
      };
      this.socket!.emit(
        "room:join",
        { inviteCode: targetRoomId },
        (response: { success?: boolean; message?: string }) => {
          window.clearTimeout(timeout);
          this.cancelRoomJoin = null;
          if (response?.success) {
            if (this.currentRoomId === targetRoomId) {
              this.joinedRoomId = targetRoomId;
              resolve();
            } else {
              reject(new Error("Collaboration room changed while reconnecting"));
            }
          } else {
            reject(new Error(response?.message || "Could not reconnect to the collaboration room"));
          }
        },
      );
    }).finally(() => {
      if (this.roomJoinPromise === pending) this.roomJoinPromise = null;
      this.cancelRoomJoin = null;
    });
    this.roomJoinPromise = pending;
    return pending;
  }

  clearRoomId(): void {
    this.currentRoomId = null;
    this.joinedRoomId = null;
  }

  emit<K extends keyof SocketEventMap>(
    event: K,
    data: Parameters<SocketEventMap[K]>[0],
    callback?: Parameters<SocketEventMap[K]>[1],
  ): void {
    if (!this.socket) {
      console.error("Socket not initialized");
      return;
    }

    if (!this.isConnected) {
      console.error("Socket not connected");
      return;
    }

    if (callback) {
      this.socket.emit(event as string, data, callback);
    } else {
      this.socket.emit(event as string, data);
    }
  }

  on<K extends keyof SocketEventMap>(
    event: K,
    handler: (data: Parameters<SocketEventMap[K]>[0]) => void,
  ): () => void {
    if (!this.socket) {
      console.error("Socket not initialized");
      return () => {};
    }

    this.socket.on(event as string, handler as any);
    return () => {
      this.socket?.off(event as string);
    };
  }

  off<K extends keyof SocketEventMap>(event: K): void {
    if (this.socket) {
      this.socket.off(event as string);
    }
  }
}

export const socketService = new SocketService();