// src/renderer/modules/team-collaboration/hooks/useRoom.ts

import { useState, useCallback } from "react";
import { useCollaboration } from "../context/CollaborationContext";
import { CreateRoomData, JoinRoomData, Room } from "../types";

export const useRoom = () => {
  const { createRoom, joinRoom, leaveRoom, room, isInRoom, isLoading } =
    useCollaboration();
  const [error, setError] = useState<string | null>(null);

  const createNewRoom = useCallback(
    async (data: CreateRoomData): Promise<Room> => {
      try {
        setError(null);
        console.log("Creating new room with data:", data);
        const result = await createRoom(data);
        console.log("Room created result:", result);
        return result;
      } catch (err: any) {
        console.error("Create room error in hook:", err);
        setError(err.message);
        throw err;
      }
    },
    [createRoom],
  );

  const joinExistingRoom = useCallback(
    async (data: JoinRoomData): Promise<Room> => {
      try {
        setError(null);
        const result = await joinRoom(data);
        return result;
      } catch (err: any) {
        setError(err.message);
        throw err;
      }
    },
    [joinRoom],
  );

  const leaveCurrentRoom = useCallback(async (): Promise<void> => {
    try {
      setError(null);
      await leaveRoom();
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  }, [leaveRoom]);

  return {
    room,
    isInRoom,
    isLoading,
    error,
    createNewRoom,
    joinExistingRoom,
    leaveCurrentRoom,
  };
};
