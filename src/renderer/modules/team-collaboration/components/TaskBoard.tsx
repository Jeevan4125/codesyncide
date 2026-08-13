import React, { useState } from "react";
import { Plus, MoreVertical, Clock, User, AlertCircle } from "lucide-react";
import { useTasks } from "../hooks/useTasks";
import { useCollaboration } from "../context/CollaborationContext";
import { Task } from "../types";
import TaskCard from "./TaskCard";

interface TaskColumnProps {
  title: string;
  status: string;
  tasks: Task[];
  color: string;
  onTaskDrop: (taskId: string, status: string) => void;
  onTaskClick: (task: Task) => void;
}

const TaskColumn: React.FC<TaskColumnProps> = ({
  title,
  status,
  tasks,
  color,
  onTaskDrop,
  onTaskClick,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const taskId = e.dataTransfer.getData("text/plain");
    if (taskId) {
      onTaskDrop(taskId, status);
    }
  };

  return (
    <div
      className={`flex-1 min-w-[180px] bg-[#252526] rounded-lg p-2 ${isDragOver ? "ring-1 ring-primary" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <div className={`w-2 h-2 rounded-full ${color}`} />
          <span className="text-[10px] font-medium text-secondary/70 uppercase tracking-wider">
            {title}
          </span>
          <span className="text-[8px] text-secondary/30 bg-[#2a2d2e] px-1.5 py-0.5 rounded">
            {tasks.length}
          </span>
        </div>
      </div>

      <div className="space-y-1.5 min-h-[60px]">
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            onClick={() => onTaskClick(task)}
          />
        ))}
      </div>
    </div>
  );
};

const TaskBoard: React.FC = () => {
  const { tasks, moveTaskToStatus, createNewTask } = useTasks();
  const { participants } = useCollaboration();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const columns = [
    { title: "To Do", status: "todo", color: "bg-gray-500" },
    { title: "In Progress", status: "in_progress", color: "bg-blue-500" },
    { title: "Review", status: "review", color: "bg-yellow-500" },
    { title: "Completed", status: "completed", color: "bg-green-500" },
  ];

  const getTasksByStatus = (status: string) => {
    return tasks.filter((task) => task.status === status);
  };

  const handleTaskDrop = (taskId: string, status: string) => {
    moveTaskToStatus(taskId, status);
  };

  const handleCreateTask = async () => {
    if (!newTaskTitle.trim()) return;
    await createNewTask({ title: newTaskTitle.trim() });
    setNewTaskTitle("");
    setShowCreateForm(false);
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium text-secondary/70 uppercase tracking-wider">
            Task Board
          </span>
          <button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 hover:bg-primary/20 text-primary text-[9px] transition-colors"
          >
            <Plus size={12} />
            Add Task
          </button>
        </div>
      </div>

      {/* Create Task Form */}
      {showCreateForm && (
        <div className="px-3 py-2 border-b border-border flex-shrink-0 bg-[#252526]">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Task title..."
              className="flex-1 bg-[#1E1E1E] border border-border rounded-lg px-2 py-1 text-xs text-primary placeholder-secondary/40 outline-none focus:border-primary/50"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateTask();
                if (e.key === "Escape") setShowCreateForm(false);
              }}
            />
            <button
              onClick={handleCreateTask}
              className="px-3 py-1 rounded-lg bg-primary/20 hover:bg-primary/30 text-primary text-[10px] font-medium transition-colors"
            >
              Add
            </button>
            <button
              onClick={() => setShowCreateForm(false)}
              className="px-2 py-1 rounded-lg text-secondary/40 hover:text-secondary text-[10px] transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Board */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-2 gap-2 flex">
        {columns.map((column) => (
          <TaskColumn
            key={column.status}
            title={column.title}
            status={column.status}
            tasks={getTasksByStatus(column.status)}
            color={column.color}
            onTaskDrop={handleTaskDrop}
            onTaskClick={(task) => {}}
          />
        ))}
      </div>
    </div>
  );
};

export default TaskBoard;
