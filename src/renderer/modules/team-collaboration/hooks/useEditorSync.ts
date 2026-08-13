import { useEffect, useRef, useCallback } from "react";
import { useCollaboration } from "../context/CollaborationContext";
import { EditorSyncData, CursorData } from "../types";

export const useEditorSync = (roomId?: string) => {
  const { sendEditorUpdate, sendCursorMove, participants } = useCollaboration();
  const lastSyncRef = useRef<{ content: string; version: number } | null>(null);
  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const syncEditorContent = useCallback(
    (data: EditorSyncData) => {
      // Debounce sync to avoid too many updates
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }

      syncTimeoutRef.current = setTimeout(() => {
        sendEditorUpdate(data);
        syncTimeoutRef.current = null;
      }, 200);
    },
    [sendEditorUpdate],
  );

  const syncCursor = useCallback(
    (data: CursorData) => {
      sendCursorMove(data);
    },
    [sendCursorMove],
  );

  const getRemoteCursors = useCallback(() => {
    return participants
      .filter((p) => p.currentFile && p.cursorPosition !== null)
      .map((p) => ({
        userId: p.userId,
        guestId: p.guestId,
        username: p.username,
        currentFile: p.currentFile!,
        cursorPosition: p.cursorPosition!,
        status: p.status,
      }));
  }, [participants]);

  const getRemoteSelections = useCallback(() => {
    // This would require selection data to be stored
    return [];
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
    };
  }, []);

  return {
    syncEditorContent,
    syncCursor,
    getRemoteCursors,
    getRemoteSelections,
  };
};
