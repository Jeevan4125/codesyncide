import { TaskModel } from "../models/Task.js";
import { ActivityModel } from "../models/Activity.js";
import { formatTask } from "../utils/formatters.js";
import { TASK_STATUS } from "../constants/index.js";

export class TaskService {
  static async createTask(data, userId, username) {
    const task = await TaskModel.create({
      ...data,
      created_by_id: userId,
      created_by_name: username,
    });

    // Log activity
    await ActivityModel.create({
      room_id: data.room_id,
      user_id: userId,
      username,
      activity_type: "task_created",
      details: { task_id: task.id, task_title: task.title },
    });

    return formatTask(task);
  }

  static async getTasks(roomId, status = null) {
    const tasks = await TaskModel.findByRoom(roomId, status);
    return tasks.map(formatTask);
  }

  static async updateTask(taskId, data, userId, username) {
    const task = await TaskModel.update(taskId, data);

    // Log activity
    await ActivityModel.create({
      room_id: task.room_id,
      user_id: userId,
      username,
      activity_type: "task_updated",
      details: {
        task_id: task.id,
        task_title: task.title,
        updates: Object.keys(data),
      },
    });

    return formatTask(task);
  }

  static async deleteTask(taskId, userId) {
    const task = await TaskModel.findById(taskId);
    if (!task) {
      throw new Error("Task not found");
    }

    await TaskModel.delete(taskId);
    return { success: true };
  }

  static async addComment(taskId, userId, guestId, username, content) {
    const task = await TaskModel.addComment(
      taskId,
      userId || null,
      guestId || null,
      username,
      content,
    );
    return formatTask(task);
  }

  static async getComments(taskId) {
    const comments = await TaskModel.getComments(taskId);
    return comments.map((comment) => ({
      id: comment.id,
      userId: comment.user_id,
      guestId: comment.guest_id,
      username: comment.username,
      content: comment.content,
      createdAt: comment.created_at,
    }));
  }

  static async reorderTasks(roomId, orderedIds, userId) {
    // Update progress order - simple implementation
    // For complex ordering, add an order column
    const tasks = await TaskModel.findByRoom(roomId);

    // Update priority based on order
    for (let i = 0; i < orderedIds.length; i++) {
      const task = tasks.find((t) => t.id === orderedIds[i]);
      if (task) {
        // In a real implementation, you'd update an 'order' field
        // We'll just update the updated_at timestamp
        await TaskModel.update(task.id, {});
      }
    }

    return this.getTasks(roomId);
  }
}
