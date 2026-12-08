import * as Y from "yjs";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import { MonacoBinding } from "y-monaco";
import type * as Monaco from "monaco-editor";
import type { Socket } from "socket.io-client";
import { socketService } from "./socketService";

const REMOTE_ORIGIN = Symbol("remote-yjs-update");

const decodeBase64 = (value: string): Uint8Array => {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const encodeBase64 = (value: Uint8Array): string => {
  let binary = "";
  for (let index = 0; index < value.length; index += 1) {
    binary += String.fromCharCode(value[index]);
  }
  return btoa(binary);
};

const getCursorColor = (identity: string) => {
  let hash = 0;
  for (const character of identity) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return {
    color: `hsl(${hue}, 78%, 64%)`,
    colorLight: `hsla(${hue}, 78%, 64%, 0.18)`,
  };
};

const sendJoin = (
  socket: Socket,
  roomId: string,
  filePath: string,
): Promise<{
  state: string;
  awareness: string[];
  participantId: string;
  username: string;
  role: "owner" | "editor" | "viewer";
}> =>
  new Promise((resolve, reject) => {
    socket.emit(
      "document:join",
      { roomId, filePath },
      (response: {
        success: boolean;
        state?: string;
        awareness?: string[];
        participantId?: string;
        username?: string;
        role?: "owner" | "editor" | "viewer";
        message?: string;
      }) => {
        if (
          !response?.success ||
          !response.state ||
          !response.participantId ||
          !response.username ||
          !response.role
        ) {
          reject(new Error(response?.message || "Could not join the shared document"));
          return;
        }
        resolve({
          state: response.state,
          awareness: response.awareness || [],
          participantId: response.participantId,
          username: response.username,
          role: response.role,
        });
      },
    );
  });

export const bindSharedDocument = async (
  roomId: string,
  filePath: string,
  editor: Monaco.editor.IStandaloneCodeEditor,
  model: Monaco.editor.ITextModel,
  onLocalEdit?: () => void,
): Promise<() => void> => {
  const socket = socketService.getSocket();
  if (!socket?.connected) {
    throw new Error("Collaboration is offline. Reconnect before opening this shared file.");
  }

  const doc = new Y.Doc();
  const awareness = new Awareness(doc);
  const initial = await sendJoin(socket, roomId, filePath);
  Y.applyUpdate(doc, decodeBase64(initial.state), REMOTE_ORIGIN);
  const binding = new MonacoBinding(
    doc.getText("monaco"),
    model,
    new Set([editor]),
    awareness,
  );
  const colors = getCursorColor(initial.participantId);
  awareness.setLocalStateField("user", {
    name: initial.username,
    participantId: initial.participantId,
    ...colors,
  });

  let synced = true;
  let disposed = false;
  const onDocumentUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === REMOTE_ORIGIN || !synced || !socket.connected) return;
    onLocalEdit?.();
    socket.emit("document:update", {
      roomId,
      filePath,
      update: encodeBase64(update),
    });
  };
  const onRemoteDocumentUpdate = (data: {
    roomId: string;
    filePath: string;
    update: string;
  }) => {
    if (data.roomId !== roomId || data.filePath !== filePath) return;
    Y.applyUpdate(doc, decodeBase64(data.update), REMOTE_ORIGIN);
  };
  const onAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => {
    if (origin === REMOTE_ORIGIN || !socket.connected) return;
    const changedClients = [...added, ...updated, ...removed];
    if (!changedClients.length) return;
    socket.emit("document:awareness", {
      roomId,
      filePath,
      update: encodeBase64(encodeAwarenessUpdate(awareness, changedClients)),
    });
  };
  const onRemoteAwareness = (data: {
    roomId: string;
    filePath: string;
    update: string;
  }) => {
    if (data.roomId !== roomId || data.filePath !== filePath) return;
    applyAwarenessUpdate(awareness, decodeBase64(data.update), REMOTE_ORIGIN);
  };
  const onAwarenessRemove = (data: {
    roomId: string;
    filePath: string;
    participantId?: string;
  }) => {
    if (data.roomId !== roomId || data.filePath !== filePath) return;
    const matchingIds = [...awareness.getStates()]
      .filter(([, state]) => state.user?.participantId === data.participantId)
      .map(([clientId]) => clientId);
    if (matchingIds.length) {
      removeAwarenessStates(awareness, matchingIds, REMOTE_ORIGIN);
    }
  };
  const onDocumentError = (data: { filePath?: string; message?: string }) => {
    if (data.filePath !== filePath) return;
    window.dispatchEvent(
      new CustomEvent("showToast", {
        detail: {
          message: data.message || "Shared document synchronization failed",
          type: "error",
        },
      }),
    );
  };
  const joinAfterReconnect = async () => {
    if (disposed || !socket.connected) return;
    synced = false;
    try {
      await socketService.ensureRoomJoined();
      if (disposed) return;
      const response = await sendJoin(socket, roomId, filePath);
      if (disposed) return;
      const localState = Y.encodeStateAsUpdate(doc);
      Y.applyUpdate(doc, decodeBase64(response.state), REMOTE_ORIGIN);
      response.awareness.forEach((state) => {
        applyAwarenessUpdate(awareness, decodeBase64(state), REMOTE_ORIGIN);
      });
      synced = true;
      if (localState.length > 2) {
        socket.emit("document:update", {
          roomId,
          filePath,
          update: encodeBase64(localState),
        });
      }
    } catch (error) {
      synced = false;
      console.error("Could not resynchronize shared document:", error);
      window.dispatchEvent(
        new CustomEvent("showToast", {
          detail: {
            message: error instanceof Error ? error.message : "Could not resynchronize shared document",
            type: "error",
          },
        }),
      );
    }
  };

  doc.on("update", onDocumentUpdate);
  awareness.on("update", onAwarenessUpdate);
  socket.on("document:update", onRemoteDocumentUpdate);
  socket.on("document:awareness", onRemoteAwareness);
  socket.on("document:awareness:remove", onAwarenessRemove);
  socket.on("document:error", onDocumentError);
  socket.on("connect", joinAfterReconnect);

  initial.awareness.forEach((state) => {
    applyAwarenessUpdate(awareness, decodeBase64(state), REMOTE_ORIGIN);
  });
  socket.emit("document:awareness", {
    roomId,
    filePath,
    update: encodeBase64(encodeAwarenessUpdate(awareness, [awareness.clientID])),
  });

  return () => {
    disposed = true;
    synced = false;
    awareness.setLocalState(null);
    binding.destroy();
    doc.off("update", onDocumentUpdate);
    awareness.off("update", onAwarenessUpdate);
    socket.off("document:update", onRemoteDocumentUpdate);
    socket.off("document:awareness", onRemoteAwareness);
    socket.off("document:awareness:remove", onAwarenessRemove);
    socket.off("document:error", onDocumentError);
    socket.off("connect", joinAfterReconnect);
    doc.destroy();
  };
};
