import api from "../../../services/api";
import {
  Room,
  Message,
  Task,
  TaskComment,
  CreateRoomData,
  JoinRoomData,
  SendMessageData,
  CreateTaskData,
  UpdateTaskData,
  ParticipantProfile,
  SharedFileEntry,
  MessageAttachment,
} from "../types";

const BASE_URL = "/collaboration";
const SHARED_WORKSPACE_TIMEOUT = 30_000;
const SHARED_PROJECT_IMPORT_TIMEOUT = 60_000;

export interface CreateRoomResponse {
  success: boolean;
  data: Room;
}

export interface JoinRoomResponse {
  success: boolean;
  data: Room;
}

export interface RoomResponse {
  success: boolean;
  data: Room;
}

export interface MessagesResponse {
  success: boolean;
  data: Message[];
}

export interface TasksResponse {
  success: boolean;
  data: Task[];
}

export interface ParticipantProfileResponse {
  success: boolean;
  data: ParticipantProfile;
}

export interface CallTokenResponse {
  success: boolean;
  data: {
    serverUrl: string;
    token: string;
    identity: string;
    participantName: string;
  };
}

export const collaborationApi = {
  // Room endpoints
  createRoom: async (data: CreateRoomData): Promise<CreateRoomResponse> => {
    console.log("📤 [collaborationApi] createRoom called with:", data);
    
    // Ensure proper payload format for PostgreSQL
    const payload = {
      name: data.name,
      language: data.language || "javascript",
      is_private: data.isPrivate,
      allow_viewers: data.allowViewers,
      require_approval: data.requireApproval,
    };
    
    console.log("📤 [collaborationApi] Sending payload:", payload);
    
    try {
      const response = await api.post(`${BASE_URL}/rooms`, payload);
      console.log("✅ [collaborationApi] Response:", response.data);
      return response.data;
    } catch (error: any) {
      console.error("❌ [collaborationApi] Error:", error.response?.data || error.message);
      throw error;
    }
  },

  joinRoom: async (data: JoinRoomData): Promise<JoinRoomResponse> => {
    console.log("📤 [collaborationApi] joinRoom called with:", data);
    const response = await api.post(`${BASE_URL}/rooms/join`, data);
    return response.data;
  },

  leaveRoom: async (roomId: string): Promise<{ success: boolean }> => {
    const response = await api.post(`${BASE_URL}/rooms/${roomId}/leave`);
    return response.data;
  },

  getRoomInfo: async (roomId: string): Promise<RoomResponse> => {
    const response = await api.get(`${BASE_URL}/rooms/${roomId}`);
    return response.data;
  },

  getRoomActivity: async (roomId: string) => {
    const response = await api.get(`${BASE_URL}/rooms/${encodeURIComponent(roomId)}/activity`);
    return response.data as { success: boolean; data: import("../types").Activity[] };
  },

  getSharedFiles: async (roomId: string) => {
    const response = await api.get(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files`,
      { timeout: SHARED_WORKSPACE_TIMEOUT },
    );
    return response.data as { success: boolean; data: SharedFileEntry[] };
  },

  replaceSharedTree: async (roomId: string, entries: Array<{
    path: string;
    type: "file" | "folder";
    content?: string;
  }>) => {
    const response = await api.put(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files/tree`,
      { entries },
      { timeout: SHARED_PROJECT_IMPORT_TIMEOUT },
    );
    return response.data as { success: boolean; data: SharedFileEntry[] };
  },

  getSharedFile: async (roomId: string, path: string) => {
    const response = await api.get(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files/content`,
      { params: { path }, timeout: SHARED_WORKSPACE_TIMEOUT },
    );
    return response.data as {
      success: boolean;
      data: SharedFileEntry & { content: string };
    };
  },

  createSharedEntry: async (
    roomId: string,
    parentPath: string,
    name: string,
    type: "file" | "folder",
  ) => {
    const response = await api.post(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files/entry`,
      { parentPath, name, type },
      { timeout: SHARED_WORKSPACE_TIMEOUT },
    );
    return response.data as { success: boolean; data: SharedFileEntry };
  },

  renameSharedEntry: async (roomId: string, path: string, name: string) => {
    const response = await api.put(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files/entry`,
      { path, name },
      { timeout: SHARED_WORKSPACE_TIMEOUT },
    );
    return response.data as { success: boolean; data: SharedFileEntry };
  },

  deleteSharedEntry: async (roomId: string, path: string) => {
    const response = await api.delete(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files/entry`,
      { data: { path }, timeout: SHARED_WORKSPACE_TIMEOUT },
    );
    return response.data as { success: boolean };
  },

  saveSharedFile: async (roomId: string, path: string) => {
    const response = await api.post(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/shared-files/save`,
      { path },
      { timeout: SHARED_WORKSPACE_TIMEOUT },
    );
    return response.data as { success: boolean };
  },

  getParticipantProfile: async (
    roomId: string,
    participantId: string,
  ): Promise<ParticipantProfileResponse> => {
    const response = await api.get(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/participants/${encodeURIComponent(participantId)}/profile`,
    );
    return response.data;
  },

  getCallToken: async (roomId: string): Promise<CallTokenResponse> => {
    const response = await api.post(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/call-token`,
    );
    return response.data;
  },

  getRooms: async (): Promise<{ success: boolean; data: Room[] }> => {
    const response = await api.get(`${BASE_URL}/rooms`);
    return response.data;
  },

  updateParticipantRole: async (
    roomId: string,
    targetParticipantId: string,
    role: "editor" | "viewer",
  ): Promise<RoomResponse> => {
    const response = await api.put(
      `${BASE_URL}/rooms/${roomId}/participants/role`,
      {
        targetParticipantId,
        role,
      },
    );
    return response.data;
  },

  removeParticipant: async (
    roomId: string,
    participantId: string,
  ): Promise<RoomResponse> => {
    const response = await api.delete(
      `${BASE_URL}/rooms/${roomId}/participants/${encodeURIComponent(participantId)}`,
    );
    return response.data;
  },

  // Message endpoints
  sendMessage: async (
    roomId: string,
    data: SendMessageData,
  ): Promise<{ success: boolean; data: Message }> => {
    const response = await api.post(
      `${BASE_URL}/rooms/${roomId}/messages`,
      data,
    );
    return response.data;
  },

  getMessages: async (
    roomId: string,
    limit?: number,
    offset?: number,
  ): Promise<MessagesResponse> => {
    const params = new URLSearchParams();
    if (limit) params.append("limit", String(limit));
    if (offset) params.append("offset", String(offset));
    const response = await api.get(
      `${BASE_URL}/rooms/${roomId}/messages?${params.toString()}`,
    );
    return response.data;
  },

  getPinnedMessages: async (roomId: string): Promise<MessagesResponse> => {
    const response = await api.get(
      `${BASE_URL}/rooms/${roomId}/messages/pinned`,
    );
    return response.data;
  },

  uploadChatAttachment: async (
    roomId: string,
    file: File,
    onProgress?: (percentage: number) => void,
  ): Promise<MessageAttachment> => {
    const response = await api.post(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/attachments`,
      await file.arrayBuffer(),
      {
        headers: {
          "Content-Type": "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name),
        },
        timeout: 60_000,
        onUploadProgress: (event) => {
          if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100));
        },
      },
    );
    return response.data.data as MessageAttachment;
  },

  downloadChatAttachment: async (
    roomId: string,
    attachmentId: string,
  ): Promise<Blob> => {
    const response = await api.get(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { responseType: "blob", timeout: 60_000 },
    );
    return response.data as Blob;
  },

  discardChatAttachment: async (
    roomId: string,
    attachmentId: string,
  ): Promise<void> => {
    await api.delete(
      `${BASE_URL}/rooms/${encodeURIComponent(roomId)}/attachments/${encodeURIComponent(attachmentId)}`,
    );
  },

  togglePinMessage: async (
    messageId: string,
  ): Promise<{ success: boolean; data: Message }> => {
    const response = await api.put(`${BASE_URL}/messages/${messageId}/pin`);
    return response.data;
  },

  deleteMessage: async (messageId: string): Promise<{ success: boolean }> => {
    const response = await api.delete(`${BASE_URL}/messages/${messageId}`);
    return response.data;
  },

  addReaction: async (
    messageId: string,
    reaction: string,
  ): Promise<{ success: boolean; data: Message }> => {
    const response = await api.post(
      `${BASE_URL}/messages/${messageId}/reactions`,
      { reaction },
    );
    return response.data;
  },

  removeReaction: async (
    messageId: string,
    reaction: string,
  ): Promise<{ success: boolean; data: Message }> => {
    const response = await api.delete(
      `${BASE_URL}/messages/${messageId}/reactions`,
      {
        data: { reaction },
      },
    );
    return response.data;
  },

  // Task endpoints
  createTask: async (
    roomId: string,
    data: CreateTaskData,
  ): Promise<{ success: boolean; data: Task }> => {
    const response = await api.post(`${BASE_URL}/rooms/${roomId}/tasks`, data);
    return response.data;
  },

  getTasks: async (roomId: string, status?: string): Promise<TasksResponse> => {
    const params = new URLSearchParams();
    if (status) params.append("status", status);
    const response = await api.get(
      `${BASE_URL}/rooms/${roomId}/tasks?${params.toString()}`,
    );
    return response.data;
  },

  updateTask: async (
    taskId: string,
    data: UpdateTaskData,
  ): Promise<{ success: boolean; data: Task }> => {
    const response = await api.put(`${BASE_URL}/tasks/${taskId}`, data);
    return response.data;
  },

  deleteTask: async (taskId: string): Promise<{ success: boolean }> => {
    const response = await api.delete(`${BASE_URL}/tasks/${taskId}`);
    return response.data;
  },

  addTaskComment: async (
    taskId: string,
    content: string,
  ): Promise<{ success: boolean; data: Task }> => {
    const response = await api.post(`${BASE_URL}/tasks/${taskId}/comments`, {
      content,
    });
    return response.data;
  },

  getTaskComments: async (
    taskId: string,
  ): Promise<{ success: boolean; data: TaskComment[] }> => {
    const response = await api.get(`${BASE_URL}/tasks/${taskId}/comments`);
    return response.data;
  },

  reorderTasks: async (
    roomId: string,
    orderedIds: string[],
  ): Promise<{ success: boolean; data: Task[] }> => {
    const response = await api.post(
      `${BASE_URL}/rooms/${roomId}/tasks/reorder`,
      { orderedIds },
    );
    return response.data;
  },
};