// backend/src/modules/team-collaboration/index.js
import collaborationRoutes from './routes/CollaborationRoutes.js';
import { setupCollaborationSocket } from './socket/index.js';
import * as RoomService from './services/RoomService.js';
import * as MessageService from './services/MessageService.js';
import * as TaskService from './services/TaskService.js';
import * as validators from './utils/validators.js';
import * as formatters from './utils/formatters.js';
import { ROLE_TYPES, TASK_STATUS, TASK_PRIORITY, SOCKET_EVENTS } from './constants/index.js';

export {
  collaborationRoutes,
  setupCollaborationSocket,
  RoomService,
  MessageService,
  TaskService,
  validators,
  formatters,
  ROLE_TYPES,
  TASK_STATUS,
  TASK_PRIORITY,
  SOCKET_EVENTS,
};

export default {
  collaborationRoutes,
  setupCollaborationSocket,
  RoomService,
  MessageService,
  TaskService,
  validators,
  formatters,
  ROLE_TYPES,
  TASK_STATUS,
  TASK_PRIORITY,
  SOCKET_EVENTS,
};