import { useEffect, useRef, useState } from "react";
import { socketService } from "../services/socketService";

export const useSocket = () => {
  const [isConnected, setIsConnected] = useState(
    socketService.isSocketConnected(),
  );
  const socketRef = useRef(socketService.getSocket());

  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket) {
      console.warn("Socket not initialized");
      return;
    }

    socketRef.current = socket;

    const handleConnect = () => {
      setIsConnected(true);
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    setIsConnected(socket.connected);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
    };
  }, []);

  return {
    socket: socketRef.current,
    isConnected,
    emit: socketService.emit.bind(socketService),
    on: socketService.on.bind(socketService),
    off: socketService.off.bind(socketService),
  };
};
