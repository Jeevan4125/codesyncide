// backend/src/modules/team-collaboration/types/index.js
import { z } from 'zod';
import {
  ROLE_TYPES,
  PARTICIPANT_STATUS,
  TASK_STATUS,
  TASK_PRIORITY,
} from '../constants/index.js';

export const RoomSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  language: z.string().default('plaintext'),
  is_private: z.boolean().default(true),
  allow_viewers: z.boolean().default(true),
  require_approval: z.boolean().default(false),
  owner_id: z.number().int(),
  owner_name: z.string(),
  invite_code: z.string().length(8),
  created_at: z.date(),
  updated_at: z.date(),
  is_active: z.boolean().default(true),
});

export const ParticipantSchema = z.object({
  id: z.string().uuid(),
  room_id: z.string().uuid(),
  user_id: z.number().int().nullable(),
  guest_id: z.string().nullable(),
  username: z.string(),
  role: z.enum([ROLE_TYPES.OWNER, ROLE_TYPES.EDITOR, ROLE_TYPES.VIEWER]),
  status: z.enum([
    PARTICIPANT_STATUS.ONLINE,
    PARTICIPANT_STATUS.AWAY,
    PARTICIPANT_STATUS.OFFLINE,
  ]).default(PARTICIPANT_STATUS.OFFLINE),
  current_file: z.string().nullable(),
  cursor_position: z.number().int().nullable(),
  last_active: z.date(),
  joined_at: z.date(),
  left_at: z.date().nullable(),
  is_typing: z.boolean().default(false),
});

export const MessageSchema = z.object({
  id: z.string().uuid(),
  room_id: z.string().uuid(),
  user_id: z.number().int().nullable(),
  guest_id: z.string().nullable(),
  username: z.string(),
  content: z.string().max(10000),
  message_type: z.enum(['chat', 'system', 'announcement', 'attachment']).default('chat'),
  is_pinned: z.boolean().default(false),
  parent_id: z.string().uuid().nullable(),
  created_at: z.date(),
  updated_at: z.date(),
});

export const TaskSchema = z.object({
  id: z.string().uuid(),
  room_id: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).nullable(),
  status: z.enum([
    TASK_STATUS.TODO,
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.REVIEW,
    TASK_STATUS.COMPLETED,
  ]).default(TASK_STATUS.TODO),
  priority: z.enum([
    TASK_PRIORITY.LOW,
    TASK_PRIORITY.MEDIUM,
    TASK_PRIORITY.HIGH,
    TASK_PRIORITY.CRITICAL,
  ]).default(TASK_PRIORITY.MEDIUM),
  assigned_user_id: z.number().int().nullable(),
  assigned_guest_id: z.string().nullable(),
  assigned_name: z.string().nullable(),
  created_by_id: z.number().int(),
  created_by_name: z.string(),
  due_date: z.date().nullable(),
  progress: z.number().int().min(0).max(100).default(0),
  created_at: z.date(),
  updated_at: z.date(),
});

export const CreateRoomInputSchema = z.object({
  name: z.string().min(1).max(100),
  language: z.string().default('plaintext'),
  is_private: z.boolean().default(true),
  allow_viewers: z.boolean().default(true),
  require_approval: z.boolean().default(false),
});

export const JoinRoomInputSchema = z.object({
  invite_code: z.string().length(8),
});

export const SendMessageInputSchema = z.object({
  room_id: z.string().uuid(),
  content: z.string().min(1).max(10000),
  message_type: z.enum(['chat', 'announcement', 'attachment']).default('chat'),
  parent_id: z.string().uuid().nullable(),
});

export const CreateTaskInputSchema = z.object({
  room_id: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).nullable(),
  status: z.enum([
    TASK_STATUS.TODO,
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.REVIEW,
    TASK_STATUS.COMPLETED,
  ]).optional(),
  priority: z.enum([
    TASK_PRIORITY.LOW,
    TASK_PRIORITY.MEDIUM,
    TASK_PRIORITY.HIGH,
    TASK_PRIORITY.CRITICAL,
  ]).optional(),
  assigned_user_id: z.number().int().nullable(),
  assigned_guest_id: z.string().nullable(),
  assigned_name: z.string().nullable(),
  due_date: z.string().datetime().nullable(),
  progress: z.number().int().min(0).max(100).optional(),
});

export const UpdateTaskInputSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  status: z.enum([
    TASK_STATUS.TODO,
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.REVIEW,
    TASK_STATUS.COMPLETED,
  ]).optional(),
  priority: z.enum([
    TASK_PRIORITY.LOW,
    TASK_PRIORITY.MEDIUM,
    TASK_PRIORITY.HIGH,
    TASK_PRIORITY.CRITICAL,
  ]).optional(),
  assigned_user_id: z.number().int().nullable().optional(),
  assigned_guest_id: z.string().nullable().optional(),
  assigned_name: z.string().nullable().optional(),
  due_date: z.string().datetime().nullable().optional(),
  progress: z.number().int().min(0).max(100).optional(),
});