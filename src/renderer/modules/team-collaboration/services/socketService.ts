import { io, Socket } from "socket.io-client";
import { SocketEventMap } from "../types";

class SocketService {
  private socket: Socket | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private currentRoomId: string | null = null;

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

    const socketUrl = "https://codesync-backend-iuc4.onrender.com";

    this.socket = io(socketUrl, {
      auth,
      transports: ["websocket"],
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
        this.emit(
          "room:join",
          { inviteCode: this.currentRoomId },
          (response: any) => {
            if (response && response.success) {
              console.log("✅ Re-joined room successfully");
            } else {
              console.error("❌ Failed to re-join room:", response?.message);
            }
          },
        );
      }
    });

    this.socket.on("disconnect", (reason: string) => {
      console.log(`🔌 Socket disconnected: ${reason}`);
      this.isConnected = false;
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
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
      this.currentRoomId = null;
    }
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  isSocketConnected(): boolean {
    return this.isConnected && this.socket?.connected === true;
  }

  setRoomId(roomId: string): void {
    this.currentRoomId = roomId;
    console.log(`📌 Room ID set: ${roomId}`);
  }

  getRoomId(): string | null {
    return this.currentRoomId;
  }

  clearRoomId(): void {
    this.currentRoomId = null;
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