// backend/src/modules/team-collaboration/utils/validators.js
import { z } from 'zod';
import {
  CreateRoomInputSchema,
  JoinRoomInputSchema,
  SendMessageInputSchema,
  CreateTaskInputSchema,
  UpdateTaskInputSchema,
} from '../types/index.js';

export const validateCreateRoom = (data) => {
  try {
    return { valid: true, data: CreateRoomInputSchema.parse(data) };
  } catch (error) {
    return { valid: false, error: error.errors };
  }
};

export const validateJoinRoom = (data) => {
  try {
    return { valid: true, data: JoinRoomInputSchema.parse(data) };
  } catch (error) {
    return { valid: false, error: error.errors };
  }
};

export const validateMessage = (data) => {
  try {
    return { valid: true, data: SendMessageInputSchema.parse(data) };
  } catch (error) {
    return { valid: false, error: error.errors };
  }
};

export const validateTaskCreate = (data) => {
  try {
    return { valid: true, data: CreateTaskInputSchema.parse(data) };
  } catch (error) {
    return { valid: false, error: error.errors };
  }
};

export const validateTaskUpdate = (data) => {
  try {
    return { valid: true, data: UpdateTaskInputSchema.parse(data) };
  } catch (error) {
    return { valid: false, error: error.errors };
  }
};

export const isValidRoomId = (roomId) => {
  return z.string().uuid().safeParse(roomId).success;
};

export const isValidInviteCode = (code) => {
  return z.string().length(8).safeParse(code).success;
};

export const isValidUsername = (username) => {
  return z.string().min(1).max(50).safeParse(username).success;
};

export const sanitizeMessage = (content) => {
  return content
    .trim()
    .slice(0, 10000)
    .replace(/[<>]/g, '');
};