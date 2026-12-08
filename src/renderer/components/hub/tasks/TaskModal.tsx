// src/renderer/components/hub/tasks/TaskModal.tsx

import React, { useState, useCallback, useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { CodeSyncTask, TaskStatus, TaskPriority, TaskFileReference } from '../../../types/task';
import { X, File, FolderOpen } from 'lucide-react';

interface TaskModalProps {
  task?: CodeSyncTask;
  onSave: (
    id: string | undefined,
    data: Omit<CodeSyncTask, 'id' | 'createdAt' | 'updatedAt'>
  ) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  onClose: () => void;
}

const inputStyle: React.CSSProperties = {
  backgroundColor: 'var(--vsc-input-background)',
  color: 'var(--vsc-input-foreground)',
  border: '1px solid var(--vsc-input-border)',
};

// + Dark surface for the modal panel — layered on top of the dark backdrop
const panelStyle: React.CSSProperties = {
  backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
  border: '1px solid var(--vsc-side-bar-border, #3c3c3c)',
  boxShadow: '0 20px 60px rgba(0, 0, 0, 0.6)',
};

const TaskModal: React.FC<TaskModalProps> = ({ task, onSave, onDelete, onClose }) => {
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority || 'medium');
  const [status, setStatus] = useState<TaskStatus>(task?.status || 'todo');
  const [dueDate, setDueDate] = useState(
    task?.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : ''
  );
  const [tags, setTags] = useState<string[]>(task?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [relatedFiles, setRelatedFiles] = useState<TaskFileReference[]>(task?.relatedFiles || []);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPathInput, setShowPathInput] = useState(false);
  const [manualPath, setManualPath] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDeleteConfirm) setShowDeleteConfirm(false);
        else if (showPathInput) setShowPathInput(false);
        else if (!isSaving) onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, showDeleteConfirm, showPathInput, isSaving]);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const handleSubmit = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSaving) return;

    setError(null);
    setIsSaving(true);

    const taskData = {
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      status,
      dueDate: dueDate ? new Date(dueDate).getTime() : undefined,
      tags: tags.length > 0 ? tags : undefined,
      relatedFiles: relatedFiles.length > 0 ? relatedFiles : undefined,
    };

    try {
      await onSave(task?.id, taskData);
    } catch (err) {
      console.error('[TaskModal] Save failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setIsSaving(false);
    }
  }, [title, description, priority, status, dueDate, tags, relatedFiles, task?.id, onSave, isSaving]);

  const handleDelete = useCallback(async () => {
    if (!task || !onDelete || isSaving) return;
    setIsSaving(true);
    try {
      await onDelete(task.id);
      onClose();
    } catch (err) {
      console.error('[TaskModal] Delete failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete task.');
      setIsSaving(false);
    }
  }, [task, onDelete, onClose, isSaving]);

  const handleAddTag = useCallback(() => {
    const trimmed = tagInput.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags(prev => [...prev, trimmed]);
      setTagInput('');
    }
  }, [tagInput, tags]);

  const handleRemoveTag = useCallback((tag: string) => {
    setTags(prev => prev.filter(t => t !== tag));
  }, []);

  const handleAddRelatedFile = useCallback(async () => {
    const api = window.electronAPI;
    if (!api?.openFolderDialog) return;
    const folderPath = await api.openFolderDialog();
    if (!folderPath) return;
    const name = folderPath.split(/[/\\]/).pop() || folderPath;
    setRelatedFiles(prev =>
      prev.some(f => f.path === folderPath) ? prev : [...prev, { path: folderPath, name }]
    );
  }, []);

  const handleManualFileAdd = useCallback(() => {
    const path = manualPath.trim();
    if (!path) return;
    const name = path.split(/[/\\]/).pop() || path;
    setRelatedFiles(prev =>
      prev.some(f => f.path === path) ? prev : [...prev, { path, name }]
    );
    setManualPath('');
    setShowPathInput(false);
  }, [manualPath]);

  const handleRemoveFile = useCallback((path: string) => {
    setRelatedFiles(prev => prev.filter(f => f.path !== path));
  }, []);

  const handleBackdropClick = useCallback(() => {
    if (isSaving || showDeleteConfirm || showPathInput) return;
    onClose();
  }, [isSaving, showDeleteConfirm, showPathInput, onClose]);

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
    // ---- Outer overlay: solid dark, NO blur ----
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.75)' }}
      onClick={handleBackdropClick}
    >
      <div
        className="relative w-[560px] max-h-[90vh] overflow-y-auto rounded-lg"
        style={panelStyle}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--vsc-side-bar-border)]">
          <h3 id="task-modal-title" className="text-sm font-semibold text-primary">
            {task ? 'Edit Task' : 'Create Task'}
          </h3>
          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors disabled:opacity-40"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded text-[11px] bg-red-500/10 text-red-400 border border-red-500/30">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              ref={titleRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter task title..."
              disabled={isSaving}
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors focus:border-blue-500"
              style={inputStyle}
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
              disabled={isSaving}
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors resize-none focus:border-blue-500"
              style={inputStyle}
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
                disabled={isSaving}
                className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors focus:border-blue-500"
                style={inputStyle}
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
                disabled={isSaving}
                className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors focus:border-blue-500"
                style={inputStyle}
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
              disabled={isSaving}
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors focus:border-blue-500"
              style={inputStyle}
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
                disabled={isSaving}
                className="flex-1 rounded px-3 py-1 text-xs outline-none transition-colors focus:border-blue-500"
                style={inputStyle}
              />
              <button
                type="button"
                onClick={handleAddTag}
                disabled={isSaving || !tagInput.trim()}
                className="px-3 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
                      disabled={isSaving}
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

            {!showPathInput ? (
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={handleAddRelatedFile}
                  disabled={isSaving}
                  className="px-3 py-1 rounded text-xs font-medium bg-btn-hover/30 hover:bg-btn-hover/50 text-secondary hover:text-primary transition-colors flex items-center gap-1 disabled:opacity-50"
                >
                  <FolderOpen size={12} />
                  Select Folder
                </button>
                <button
                  type="button"
                  onClick={() => setShowPathInput(true)}
                  disabled={isSaving}
                  className="px-3 py-1 rounded text-xs font-medium bg-btn-hover/30 hover:bg-btn-hover/50 text-secondary hover:text-primary transition-colors flex items-center gap-1 disabled:opacity-50"
                >
                  <File size={12} />
                  Enter Path
                </button>
              </div>
            ) : (
              <div className="flex gap-1">
                <input
                  type="text"
                  value={manualPath}
                  onChange={(e) => setManualPath(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleManualFileAdd();
                    }
                    if (e.key === 'Escape') {
                      setShowPathInput(false);
                      setManualPath('');
                    }
                  }}
                  placeholder="e.g. src/renderer/App.tsx"
                  autoFocus
                  disabled={isSaving}
                  className="flex-1 rounded px-3 py-1 text-xs outline-none transition-colors focus:border-blue-500"
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={handleManualFileAdd}
                  disabled={isSaving || !manualPath.trim()}
                  className="px-3 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPathInput(false);
                    setManualPath('');
                  }}
                  disabled={isSaving}
                  className="px-3 py-1 rounded text-xs text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
                >
                  Cancel
                </button>
              </div>
            )}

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
                    <span className="flex items-center gap-1 truncate">
                      <File size={10} />
                      <span className="truncate">{file.name}</span>
                      {file.startLine && (
                        <span className="text-[8px] text-secondary/40">
                          L{file.startLine}-{file.endLine}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(file.path)}
                      disabled={isSaving}
                      className="hover:text-red-400 transition-colors flex-shrink-0"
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
                  disabled={isSaving}
                  className="px-3 py-1.5 rounded text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                >
                  Delete
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-1.5 rounded text-xs font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!title.trim() || isSaving}
                className="px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-w-[90px]"
              >
                {isSaving ? 'Saving…' : task ? 'Update Task' : 'Create Task'}
              </button>
            </div>
          </div>
        </form>

        {/* Delete Confirmation — solid dark layer */}
        {showDeleteConfirm && (
          <div
            className="absolute inset-0 flex items-center justify-center rounded-lg z-10"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)' }}
            onClick={() => !isSaving && setShowDeleteConfirm(false)}
          >
            <div
              className="p-6 rounded-lg max-w-sm"
              style={{
                backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
                border: '1px solid var(--vsc-side-bar-border, #3c3c3c)',
                boxShadow: '0 12px 40px rgba(0, 0, 0, 0.7)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="text-sm font-semibold text-primary mb-2">Delete Task?</h4>
              <p className="text-xs text-secondary/70 mb-4">
                This task will be permanently removed.
              </p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isSaving}
                  className="px-3 py-1 rounded text-xs text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={isSaving}
                  className="px-3 py-1 rounded text-xs font-medium bg-red-600 hover:bg-red-500 text-white transition-colors disabled:opacity-50 min-w-[70px]"
                >
                  {isSaving ? 'Deleting…' : 'Delete'}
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