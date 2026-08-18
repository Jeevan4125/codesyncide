// src/renderer/components/hub/tasks/TaskModal.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { CodeSyncTask, TaskStatus, TaskPriority, TaskFileReference } from '../../../types/task';
import { X, File, FolderOpen, Calendar, Tag, AlertCircle } from 'lucide-react';
import { useWorkspaceStore } from '../../../store/workspaceStore';

interface TaskModalProps {
  task?: CodeSyncTask;
  onSave: (id: string | undefined, data: Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

const TaskModal: React.FC<TaskModalProps> = ({ task, onSave, onDelete, onClose }) => {
  const { workspacePath } = useWorkspaceStore();
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority || 'medium');
  const [status, setStatus] = useState<TaskStatus>(task?.status || 'todo');
  const [dueDate, setDueDate] = useState(task?.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : '');
  const [tags, setTags] = useState<string[]>(task?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [relatedFiles, setRelatedFiles] = useState<TaskFileReference[]>(task?.relatedFiles || []);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const taskData = {
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      status,
      dueDate: dueDate ? new Date(dueDate).getTime() : undefined,
      tags: tags.length > 0 ? tags : undefined,
      relatedFiles: relatedFiles.length > 0 ? relatedFiles : undefined,
    };

    onSave(task?.id, taskData);
  }, [title, description, priority, status, dueDate, tags, relatedFiles, task?.id, onSave]);

  const handleDelete = useCallback(() => {
    if (task && onDelete) {
      onDelete(task.id);
      onClose();
    }
  }, [task, onDelete, onClose]);

