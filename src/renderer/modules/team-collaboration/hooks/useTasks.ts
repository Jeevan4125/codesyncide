import { useState, useCallback } from "react";
import { useCollaboration } from "../context/CollaborationContext";
import { CreateTaskData, UpdateTaskData, Task } from "../types";

export const useTasks = () => {
  const {
    tasks,
    createTask,
    updateTask,
    deleteTask,
    moveTask,
    addTaskComment,
    fetchTasks,
  } = useCollaboration();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createNewTask = useCallback(
    async (data: CreateTaskData): Promise<Task> => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await createTask(data);
        return result;
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [createTask],
  );

  const updateExistingTask = useCallback(
    async (taskId: string, data: UpdateTaskData): Promise<Task> => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await updateTask(taskId, data);
        return result;
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [updateTask],
  );

  const deleteExistingTask = useCallback(
    async (taskId: string): Promise<void> => {
      setIsLoading(true);
      setError(null);
      try {
        await deleteTask(taskId);
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [deleteTask],
  );

  const moveTaskToStatus = useCallback(
    async (taskId: string, targetStatus: string): Promise<void> => {
      setIsLoading(true);
      setError(null);
      try {
        await moveTask(taskId, targetStatus);
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [moveTask],
  );

  const addCommentToTask = useCallback(
    async (taskId: string, content: string): Promise<void> => {
      setIsLoading(true);
      setError(null);
      try {
        await addTaskComment(taskId, content);
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [addTaskComment],
  );

  const refreshTasks = useCallback(
    async (status?: string): Promise<void> => {
      setIsLoading(true);
      setError(null);
      try {
        await fetchTasks(status);
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [fetchTasks],
  );

  const getTasksByStatus = useCallback(
    (status: Task["status"]): Task[] => {
      return tasks.filter((task) => task.status === status);
    },
    [tasks],
  );

  const getTasksByPriority = useCallback(
    (priority: Task["priority"]): Task[] => {
      return tasks.filter((task) => task.priority === priority);
    },
    [tasks],
  );

  const getTasksAssignedTo = useCallback(
    (userId: number): Task[] => {
      return tasks.filter((task) => task.assignedUserId === userId);
    },
    [tasks],
  );

  const getTaskStats = useCallback(() => {
    const todo = tasks.filter((t) => t.status === "todo").length;
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const review = tasks.filter((t) => t.status === "review").length;
    const completed = tasks.filter((t) => t.status === "completed").length;
    const total = tasks.length;

    return { todo, inProgress, review, completed, total };
  }, [tasks]);

  return {
    tasks,
    isLoading,
    error,
    createNewTask,
    updateExistingTask,
    deleteExistingTask,
    moveTaskToStatus,
    addCommentToTask,
    refreshTasks,
    getTasksByStatus,
    getTasksByPriority,
    getTasksAssignedTo,
    getTaskStats,
  };
};
