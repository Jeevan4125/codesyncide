import { TaskService } from "../services/TaskService.js";
import { validateTaskCreate, validateTaskUpdate } from "../utils/validators.js";

export const createTask = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || "User";

    const validation = validateTaskCreate({ ...req.body, room_id: roomId });
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        errors: validation.error,
      });
    }

    const task = await TaskService.createTask(
      validation.data,
      userId,
      username,
    );

    return res.status(201).json({
      success: true,
      data: task,
    });
  } catch (error) {
    console.error("Create task error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to create task",
    });
  }
};

export const getTasks = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { status } = req.query;

    const tasks = await TaskService.getTasks(roomId, status);

    return res.status(200).json({
      success: true,
      data: tasks,
    });
  } catch (error) {
    console.error("Get tasks error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to get tasks",
    });
  }
};

export const updateTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || "User";

    const validation = validateTaskUpdate(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        errors: validation.error,
      });
    }

    const task = await TaskService.updateTask(
      taskId,
      validation.data,
      userId,
      username,
    );

    return res.status(200).json({
      success: true,
      data: task,
    });
  } catch (error) {
    console.error("Update task error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to update task",
    });
  }
};

export const deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const userId = req.user.id;

    await TaskService.deleteTask(taskId, userId);

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    console.error("Delete task error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to delete task",
    });
  }
};

export const addComment = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || "User";

    if (!content || content.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "Comment content is required",
      });
    }

    const task = await TaskService.addComment(
      taskId,
      userId,
      null,
      username,
      content.trim(),
    );

    return res.status(201).json({
      success: true,
      data: task,
    });
  } catch (error) {
    console.error("Add comment error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to add comment",
    });
  }
};

export const getComments = async (req, res) => {
  try {
    const { taskId } = req.params;

    const comments = await TaskService.getComments(taskId);

    return res.status(200).json({
      success: true,
      data: comments,
    });
  } catch (error) {
    console.error("Get comments error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to get comments",
    });
  }
};

export const reorderTasks = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { orderedIds } = req.body;
    const userId = req.user.id;

    if (!orderedIds || !Array.isArray(orderedIds)) {
      return res.status(400).json({
        success: false,
        message: "orderedIds is required and must be an array",
      });
    }

    const tasks = await TaskService.reorderTasks(roomId, orderedIds, userId);

    return res.status(200).json({
      success: true,
      data: tasks,
    });
  } catch (error) {
    console.error("Reorder tasks error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to reorder tasks",
    });
  }
};