  const handleAddTag = useCallback(() => {
    const trimmed = tagInput.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setTagInput('');
    }
  }, [tagInput, tags]);

  const handleRemoveTag = useCallback((tag: string) => {
    setTags(tags.filter(t => t !== tag));
  }, [tags]);

  // Use openFolderDialog to select a folder/file
  const handleAddRelatedFile = useCallback(async () => {
    const api = window.electronAPI;
    if (!api) return;

    const folderPath = await api.openFolderDialog?.();
    if (!folderPath) return;

    const name = folderPath.split(/[/\\]/).pop() || folderPath;
    const newFile: TaskFileReference = { path: folderPath, name };

    if (!relatedFiles.some(f => f.path === folderPath)) {
      setRelatedFiles([...relatedFiles, newFile]);
    }
  }, [relatedFiles]);

  // Add a file by typing the path manually
  const handleManualFileAdd = useCallback(() => {
    const path = prompt('Enter file path:');
    if (!path) return;

    const name = path.split(/[/\\]/).pop() || path;
    const newFile: TaskFileReference = { path, name };

    if (!relatedFiles.some(f => f.path === path)) {
      setRelatedFiles([...relatedFiles, newFile]);
    }
  }, [relatedFiles]);

  const handleRemoveFile = useCallback((path: string) => {
    setRelatedFiles(relatedFiles.filter(f => f.path !== path));
  }, [relatedFiles]);

  const priorities: { value: TaskPriority; label: string; icon: string }[] = [
    { value: 'critical', label: 'Critical', icon: '🚨' },
    { value: 'high', label: 'High', icon: '🔴' },
    { value: 'medium', label: 'Medium', icon: '🟡' },
    { value: 'low', label: 'Low', icon: '🟢' },
  ];

  const statuses: { value: TaskStatus; label: string }[] = [
    { value: 'todo', label: 'TODO' },
    { value: 'in-progress', label: 'IN PROGRESS' },
    { value: 'done', label: 'DONE' },
  ];

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={onClose}
    >
      <div
        className="relative w-[560px] max-h-[90vh] overflow-y-auto rounded-lg shadow-2xl"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background)',
          border: '1px solid var(--vsc-side-bar-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--vsc-side-bar-border)]">
          <h3 className="text-sm font-semibold text-primary">
            {task ? 'Edit Task' : 'Create Task'}
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Title */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter task title..."
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors"
              style={{
                backgroundColor: 'var(--vsc-input-background)',
                color: 'var(--vsc-input-foreground)',
                border: '1px solid var(--vsc-input-border)',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border)'}
              autoFocus
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter task description..."
              rows={3}
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors resize-none"
              style={{
                backgroundColor: 'var(--vsc-input-background)',
                color: 'var(--vsc-input-foreground)',
                border: '1px solid var(--vsc-input-border)',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border)'}
            />
          </div>

          {/* Priority & Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--vsc-input-background)',
                  color: 'var(--vsc-input-foreground)',
                  border: '1px solid var(--vsc-input-border)',
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'}
                onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border)'}
              >
                {priorities.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.icon} {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--vsc-input-background)',
                  color: 'var(--vsc-input-foreground)',
                  border: '1px solid var(--vsc-input-border)',
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'}
                onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border)'}
              >
                {statuses.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Due Date */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors"
              style={{
                backgroundColor: 'var(--vsc-input-background)',
                color: 'var(--vsc-input-foreground)',
                border: '1px solid var(--vsc-input-border)',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border)'}
            />
          </div>

          {/* Tags */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Tags
            </label>
            <div className="flex gap-1">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add tag..."
                className="flex-1 rounded px-3 py-1 text-xs outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--vsc-input-background)',
                  color: 'var(--vsc-input-foreground)',
                  border: '1px solid var(--vsc-input-border)',
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder)'}
                onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border)'}
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="px-3 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
              >
                Add
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[8px] px-1.5 py-0.5 rounded flex items-center gap-0.5"
                    style={{
                      backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                      color: 'var(--vsc-descriptionForeground)',
                      border: '1px solid var(--vsc-side-bar-border)',
                    }}
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-red-400 transition-colors"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Related Files */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Related Files
            </label>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={handleAddRelatedFile}
                className="px-3 py-1 rounded text-xs font-medium bg-btn-hover/30 hover:bg-btn-hover/50 text-secondary hover:text-primary transition-colors flex items-center gap-1"
              >
                <FolderOpen size={12} />
                Select Folder
              </button>
              <button
                type="button"
                onClick={handleManualFileAdd}
                className="px-3 py-1 rounded text-xs font-medium bg-btn-hover/30 hover:bg-btn-hover/50 text-secondary hover:text-primary transition-colors flex items-center gap-1"
              >
                <File size={12} />
                Enter Path
              </button>
            </div>
            {relatedFiles.length > 0 && (
              <div className="mt-1.5 space-y-0.5">
                {relatedFiles.map((file) => (
                  <div
                    key={file.path}
                    className="flex items-center justify-between px-2 py-0.5 rounded text-[10px]"
                    style={{
                      backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                      color: 'var(--vsc-descriptionForeground)',
                    }}
                  >
                    <span className="flex items-center gap-1">
                      <File size={10} />
                      {file.name}
                      {file.startLine && (
                        <span className="text-[8px] text-secondary/40">
                          L{file.startLine}-{file.endLine}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(file.path)}
                      className="hover:text-red-400 transition-colors"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--vsc-side-bar-border)]">
            <div>
              {task && onDelete && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-3 py-1.5 rounded text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  Delete
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded text-xs font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!title.trim()}
                className="px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {task ? 'Update Task' : 'Create Task'}
              </button>
            </div>
          </div>
        </form>

        {/* Delete Confirmation */}
        {showDeleteConfirm && (
          <div
            className="absolute inset-0 flex items-center justify-center rounded-lg"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.7)' }}
          >
            <div
              className="p-6 rounded-lg max-w-sm"
              style={{
                backgroundColor: 'var(--vsc-sideBar-background)',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <h4 className="text-sm font-semibold text-primary mb-2">Delete Task?</h4>
              <p className="text-xs text-secondary/70 mb-4">
                This task will be permanently removed.
              </p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1 rounded text-xs text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  className="px-3 py-1 rounded text-xs font-medium bg-red-600 hover:bg-red-500 text-white transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskModal;