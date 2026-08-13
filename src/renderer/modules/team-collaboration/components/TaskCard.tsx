import React, { useState } from "react";
import {
  Calendar,
  User,
  AlertCircle,
  MoreVertical,
  Edit2,
  Trash2,
  Check,
} from "lucide-react";
import { Task } from "../types";
import { useTasks } from "../hooks/useTasks";

interface TaskCardProps {
  task: Task;
  onClick?: () => void;
}

const TaskCard: React.FC<TaskCardProps> = ({ task, onClick }) => {
  const { updateExistingTask, deleteExistingTask } = useTasks();
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical":
        return "text-red-500 bg-red-500/10";
      case "high":
        return "text-orange-500 bg-orange-500/10";
      case "medium":
        return "text-yellow-500 bg-yellow-500/10";
      case "low":
        return "text-green-500 bg-green-500/10";
      default:
        return "text-secondary/30 bg-[#2a2d2e]";
    }
  };

  const getPriorityLabel = (priority: string) => {
    return priority.charAt(0).toUpperCase() + priority.slice(1);
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("text/plain", task.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleUpdate = async () => {
    if (editTitle.trim() && editTitle !== task.title) {
      await updateExistingTask(task.id, { title: editTitle.trim() });
    }
    setIsEditing(false);
  };

  const handleDelete = async () => {
    if (confirm(`Delete task "${task.title}"?`)) {
      await deleteExistingTask(task.id);
    }
  };

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={onClick}
      className="bg-[#1E1E1E] border border-border rounded-lg p-2 cursor-pointer hover:border-primary/30 transition-all duration-200 group"
    >
      <div className="flex items-start justify-between gap-1">
        {isEditing ? (
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onBlur={handleUpdate}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleUpdate();
              if (e.key === "Escape") {
                setEditTitle(task.title);
                setIsEditing(false);
              }
            }}
            className="flex-1 bg-[#252526] border border-primary/30 rounded px-1.5 py-0.5 text-xs text-primary outline-none"
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="text-xs text-primary flex-1 line-clamp-2">
            {task.title}
          </span>
        )}

        <div className="flex items-center gap-0.5 flex-shrink-0">
          <div
            className={`px-1 py-0.5 rounded text-[7px] font-medium ${getPriorityColor(task.priority)}`}
          >
            {getPriorityLabel(task.priority)}
          </div>

          <div className="relative group/actions">
            <button
              onClick={(e) => e.stopPropagation()}
              className="p-0.5 rounded hover:bg-btn-hover transition-colors text-secondary/20 hover:text-secondary"
            >
              <MoreVertical size={12} />
            </button>

            <div className="absolute right-0 top-full mt-0.5 hidden group-hover/actions:block bg-[#252526] border border-border rounded-lg shadow-lg p-0.5 min-w-[100px]">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsEditing(true);
                }}
                className="w-full text-left px-2 py-0.5 text-[9px] text-secondary hover:text-primary hover:bg-btn-hover rounded transition-colors flex items-center gap-1"
              >
                <Edit2 size={10} />
                Edit
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete();
                }}
                className="w-full text-left px-2 py-0.5 text-[9px] text-red-500 hover:bg-red-500/10 rounded transition-colors flex items-center gap-1"
              >
                <Trash2 size={10} />
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-1.5 text-[8px] text-secondary/30">
        {task.assignedName && (
          <span className="flex items-center gap-0.5">
            <User size={10} />
            {task.assignedName}
          </span>
        )}
        {task.dueDate && (
          <span className="flex items-center gap-0.5">
            <Calendar size={10} />
            {new Date(task.dueDate).toLocaleDateString()}
          </span>
        )}
        {task.progress > 0 && task.progress < 100 && (
          <span className="flex items-center gap-0.5 text-primary/50">
            {task.progress}%
          </span>
        )}
        {task.progress === 100 && (
          <span className="flex items-center gap-0.5 text-green-500">
            <Check size={10} />
            Done
          </span>
        )}
      </div>
    </div>
  );
};

export default TaskCard;
