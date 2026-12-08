// src/renderer/components/hub/snapshots/CreateSnapshotModal.tsx

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { useTaskStore } from '../../../store/taskStore';
import { X, Plus, Tag as TagIcon } from 'lucide-react';

interface CreateSnapshotModalProps {
  onSave: (data: {
    name: string;
    description?: string;
    tags?: string[];
    taskIds?: string[];
    includeEditorState?: boolean;
  }) => void;
  onClose: () => void;
  suggestedNames: string[];
}

const CreateSnapshotModal: React.FC<CreateSnapshotModalProps> = ({
  onSave,
  onClose,
  suggestedNames,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [taskIds, setTaskIds] = useState<string[]>([]);
  const [includeEditorState, setIncludeEditorState] = useState(false);
  const [selectedSuggestion, setSelectedSuggestion] = useState<string | null>(null);
  const { tasks } = useTaskStore();
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-focus the input when modal opens
  useEffect(() => {
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 100);
  }, []);

  const handleSubmit = useCallback((e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      // Show error if name is empty
      alert('Please enter a snapshot name');
      return;
    }

    onSave({
      name: name.trim(),
      description: description.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
      taskIds: taskIds.length > 0 ? taskIds : undefined,
      includeEditorState,
    });
  }, [name, description, tags, taskIds, includeEditorState, onSave]);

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

  const handleSelectSuggestion = useCallback((suggestion: string) => {
    setName(suggestion);
    setSelectedSuggestion(suggestion);
  }, []);

  const handleToggleTask = useCallback((taskId: string) => {
    setTaskIds(prev =>
      prev.includes(taskId)
        ? prev.filter(id => id !== taskId)
        : [...prev, taskId]
    );
  }, []);

  const availableTasks = useMemo(() => {
    return tasks.filter(t => t.status !== 'done');
  }, [tasks]);

  // Handle Enter key to submit
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      handleSubmit(e as any);
    }
  }, [handleSubmit]);

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={onClose}
    >
      <div
        className="relative w-[560px] max-h-[90vh] overflow-y-auto rounded-xl shadow-2xl"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
          border: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
          boxShadow: '0 24px 80px rgba(0, 0, 0, 0.6)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: 'var(--vsc-side-bar-border, #2d2d2d)' }}>
          <h3 className="text-sm font-semibold text-primary">Create Snapshot</h3>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Name */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Snapshot Name <span className="text-red-500">*</span>
            </label>
            <input
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter snapshot name..."
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors"
              style={{
                backgroundColor: 'var(--vsc-input-background, #2d2d2d)',
                color: 'var(--vsc-input-foreground, #cccccc)',
                border: '1px solid var(--vsc-input-border, #3d3d3d)',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder, #007acc)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border, #3d3d3d)'}
            />
          </div>

          {/* Suggestions */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Suggestions
            </label>
            <div className="flex flex-wrap gap-1">
              {suggestedNames.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => handleSelectSuggestion(suggestion)}
                  className={`px-2 py-0.5 rounded text-[9px] transition-colors ${
                    selectedSuggestion === suggestion
                      ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                      : 'bg-btn-hover/30 text-secondary/60 hover:bg-btn-hover/50 hover:text-secondary'
                  }`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter snapshot description..."
              rows={2}
              className="w-full rounded px-3 py-1.5 text-xs outline-none transition-colors resize-none"
              style={{
                backgroundColor: 'var(--vsc-input-background, #2d2d2d)',
                color: 'var(--vsc-input-foreground, #cccccc)',
                border: '1px solid var(--vsc-input-border, #3d3d3d)',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder, #007acc)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border, #3d3d3d)'}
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
                  backgroundColor: 'var(--vsc-input-background, #2d2d2d)',
                  color: 'var(--vsc-input-foreground, #cccccc)',
                  border: '1px solid var(--vsc-input-border, #3d3d3d)',
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = 'var(--vsc-focusBorder, #007acc)'}
                onBlur={(e) => e.currentTarget.style.borderColor = 'var(--vsc-input-border, #3d3d3d)'}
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
                      backgroundColor: 'var(--vsc-toolbar-hoverBackground, #2d2d2d)',
                      color: 'var(--vsc-descriptionForeground, #8a8a8a)',
                      border: '1px solid var(--vsc-side-bar-border, #3d3d3d)',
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

          {/* Include options */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
              Include
            </label>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs text-secondary/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={true}
                  disabled
                  className="accent-blue-500"
                />
                Project files
              </label>
              <label className="flex items-center gap-2 text-xs text-secondary/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={true}
                  disabled
                  className="accent-blue-500"
                />
                Task state
              </label>
              <label className="flex items-center gap-2 text-xs text-secondary/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeEditorState}
                  onChange={(e) => setIncludeEditorState(e.target.checked)}
                  className="accent-blue-500"
                />
                Workspace/editor state
              </label>
            </div>
          </div>

          {/* Related Tasks */}
          {availableTasks.length > 0 && (
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-secondary/60 block mb-1">
                Related Tasks
              </label>
              <div className="space-y-0.5 max-h-[100px] overflow-y-auto">
                {availableTasks.map((task) => (
                  <label
                    key={task.id}
                    className="flex items-center gap-2 px-2 py-0.5 rounded text-xs cursor-pointer hover:bg-btn-hover/20 transition-colors"
                    style={{
                      backgroundColor: taskIds.includes(task.id)
                        ? 'var(--vsc-toolbar-hoverBackground, #2d2d2d)'
                        : 'transparent',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={taskIds.includes(task.id)}
                      onChange={() => handleToggleTask(task.id)}
                      className="accent-blue-500"
                    />
                    <span className="text-secondary/70">{task.title}</span>
                    <span className="text-[8px] text-secondary/40 ml-auto">
                      {task.status === 'todo' ? 'TODO' : 'IN PROGRESS'}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t" style={{ borderColor: 'var(--vsc-side-bar-border, #2d2d2d)' }}>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded text-xs font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Create Snapshot
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateSnapshotModal;