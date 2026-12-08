import { TaskService } from "../../services/TaskService.js";
import { SOCKET_EVENTS } from "../../constants/index.js";
import { ParticipantModel } from "../../models/Participant.js";

export class TaskHandler {
  constructor(io) {
    this.io = io;
  }

  async handleCreate(socket, data, callback) {
    try {
      const {
        roomId,
        title,
        description,
        priority,
        assignedUserId,
        assignedGuestId,
        dueDate,
      } = data;

      if (!socket.roomId || socket.roomId !== roomId) {
        throw new Error("Not in this room");
      }

      if (assignedUserId != null && assignedGuestId != null) {
        throw new Error("A task can only be assigned to one room member");
      }

      let assignee = null;
      if (assignedUserId != null) {
        if (!Number.isInteger(assignedUserId) || assignedUserId < 1) {
          throw new Error("Invalid task assignee");
        }
        assignee = await ParticipantModel.findActiveByRoomAndUser(
          roomId,
          assignedUserId,
        );
      } else if (assignedGuestId != null) {
        if (typeof assignedGuestId !== "string" || !assignedGuestId.trim()) {
          throw new Error("Invalid task assignee");
        }
        assignee = await ParticipantModel.findActiveByRoomAndGuest(
          roomId,
          assignedGuestId.trim(),
        );
      }
      if ((assignedUserId != null || assignedGuestId != null) && !assignee) {
        throw new Error("Assignee must be an active member of this room");
      }

      const userId = socket.userId;
      const username = socket.username;

      const task = await TaskService.createTask(
        {
          room_id: roomId,
          title,
          description,
          priority,
          assigned_user_id: assignee?.user_id ?? null,
          assigned_guest_id: assignee?.guest_id ?? null,
          assigned_name: assignee?.username ?? null,
          due_date: dueDate,
        },
        userId,
        username,
      );

      // Broadcast to everyone in the room
      this.io.to(roomId).emit(SOCKET_EVENTS.TASK_SYNC, {
        action: "created",
        task,
        timestamp: new Date(),
      });

      callback({ success: true, data: task });
    } catch (error) {
      console.error("Task create error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleUpdate(socket, data, callback) {
    try {
      const { taskId, updates } = data;

      const userId = socket.userId;
      const username = socket.username;

      const task = await TaskService.updateTask(
        taskId,
        updates,
        userId,
        username,
      );

      // Broadcast to everyone in the room
      this.io.to(socket.roomId).emit(SOCKET_EVENTS.TASK_SYNC, {
        action: "updated",
        task,
        timestamp: new Date(),
      });

      callback({ success: true, data: task });
    } catch (error) {
      console.error("Task update error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleDelete(socket, data, callback) {
    try {
      const { taskId } = data;
      const userId = socket.userId;

      await TaskService.deleteTask(taskId, userId);

      // Broadcast to everyone in the room
      this.io.to(socket.roomId).emit(SOCKET_EVENTS.TASK_SYNC, {
        action: "deleted",
        taskId,
        deletedBy: socket.username,
        timestamp: new Date(),
      });

      callback({ success: true });
    } catch (error) {
      console.error("Task delete error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleDrag(socket, data, callback) {
    try {
      const { roomId, taskId, sourceStatus, targetStatus, order } = data;

      // Update task status
      const updates = { status: targetStatus };
      const userId = socket.userId;
      const username = socket.username;

      const task = await TaskService.updateTask(
        taskId,
        updates,
        userId,
        username,
      );

      // Broadcast to everyone in the room
      this.io.to(roomId).emit(SOCKET_EVENTS.TASK_SYNC, {
        action: "moved",
        task,
        fromStatus: sourceStatus,
        toStatus: targetStatus,
        order,
        timestamp: new Date(),
      });

      callback({ success: true, data: task });
    } catch (error) {
      console.error("Task drag error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleReorder(socket, data, callback) {
    try {
      const { roomId, orderedIds } = data;
      const userId = socket.userId;

      const tasks = await TaskService.reorderTasks(roomId, orderedIds, userId);

      // Broadcast to everyone in the room
      this.io.to(roomId).emit(SOCKET_EVENTS.TASK_SYNC, {
        action: "reordered",
        orderedIds,
        timestamp: new Date(),
      });

      callback({ success: true, data: tasks });
    } catch (error) {
      console.error("Task reorder error:", error);
      callback({ success: false, message: error.message });
    }
  }
}
