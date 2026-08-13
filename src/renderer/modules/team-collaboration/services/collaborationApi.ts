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
} from "../types";

const BASE_URL = "/collaboration";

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

  getRooms: async (): Promise<{ success: boolean; data: Room[] }> => {
    const response = await api.get(`${BASE_URL}/rooms`);
    return response.data;
  },

  updateParticipantRole: async (
    roomId: string,
    targetUserId: number,
    role: string,
  ): Promise<RoomResponse> => {
    const response = await api.put(
      `${BASE_URL}/rooms/${roomId}/participants/role`,
      {
        targetUserId,
        role,
      },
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