// backend/src/modules/team-collaboration/utils/formatters.js
import { v4 as uuidv4 } from 'uuid';

export const generateRoomId = () => {
  return uuidv4();
};

export const generateInviteCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

export const generateMessageId = () => {
  return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

export const generateTaskId = () => {
  return `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

export const formatParticipant = (participant) => {
  return {
    id: participant.id,
    userId: participant.user_id,
    guestId: participant.guest_id,
    username: participant.username,
    role: participant.role,
    status: participant.status,
    currentFile: participant.current_file,
    cursorPosition: participant.cursor_position,
    isTyping: participant.is_typing || false,
    joinedAt: participant.joined_at,
    lastActive: participant.last_active,
  };
};

export const formatRoom = (room, participants = []) => {
  return {
    id: room.id,
    name: room.name,
    language: room.language || 'plaintext',
    isPrivate: room.is_private === true || room.is_private === 1,
    allowViewers: room.allow_viewers === true || room.allow_viewers === 1,
    requireApproval: room.require_approval === true || room.require_approval === 1,
    ownerId: room.owner_id,
    ownerName: room.owner_name,
    inviteCode: room.invite_code,
    createdAt: room.created_at,
    updatedAt: room.updated_at,
    isActive: room.is_active === true || room.is_active === 1,
    participants: participants.map(formatParticipant),
    participantCount: participants.length,
  };
};

export const formatMessage = (message) => {
  const isDeleted = Boolean(message.deleted_at);
  let attachment;
  if (message.message_type === 'attachment' && !isDeleted) {
    try {
      const parsed = JSON.parse(message.content);
      if (parsed && typeof parsed.id === 'string') attachment = parsed;
    } catch (error) {
      console.error("Could not parse persisted chat attachment metadata:", error);
    }
  }
  return {
    id: message.id,
    roomId: message.room_id,
    userId: message.user_id,
    guestId: message.guest_id,
    username: message.username,
    content: isDeleted
      ? 'This message was deleted'
      : attachment?.caption || attachment?.originalName || message.content,
    messageType: message.message_type || 'chat',
    isPinned: message.is_pinned === true || message.is_pinned === 1,
    parentId: message.parent_id,
    isEdited: message.is_edited === true || message.is_edited === 1,
    isDeleted,
    attachment,
    createdAt: message.created_at,
    updatedAt: message.updated_at,
    reactions: (message.reactions || []).map((reaction) => ({
      id: reaction.id,
      userId: reaction.user_id ?? reaction.userId ?? null,
      guestId: reaction.guest_id ?? reaction.guestId ?? null,
      username: reaction.username || "Member",
      reaction: reaction.reaction,
      createdAt: reaction.created_at ?? reaction.createdAt,
    })),
    replies: message.replies || [],
  };
};

export const formatTask = (task) => {
  return {
    id: task.id,
    roomId: task.room_id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    assignedUserId: task.assigned_user_id,
    assignedGuestId: task.assigned_guest_id,
    assignedName: task.assigned_name,
    createdById: task.created_by_id,
    createdByName: task.created_by_name,
    dueDate: task.due_date,
    progress: task.progress || 0,
    createdAt: task.created_at,
    updatedAt: task.updated_at,
  };
};

export const formatActivity = (activity) => {
  return {
    id: activity.id,
    roomId: activity.room_id,
    userId: activity.user_id,
    guestId: activity.guest_id,
    username: activity.username,
    type: activity.activity_type,
    details: activity.details ? JSON.parse(activity.details) : null,
    createdAt: activity.created_at,
  };
};