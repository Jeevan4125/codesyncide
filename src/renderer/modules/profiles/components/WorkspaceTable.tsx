import React, { useState } from "react";
import { Plus, Trash2, FolderOpen, Globe2 } from "lucide-react";
import type { ProfileWorkspaceEntry, WorkspaceHost } from "../types";

interface WorkspaceTableProps {
  workspaces: ProfileWorkspaceEntry[];
  onAdd: (entry: { host: WorkspaceHost; path: string }) => void;
  onRemove: (workspaceId: string) => void;
}

const WorkspaceTable: React.FC<WorkspaceTableProps> = ({
  workspaces,
  onAdd,
  onRemove,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [draftPath, setDraftPath] = useState("");
  const [draftHost, setDraftHost] = useState<WorkspaceHost>("Local");

  const handleConfirmAdd = () => {
    if (!draftPath.trim()) {
      setIsAdding(false);
      return;
    }
    onAdd({ host: draftHost, path: draftPath.trim() });
    setDraftPath("");
    setDraftHost("Local");
    setIsAdding(false);
  };

  return (
    <div
      className="rounded overflow-hidden"
      style={{ border: "1px solid var(--vsc-side-bar-border)" }}
    >
      <table className="w-full text-[11px]">
        <thead>
          <tr
            className="text-secondary/60 text-left"
            style={{ background: "var(--vsc-side-bar-section-header-background)" }}
          >
            <th className="px-2.5 py-1.5 font-medium w-[90px]">Host</th>
            <th className="px-2.5 py-1.5 font-medium">Path</th>
            <th className="px-2.5 py-1.5 font-medium w-[40px]" />
          </tr>
        </thead>
        <tbody>
          {workspaces.length === 0 && !isAdding && (
            <tr>
              <td
                colSpan={3}
                className="px-2.5 py-3 text-center text-secondary/40"
              >
                No workspaces added yet.
              </td>
            </tr>
          )}
          {workspaces.map((entry) => (
            <tr
              key={entry.id}
              className="hover:bg-btn-hover/40 group"
              style={{ borderTop: "1px solid var(--vsc-side-bar-border)" }}
            >
              <td className="px-2.5 py-1.5 text-secondary flex items-center gap-1.5">
                {entry.host === "Local" ? (
                  <FolderOpen size={11} className="text-blue-400" />
                ) : (
                  <Globe2 size={11} className="text-green-400" />
                )}
                {entry.host}
              </td>
              <td className="px-2.5 py-1.5 text-primary font-mono">
                {entry.path}
              </td>
              <td className="px-2.5 py-1.5 text-right">
                <button
                  onClick={() => onRemove(entry.id)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-500/10 text-secondary/50 hover:text-red-400 transition-opacity"
                  title="Remove Workspace"
                >
                  <Trash2 size={11} />
                </button>
              </td>
            </tr>
          ))}
          {isAdding && (
            <tr
              className="bg-btn-hover/30"
              style={{ borderTop: "1px solid var(--vsc-side-bar-border)" }}
            >
              <td className="px-2.5 py-1.5">
                <select
                  value={draftHost}
                  onChange={(e) =>
                    setDraftHost(e.target.value as WorkspaceHost)
                  }
                  className="text-[10px] text-primary rounded px-1 py-0.5 outline-none"
                  style={{
                    background: "var(--vsc-input-background, var(--vsc-side-bar-section-header-background))",
                    border: "1px solid var(--vsc-side-bar-border)",
                  }}
                >
                  <option value="Local">Local</option>
                  <option value="Remote">Remote</option>
                </select>
              </td>
              <td className="px-2.5 py-1.5">
                <input
                  autoFocus
                  value={draftPath}
                  onChange={(e) => setDraftPath(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleConfirmAdd();
                    if (e.key === "Escape") setIsAdding(false);
                  }}
                  placeholder="C:\Projects\MyApp or SSH Workspace"
                  className="w-full text-[10px] text-primary rounded px-1.5 py-0.5 outline-none focus:ring-1 focus:ring-primary/40"
                  style={{
                    background: "var(--vsc-input-background, var(--vsc-side-bar-section-header-background))",
                    border: "1px solid var(--vsc-side-bar-border)",
                  }}
                />
              </td>
              <td className="px-2.5 py-1.5 text-right">
                <button
                  onClick={handleConfirmAdd}
                  className="text-[10px] text-primary hover:underline"
                >
                  Add
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <button
        onClick={() => setIsAdding(true)}
        className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-secondary hover:bg-btn-hover hover:text-primary transition-colors duration-100"
        style={{ borderTop: "1px solid var(--vsc-side-bar-border)" }}
      >
        <Plus size={11} />
        Add Workspace
      </button>
    </div>
  );
};

export default WorkspaceTable;