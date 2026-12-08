// src/renderer/components/ide/Sidebar.tsx

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import type * as monacoEditor from "monaco-editor";
import {
  FolderTree,
  Search,
  GitBranch,
  Link,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  Sparkles,
  MoreHorizontal,
  Smartphone,
  Cable,
  Phone,
  MoreVertical,
  Crown,
  Blocks,
  Shield,
  User,
  Circle,
  Copy,
  FileCode2,
  FilePlus2,
  Folder,
  FolderPlus,
  Home,
  History,
  Star,
  Mail,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
  Terminal,
  type LucideIcon,
  // ===== NEW: Hub icon =====
  Zap,
} from "lucide-react";
import FileExplorer, { FileItem, type OpenEditorTab } from "./FileExplorer";
import ContextMenu, { type ContextMenuItem } from "./ContextMenu";
import InputModal from "./InputModal";
import ConfirmDialog from "./ConfirmDialog";
import SearchPanel from "./SearchPanel";
import { useAuth } from "../AuthContext";
import { useNavigate } from "react-router-dom";
import { useCollaboration } from "../../modules/team-collaboration";
import type { ActiveFileInfo } from "./Outline";
import BreakpointManager, { Breakpoint } from "./BreakpointManager";
import SourceControlPanel from "./SourceControlPanel";
import GitHubIntegrationPanel from "./GitHubIntegrationPanel";
import { useWorkspaceStore } from "../../store/workspaceStore";
import { useGitStore } from "../../store/gitStore";
import MemberProfilePopover from "../../modules/team-collaboration/components/MemberProfilePopover";
import RoomCallControl from "../../modules/team-collaboration/components/RoomCallControl";
import ActivityTimeline from "../../modules/team-collaboration/components/ActivityTimeline";
import { collaborationApi } from "../../modules/team-collaboration/services/collaborationApi";
import {
  MAX_SHARED_FILE_BYTES,
  MAX_SHARED_PROJECT_BYTES,
} from "../../modules/team-collaboration/services/sharedWorkspaceLimits";
import { socketService } from "../../modules/team-collaboration/services/socketService";
import type { Participant, SharedFileEntry } from "../../modules/team-collaboration/types";
import type { Room } from "../../modules/team-collaboration/types";
import CreateRoomModal from "../../modules/team-collaboration/components/CreateRoomModal";
import JoinRoomModal from "../../modules/team-collaboration/components/JoinRoomModal";
import { useNotificationStore } from "../../store/notificationStore";
import { getNotificationRecipientKey } from "../../types/notification";
import { EditorTabManager } from "./EditorManager/EditorTabManager";

// ===== NEW: Export SidebarTab with "hub" =====
export type SidebarTab =
  | "explorer"
  | "search"
  | "source"
  | "run"
  | "collaboration"
  | "settings"
  | "hub";

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onToggleAI?: () => void;
  isCollaborationPaused?: boolean;
  isGitDisabled?: boolean;
  isAIOpen?: boolean;
  onOpenAndroidEmulator?: () => void;
  onOpenPhysicalDeviceMirroring?: () => void;
  fileTree?: FileItem[];
  workspaceRootPath?: string | null;
  rootFolderName?: string | null;
  selectedFileId?: string;
  onFileSelect?: (file: FileItem) => void;
  onFileCreate?: (parentId: string, name: string) => void;
  onFolderCreate?: (parentId: string, name: string) => void;
  onFileDelete?: (fileId: string) => void;
  onFileRename?: (fileId: string, newName: string) => void;
  onFileDuplicate?: (fileId: string) => void;
  onFileCopy?: (fileId: string) => void;
  onExplorerClick?: () => void;
  onFileCut?: (fileId: string) => void;
  onFilePaste?: (targetFolderId: string) => void;
  onFileMove?: (sourceId: string, targetFolderId: string) => void;
  onRevealInExplorer?: (fileId: string) => void;
  onOpenWithDefaultApp?: (fileId: string) => void;
  onOpenInTerminal?: (fileId: string) => void;
  onCopyPath?: (fileId: string) => void;
  onCopyRelativePath?: (fileId: string) => void;
  onRunFile?: (fileId: string) => void;
  onAddToChat?: (fileId: string) => void;
  onFindReferences?: (fileId: string) => void;
  hasClipboardItem?: boolean;
  onOpenFolder?: () => void;
  onCloneRepository?: (repoUrl?: string) => void;
  triggerNewFile?: number;
  triggerNewFolder?: number;
  expandedFolders?: Set<string>;
  onToggleFolder?: (folderId: string) => void;
  onCollaborationClick?: () => void;
  onTabChange?: (tab: SidebarTab) => void;
  onLeaveRoom?: () => void;
  onOpenManageMenu?: (anchor: { x: number; y: number }) => void;
  onOpenExtensions?: () => void;

  // Search-related props
  onSearchFileSelect?: (path: string) => void;
  searchFiles?: Array<{ id: string; name: string; path: string; type: "file" | "folder" }>;
  searchFileTree?: any[];
  onSearchClose?: () => void;
  onSearch?: (term: string) => void;
  isSearchOpen?: boolean;
  fileContent?: Record<string, string>;
  onReplace?: (searchTerm: string, replaceTerm: string, filePaths: string[]) => void;
  onToggleSearchPanel?: (open: boolean, showReplace?: boolean) => void;

  // Run & Debug related props
  onRunAndDebug?: () => void;
  onSelectDebugger?: (debuggerId: string) => void;
  onJsDebugTerminal?: () => void;
  onDebugUrl?: (url: string) => void;
  onCreateLaunchJson?: () => void;

  // Open New Search Editor
  onOpenNewSearchEditor?: () => void;

  // ===== Outline + Timeline props =====
  activeFileInfo?: ActiveFileInfo | null;
  activeEditor?: monacoEditor.editor.IStandaloneCodeEditor | null;
  activeMonaco?: typeof monacoEditor | null;

  // ===== Timeline diff / open-file props =====
  onOpenDiff?: (filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => void;
  onOpenFile?: (filePath: string) => void;
  onOpenSharedFile?: (filePath: string) => void;
  activeSharedFilePath?: string | null;
  registerSaveRecorder?: (recordSave: (filePath: string, newContent: string) => void) => void;

  /** NEW: ids of files with unsaved changes, passed through to FileExplorer's unsaved-dot indicator. */
  unsavedFileIds?: Set<string>;

  /** NEW: currently open editor tabs, rendered as a VS Code-style "Open Editors" section in the Explorer. */
  openTabs?: OpenEditorTab[];
  /** NEW: called when the user closes a tab from the "Open Editors" list. */
  onCloseTab?: (fileId: string) => void;

  // ===== NEW: Developer Hub content =====
  hubContent?: React.ReactNode;
}

interface TabDef {
  id: SidebarTab;
  icon: LucideIcon;
  label: string;
  tooltip: string;
}

interface SharedTreeNode {
  path: string;
  name: string;
  type: "file" | "folder";
  children: SharedTreeNode[];
}

const getSharedWorkspaceErrorMessage = (error: unknown, fallback: string) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null &&
    "data" in error.response &&
    typeof error.response.data === "object" &&
    error.response.data !== null &&
    "message" in error.response.data &&
    typeof error.response.data.message === "string"
  ) {
    return error.response.data.message;
  }
  return error instanceof Error ? error.message : fallback;
};

const buildSharedTree = (entries: SharedFileEntry[]): SharedTreeNode[] => {
  const roots: SharedTreeNode[] = [];
  const byPath = new Map<string, SharedTreeNode>();
  const sortedEntries = [...entries].sort((a, b) => a.path.localeCompare(b.path));

  for (const entry of sortedEntries) {
    const segments = entry.path.split("/");
    let parentPath = "";
    let siblings = roots;
    for (let index = 0; index < segments.length; index += 1) {
      const name = segments[index];
      const path = parentPath ? `${parentPath}/${name}` : name;
      let node = byPath.get(path);
      if (!node) {
        node = {
          path,
          name,
          type: index === segments.length - 1 ? entry.type : "folder",
          children: [],
        };
        byPath.set(path, node);
        siblings.push(node);
      } else if (index === segments.length - 1) {
        node.type = entry.type;
      }
      parentPath = path;
      siblings = node.children;
    }
  }
  return roots;
};

// ===== NEW: Add "hub" to default tab order =====
const DEFAULT_TAB_ORDER: SidebarTab[] = ["explorer", "search", "source", "run", "collaboration", "hub"];
const TAB_ORDER_STORAGE_KEY = "sidebar.tabOrder";

const panelContainerStyle: React.CSSProperties = {
  height: "calc(100% - 8px)",
  minHeight: 0,
  maxHeight: "calc(100% - 8px)",
  backgroundColor: "var(--vsc-side-bar-background)",
  color: "var(--vsc-foreground)",
  borderRadius: "8px",
  border: "1px solid var(--vsc-side-bar-border)",
  overflow: "hidden",
  boxShadow: "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)",
  margin: "4px 0 4px 4px",
  flexShrink: 0,
};

const panelHeaderStyle: React.CSSProperties = {
  borderBottom: "1px solid var(--vsc-side-bar-border)",
  backgroundColor: "var(--vsc-side-bar-background)",
};

const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onToggle,
  onExplorerClick,
  onToggleAI,
  isCollaborationPaused = false,
  isGitDisabled = false,
  isAIOpen = false,
  onOpenAndroidEmulator,
  onOpenPhysicalDeviceMirroring,
  fileTree = [],
  workspaceRootPath = null,
  rootFolderName = null,
  selectedFileId,
  onFileSelect,
  onFileCreate,
  onFolderCreate,
  onFileDelete,
  onFileRename,
  onFileDuplicate,
  onFileCopy,
  onFileCut,
  onFilePaste,
  onFileMove,
  onRevealInExplorer,
  onOpenWithDefaultApp,
  onOpenInTerminal,
  onCopyPath,
  onCopyRelativePath,
  onRunFile,
  onAddToChat,
  onFindReferences,
  hasClipboardItem,
  onOpenFolder,
  onCloneRepository,
  triggerNewFile,
  triggerNewFolder,
  expandedFolders,
  onToggleFolder,
  onCollaborationClick,
  onTabChange,
  onLeaveRoom,
  onOpenManageMenu,
  onOpenExtensions,

  // Search props
  onSearchFileSelect,
  searchFiles = [],
  searchFileTree = [],
  onSearchClose,
  onSearch,
  isSearchOpen = true,
  fileContent = {},
  onReplace,
  onToggleSearchPanel,

  // Run & Debug props
  onRunAndDebug,
  onSelectDebugger,
  onJsDebugTerminal,
  onDebugUrl,
  onCreateLaunchJson,

  // Open New Search Editor
  onOpenNewSearchEditor,

  // ===== Outline + Timeline props =====
  activeFileInfo,
  activeEditor,
  activeMonaco,

  // ===== Timeline diff / open-file props =====
  onOpenDiff,
  onOpenFile,
  onOpenSharedFile,
  activeSharedFilePath = null,
  registerSaveRecorder,

  // ===== Unsaved-dot indicator prop =====
  unsavedFileIds,

  // ===== Open Editors prop =====
  openTabs,
  onCloseTab,

  // ===== NEW: Hub content =====
  hubContent,
}) => {
  const { user, isGuest, guestId, logout } = useAuth();
  const workspacePath = useWorkspaceStore((state) => state.workspacePath);
  const gitChangeCount = useGitStore((state) => state.status?.changesCount || 0);
  const aiToolsMenuItems: ContextMenuItem[] = [
    {
      id: "android-emulator",
      label: "Android Emulator",
      icon: <Smartphone size={14} />,
      onClick: () => onOpenAndroidEmulator?.(),
    },
    {
      id: "physical-device-mirroring",
      label: "Physical Device Mirroring",
      icon: <Cable size={14} />,
      onClick: () => onOpenPhysicalDeviceMirroring?.(),
    },
  ];
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<SidebarTab>("explorer");
  const [isExtensionsActive, setIsExtensionsActive] = useState(() =>
    EditorTabManager.isEditorActive("extensions"),
  );
  const [aiToolsMenuAnchor, setAiToolsMenuAnchor] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return EditorTabManager.subscribeActive((pageId) => {
      setIsExtensionsActive(pageId === "extensions");
    });
  }, []);
  const {
    isInRoom,
    participants,
    room,
    joinRoom,
    leaveRoom,
    updateParticipantRole,
    removeParticipant,
  } = useCollaboration();
  const collaborationRoomId = room?.id;
  const [isCollaborationActionsOpen, setIsCollaborationActionsOpen] = useState(false);
  const collaborationActionsRef = useRef<HTMLDivElement>(null);
  const [roomListRefreshVersion, setRoomListRefreshVersion] = useState(0);
  const [loadedCollaborationStorageKey, setLoadedCollaborationStorageKey] =
    useState<string | null>(null);
  const loadSharedFiles = useCallback(async () => {
    if (!collaborationRoomId) {
      setSharedFiles([]);
      return;
    }
    setSharedFilesLoading(true);
    setSharedFilesError(null);
    try {
      const response = await collaborationApi.getSharedFiles(collaborationRoomId);
      if (!response.success) throw new Error("Could not load the shared project");
      setSharedFiles(response.data);
      setExpandedSharedPaths((current) => {
        const next = new Set(current);
        response.data
          .filter((entry) => entry.type === "folder" && !entry.path.includes("/"))
          .forEach((entry) => next.add(entry.path));
        return next;
      });
    } catch (error) {
      setSharedFilesError(getSharedWorkspaceErrorMessage(error, "Could not load the shared project"));
    } finally {
      setSharedFilesLoading(false);
    }
  }, [collaborationRoomId]);

  useEffect(() => {
    if (isInRoom && collaborationRoomId) void loadSharedFiles();
    else setSharedFiles([]);
  }, [collaborationRoomId, isInRoom, loadSharedFiles]);

  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket || !collaborationRoomId) return;
    const onSharedFilesChanged = (event: { roomId: string }) => {
      if (event.roomId === collaborationRoomId) void loadSharedFiles();
    };
    socket.on("shared-files:changed", onSharedFilesChanged);
    return () => {
      socket.off("shared-files:changed", onSharedFilesChanged);
    };
  }, [collaborationRoomId, loadSharedFiles]);

  const collaborationStorageKey = `codesync-collaboration:${isGuest ? guestId || "guest" : user?.id || "user"}`;

  useEffect(() => {
    let cancelled = false;
    setLoadedCollaborationStorageKey(null);
    const loadSidebarState = async () => {
      try {
        const electronAPI = window.electronAPI;
        const [storedRecent, storedStarred] = electronAPI?.getStore
          ? await Promise.all([
              electronAPI.getStore(`${collaborationStorageKey}:recent`),
              electronAPI.getStore(`${collaborationStorageKey}:starred`),
            ])
          : [
              JSON.parse(localStorage.getItem(`${collaborationStorageKey}:recent`) || "[]"),
              JSON.parse(localStorage.getItem(`${collaborationStorageKey}:starred`) || "[]"),
            ];
        if (cancelled) return;
        setRecentRoomIds(
          Array.isArray(storedRecent)
            ? storedRecent.filter((id): id is string => typeof id === "string")
            : [],
        );
        setStarredRoomIds(
          Array.isArray(storedStarred)
            ? storedStarred.filter((id): id is string => typeof id === "string")
            : [],
        );
        setLoadedCollaborationStorageKey(collaborationStorageKey);
      } catch (error) {
        console.error("Could not load collaboration sidebar preferences:", error);
        if (!cancelled) setPreRoomError("Could not load saved collaboration rooms.");
      }
    };
    void loadSidebarState();
    return () => {
      cancelled = true;
    };
  }, [collaborationStorageKey]);

  useEffect(() => {
    if (activeTab !== "collaboration" || isInRoom || isGuest) return;
    let cancelled = false;
    setIsLoadingRooms(true);
    setPreRoomError(null);
    collaborationApi
      .getRooms()
      .then((response) => {
        if (!cancelled) setAvailableRooms(response.data);
      })
      .catch((error: unknown) => {
        console.error("Could not load authorized collaboration rooms:", error);
        if (!cancelled) setPreRoomError("Could not load your previous rooms.");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRooms(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, isGuest, isInRoom, roomListRefreshVersion]);

  useEffect(() => {
    if (!isCollaborationActionsOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!collaborationActionsRef.current?.contains(event.target as Node)) {
        setIsCollaborationActionsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsCollaborationActionsOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isCollaborationActionsOpen]);

  useEffect(() => {
    if (
      !isInRoom ||
      !room ||
      loadedCollaborationStorageKey !== collaborationStorageKey
    ) return;
    const nextRecentIds = [
      room.id,
      ...recentRoomIds.filter((roomId) => roomId !== room.id),
    ].slice(0, 20);
    setRecentRoomIds(nextRecentIds);
    setAvailableRooms((current) => [
      room,
      ...current.filter((entry) => entry.id !== room.id),
    ]);
    const persistRecentRooms = async () => {
      try {
        if (window.electronAPI?.setStore) {
          await window.electronAPI.setStore(
            `${collaborationStorageKey}:recent`,
            nextRecentIds,
          );
        } else {
          localStorage.setItem(
            `${collaborationStorageKey}:recent`,
            JSON.stringify(nextRecentIds),
          );
        }
      } catch (error) {
        console.error("Could not save recent collaboration rooms:", error);
        setPreRoomError("Could not save this room to your recent list.");
      }
    };
    void persistRecentRooms();
  }, [collaborationStorageKey, isInRoom, loadedCollaborationStorageKey, room?.id]);

  const persistRoomIds = useCallback(
    async (kind: "recent" | "starred", ids: string[]) => {
      try {
        if (window.electronAPI?.setStore) {
          await window.electronAPI.setStore(`${collaborationStorageKey}:${kind}`, ids);
        } else {
          localStorage.setItem(
            `${collaborationStorageKey}:${kind}`,
            JSON.stringify(ids),
          );
        }
      } catch (error) {
        console.error(`Could not save ${kind} collaboration rooms:`, error);
        setPreRoomError(`Could not save your ${kind} rooms.`);
      }
    },
    [collaborationStorageKey],
  );

  const openPreviousRoom = useCallback(
    async (previousRoom: Room) => {
      setIsOpeningRoomId(previousRoom.id);
      setPreRoomError(null);
      try {
        await joinRoom({ inviteCode: previousRoom.inviteCode });
      } catch (error) {
        console.error("Could not reopen collaboration room:", error);
        setPreRoomError(
          error instanceof Error ? error.message : "Could not reopen this room.",
        );
      } finally {
        setIsOpeningRoomId(null);
      }
    },
    [joinRoom],
  );

  const renderPreviousRooms = (roomIds: string[]) => {
    const rooms = roomIds
      .map((roomId) => availableRooms.find((entry) => entry.id === roomId))
      .filter((entry): entry is Room => Boolean(entry));
    if (isLoadingRooms && rooms.length === 0) {
      return <div className="px-3 py-2 text-[10px] text-[var(--vsc-descriptionForeground)]/50">Loading rooms...</div>;
    }
    if (rooms.length === 0) {
      return (
        <div className="px-3 py-2 text-[10px] leading-4 text-[var(--vsc-descriptionForeground)]/45">
          {preRoomError ? "Rooms could not be loaded." : "No rooms yet."}
        </div>
      );
    }
    return rooms.map((previousRoom) => (
      <div
        key={previousRoom.id}
        className="group flex items-center gap-1 px-2"
      >
        <button
          type="button"
          onClick={() => void openPreviousRoom(previousRoom)}
          disabled={isOpeningRoomId === previousRoom.id}
          title={`Open ${previousRoom.name}`}
          className="flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1.5 text-left text-[10px] text-[var(--vsc-foreground)]/75 transition-colors hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)] disabled:opacity-50"
        >
          <Users size={12} className="shrink-0 text-[var(--vsc-accent-color)]/80" />
          <span className="truncate">
            {isOpeningRoomId === previousRoom.id ? "Opening..." : previousRoom.name}
          </span>
        </button>
        <button
          type="button"
          onClick={() => toggleStarredRoom(previousRoom.id)}
          title={starredRoomIds.includes(previousRoom.id) ? "Remove from starred" : "Star room"}
          aria-label={starredRoomIds.includes(previousRoom.id) ? `Unstar ${previousRoom.name}` : `Star ${previousRoom.name}`}
          className={`rounded p-1 transition-colors ${
            starredRoomIds.includes(previousRoom.id)
              ? "text-amber-400"
              : "text-[var(--vsc-descriptionForeground)]/30 opacity-0 group-hover:opacity-100 hover:text-amber-300"
          }`}
        >
          <Star size={11} fill={starredRoomIds.includes(previousRoom.id) ? "currentColor" : "none"} />
        </button>
      </div>
    ));
  };
  const [selectedMember, setSelectedMember] = useState<{
    participant: Participant;
    anchor: HTMLElement;
  } | null>(null);
  const [callMemberAnchors, setCallMemberAnchors] = useState<
    Record<string, HTMLDivElement>
  >({});
  const [collaborationSubTab, setCollaborationSubTab] = useState<
    "people" | "files" | "activity"
  >("people");
  const [preRoomSectionOpen, setPreRoomSectionOpen] = useState({
    collaboration: true,
    rooms: true,
    personal: true,
  });
  const [activePreRoomItem, setActivePreRoomItem] = useState("home");
  const [isCreateRoomModalOpen, setIsCreateRoomModalOpen] = useState(false);
  const [isJoinRoomModalOpen, setIsJoinRoomModalOpen] = useState(false);
  const [availableRooms, setAvailableRooms] = useState<Room[]>([]);
  const [recentRoomIds, setRecentRoomIds] = useState<string[]>([]);
  const [starredRoomIds, setStarredRoomIds] = useState<string[]>([]);
  const [preRoomError, setPreRoomError] = useState<string | null>(null);
  const [isLoadingRooms, setIsLoadingRooms] = useState(false);
  const [isOpeningRoomId, setIsOpeningRoomId] = useState<string | null>(null);
  const [invitationActionId, setInvitationActionId] = useState<string | null>(null);
  const [isNotificationSoundEnabled, setIsNotificationSoundEnabled] = useState(
    () => localStorage.getItem("codesync.notifications.sound") !== "off",
  );
  const recipientKey = getNotificationRecipientKey(
    user && "id" in user ? user : null,
    guestId,
  );
  const pendingRoomInvitations = useNotificationStore((state) =>
    state.notifications.filter(
      (notification) =>
        notification.action?.type === "COLLABORATION_INVITE" &&
        (!notification.recipientKey || notification.recipientKey === recipientKey),
    ),
  );
  const markInvitationAsRead = useNotificationStore((state) => state.markAsRead);
  const removeInvitation = useNotificationStore((state) => state.removeNotification);
  const toggleStarredRoom = useCallback(
    (roomId: string) => {
      const next = starredRoomIds.includes(roomId)
        ? starredRoomIds.filter((id) => id !== roomId)
        : [roomId, ...starredRoomIds];
      setStarredRoomIds(next);
      void persistRoomIds("starred", next);
    },
    [persistRoomIds, starredRoomIds],
  );
  const acceptRoomInvitation = useCallback(
    async (notification: (typeof pendingRoomInvitations)[number]) => {
      const payload = notification.action?.payload;
      const inviteCode =
        typeof payload === "object" && payload !== null && "inviteCode" in payload
          ? payload.inviteCode
          : null;
      if (typeof inviteCode !== "string" || inviteCode.trim().length !== 8) {
        setPreRoomError("This invitation does not contain a valid room ID.");
        return;
      }
      setInvitationActionId(notification.id);
      setPreRoomError(null);
      try {
        await joinRoom({ inviteCode: inviteCode.trim().toUpperCase() });
        markInvitationAsRead(notification.id);
        removeInvitation(notification.id);
      } catch (error) {
        console.error("Could not accept collaboration invitation:", error);
        setPreRoomError(
          error instanceof Error ? error.message : "Could not accept invitation.",
        );
      } finally {
        setInvitationActionId(null);
      }
    },
    [joinRoom, markInvitationAsRead, pendingRoomInvitations, removeInvitation],
  );
  const [sharedFiles, setSharedFiles] = useState<SharedFileEntry[]>([]);
  const [sharedFilesLoading, setSharedFilesLoading] = useState(false);
  const [sharedFilesError, setSharedFilesError] = useState<string | null>(null);
  const [sharedFilesNotice, setSharedFilesNotice] = useState<string | null>(null);
  const [expandedSharedPaths, setExpandedSharedPaths] = useState<Set<string>>(
    new Set(),
  );
  const [isImportingWorkspace, setIsImportingWorkspace] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [sharedEntryDialog, setSharedEntryDialog] = useState<
    | { mode: "create"; parentPath: string; type: "file" | "folder" }
    | { mode: "rename"; entry: SharedTreeNode }
    | null
  >(null);
  const [sharedConfirmDialog, setSharedConfirmDialog] = useState<
    { mode: "import" } | { mode: "delete"; entry: SharedTreeNode } | null
  >(null);
  const callMemberAnchorRefs = useRef(
    new Map<string, (element: HTMLDivElement | null) => void>(),
  );
  const getCallMemberAnchorRef = (participantId: string) => {
    let ref = callMemberAnchorRefs.current.get(participantId);
    if (!ref) {
      ref = (element) => {
        setCallMemberAnchors((current) => {
          if (element && current[participantId] === element) return current;
          if (!element && !current[participantId]) return current;
          const next = { ...current };
          if (element) next[participantId] = element;
          else delete next[participantId];
          return next;
        });
      };
      callMemberAnchorRefs.current.set(participantId, ref);
    }
    return ref;
  };

  const [panelWidth, setPanelWidth] = useState(240);
  const [isResizing, setIsResizing] = useState(false);

  const [runSectionOpen, setRunSectionOpen] = useState(true);
  const [breakpointsSectionOpen, setBreakpointsSectionOpen] = useState(true);
  const [debugUrlValue, setDebugUrlValue] = useState("");
  const [showDebuggerPicker, setShowDebuggerPicker] = useState(false);

  const [tabOrder, setTabOrder] = useState<SidebarTab[]>(() => {
    try {
      const saved = localStorage.getItem(TAB_ORDER_STORAGE_KEY);
      if (saved) {
        const parsed: SidebarTab[] = JSON.parse(saved);
        const merged = [...parsed.filter((t) => DEFAULT_TAB_ORDER.includes(t))];
        DEFAULT_TAB_ORDER.forEach((t) => {
          if (!merged.includes(t)) merged.push(t);
        });
        return merged;
      }
    } catch (e) {
      // ignore corrupt storage
    }
    return DEFAULT_TAB_ORDER;
  });
  const [draggedTab, setDraggedTab] = useState<SidebarTab | null>(null);
  const [dragOverTab, setDragOverTab] = useState<SidebarTab | null>(null);
  const dragHoldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const pendingDragTab = useRef<SidebarTab | null>(null);
  const tabButtonRefs = useRef<Map<SidebarTab, HTMLButtonElement>>(new Map());

  // ===== BREAKPOINT STATE =====
  const [breakpoints, setBreakpoints] = useState<Breakpoint[]>([]);
  const manager = BreakpointManager.getInstance();

  // ===== LOAD BREAKPOINTS =====
  const loadBreakpoints = useCallback(() => {
    const all = manager.getBreakpoints();
    setBreakpoints(all);
  }, []);

  // ===== SUBSCRIBE TO BREAKPOINT CHANGES =====
  useEffect(() => {
    loadBreakpoints();
    const unsubscribe = manager.addListener(() => {
      loadBreakpoints();
    });
    return () => unsubscribe();
  }, [loadBreakpoints]);

  // ===== GROUP BREAKPOINTS BY FILE =====
  const groupedBreakpoints = useMemo(() => {
    const groups: Record<string, Breakpoint[]> = {};
    for (const bp of breakpoints) {
      if (bp.enabled) {
        if (!groups[bp.filePath]) {
          groups[bp.filePath] = [];
        }
        groups[bp.filePath].push(bp);
      }
    }
    for (const key of Object.keys(groups)) {
      groups[key].sort((a, b) => a.line - b.line);
    }
    return groups;
  }, [breakpoints]);

  const totalBreakpoints = breakpoints.filter(bp => bp.enabled).length;

  // Get file name from path
  const getFileName = (filePath: string) => {
    const parts = filePath.split(/[/\\]/);
    return parts[parts.length - 1] || filePath;
  };

  const persistTabOrder = useCallback((order: SidebarTab[]) => {
    try {
      localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(order));
    } catch (e) {
      // ignore write failures
    }
  }, []);

  const HOLD_MS = 180;
  const MOVE_THRESHOLD = 4;

  const reorderTabs = useCallback(
    (fromId: SidebarTab, toId: SidebarTab) => {
      if (fromId === toId) return;
      setTabOrder((prev) => {
        const fromIndex = prev.indexOf(fromId);
        const toIndex = prev.indexOf(toId);
        if (fromIndex === -1 || toIndex === -1) return prev;
        const next = [...prev];
        next.splice(fromIndex, 1);
        next.splice(toIndex, 0, fromId);
        persistTabOrder(next);
        return next;
      });
    },
    [persistTabOrder]
  );

  const handlePointerDown = useCallback((e: React.PointerEvent, tabId: SidebarTab) => {
    if (e.button !== 0) return;
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
    pendingDragTab.current = tabId;

    if (dragHoldTimer.current) clearTimeout(dragHoldTimer.current);
    dragHoldTimer.current = setTimeout(() => {
      setDraggedTab(tabId);
    }, HOLD_MS);
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!pointerDownPos.current) return;

      const dx = e.clientX - pointerDownPos.current.x;
      const dy = e.clientY - pointerDownPos.current.y;
      const moved = Math.sqrt(dx * dx + dy * dy) > MOVE_THRESHOLD;

      if (moved && !draggedTab && dragHoldTimer.current) {
        clearTimeout(dragHoldTimer.current);
        dragHoldTimer.current = null;
        pendingDragTab.current = null;
        pointerDownPos.current = null;
        return;
      }

      if (!draggedTab) return;

      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!target) return;
      const btn = target.closest("[data-tab-id]") as HTMLElement | null;
      if (btn) {
        const overId = btn.getAttribute("data-tab-id") as SidebarTab;
        if (overId && overId !== dragOverTab) {
          setDragOverTab(overId);
        }
      }
    },
    [draggedTab, dragOverTab]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (dragHoldTimer.current) {
        clearTimeout(dragHoldTimer.current);
        dragHoldTimer.current = null;
      }

      if (draggedTab) {
        const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const btn = target?.closest("[data-tab-id]") as HTMLElement | null;
        const dropId = (btn?.getAttribute("data-tab-id") as SidebarTab | null) ?? dragOverTab;
        if (dropId) {
          reorderTabs(draggedTab, dropId);
        }
      }

      setDraggedTab(null);
      setDragOverTab(null);
      pendingDragTab.current = null;
      pointerDownPos.current = null;
    },
    [draggedTab, dragOverTab, reorderTabs]
  );

  const handlePointerCancel = useCallback(() => {
    if (dragHoldTimer.current) {
      clearTimeout(dragHoldTimer.current);
      dragHoldTimer.current = null;
    }
    setDraggedTab(null);
    setDragOverTab(null);
    pendingDragTab.current = null;
    pointerDownPos.current = null;
  }, []);

  // ===== NEW: Add "hub" to allTabDefs =====
  const allTabDefs: Record<SidebarTab, TabDef> = {
    explorer: { id: "explorer", icon: FolderTree, label: "Explorer", tooltip: "Explorer (Ctrl+Shift+E)" },
    search: { id: "search", icon: Search, label: "Search", tooltip: "Search (Ctrl+Shift+F)" },
    source: { id: "source", icon: GitBranch, label: "Source Control", tooltip: "Source Control (Ctrl+Shift+G)" },
    run: { id: "run", icon: Play, label: "Run and Debug", tooltip: "Run and Debug (Ctrl+Shift+D)" },
    collaboration: { id: "collaboration", icon: Users, label: "Collaboration", tooltip: "Collaboration (Ctrl+Shift+C)" },
    settings: { id: "settings", icon: Settings, label: "Settings", tooltip: "Settings (Ctrl+ ,)" },
    hub: { id: "hub", icon: Zap, label: "Developer Hub", tooltip: "Developer Hub" },
  };

  const mainTabs: TabDef[] = tabOrder
    .map((id) => allTabDefs[id])
    .filter((tab): tab is TabDef => Boolean(tab)
      && (!isCollaborationPaused || tab.id !== "collaboration")
      && (!isGitDisabled || tab.id !== "source"));

  useEffect(() => {
    if ((isCollaborationPaused && activeTab === "collaboration") || (isGitDisabled && activeTab === "source")) {
      setActiveTab("explorer");
    }
  }, [activeTab, isCollaborationPaused, isGitDisabled]);

  useEffect(() => {
    if (activeTab === "search" && !isSearchOpen) {
      setActiveTab("explorer");
      onTabChange?.("explorer");
    }
  }, [activeTab, isSearchOpen, onTabChange]);

  const handleDragStart = useCallback((e: React.DragEvent, tabId: SidebarTab) => {
    e.preventDefault();
  }, []);

  // ============================================================
  // FIX: dragging the resize handle used to hard-clamp at a 170px
  // minimum (`newWidth >= 170 && newWidth <= 500`), so once you
  // dragged past that point nothing happened — the panel just sat
  // stuck at 170px, which felt like the drag was "limited"/broken.
  //
  // VS Code's actual behavior: if you keep dragging the handle past
  // the minimum width toward the activity bar, the sidebar closes
  // entirely. This replicates that — once the pointer crosses
  // CLOSE_DRAG_THRESHOLD (measured the same way as newWidth, i.e.
  // distance from the activity bar), we close the sidebar via
  // onToggle() and reset panelWidth back to a sane default so the
  // next time it's reopened it isn't stuck tiny.
  // ============================================================
  useEffect(() => {
    const MIN_PANEL_WIDTH = 170;
    const MAX_PANEL_WIDTH = 500;
    const CLOSE_DRAG_THRESHOLD = 80; // px from the activity bar — drag past this to close
    const DEFAULT_PANEL_WIDTH = 240;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = e.clientX - 48;

      if (newWidth < CLOSE_DRAG_THRESHOLD) {
        // Dragged far enough toward/past the activity bar — close the sidebar.
        setIsResizing(false);
        if (isOpen) {
          onToggle();
        }
        setPanelWidth(DEFAULT_PANEL_WIDTH);
        return;
      }

      const clamped = Math.min(Math.max(newWidth, MIN_PANEL_WIDTH), MAX_PANEL_WIDTH);
      setPanelWidth(clamped);
    };
    const handleMouseUp = () => setIsResizing(false);

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, isOpen, onToggle]);

  const handleFileSelect = (file: FileItem) => {
    onFileSelect?.(file);
  };

  useEffect(() => {
    if (triggerNewFile !== undefined || triggerNewFolder !== undefined) {
      setActiveTab("explorer");
    }
  }, [triggerNewFile, triggerNewFolder]);

  const handleFileCreate = (parentId: string, name: string) => {
    onFileCreate?.(parentId, name);
  };

  const handleFolderCreate = (parentId: string, name: string) => {
    onFolderCreate?.(parentId, name);
  };

  const handleFileDelete = (fileId: string) => {
    onFileDelete?.(fileId);
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleLeaveRoom = async () => {
    if (onLeaveRoom) {
      onLeaveRoom();
    } else {
      await leaveRoom();
    }
    setActiveTab("explorer");
    setSelectedMember(null);
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const inviteValue =
      window.location.protocol === "http:" || window.location.protocol === "https:"
        ? (() => {
            const inviteUrl = new URL(window.location.href);
            inviteUrl.searchParams.set("invite", room.inviteCode);
            return inviteUrl.toString();
          })()
        : room.inviteCode;
    try {
      await navigator.clipboard.writeText(inviteValue);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 1800);
    } catch (error) {
      setSharedFilesError(
        error instanceof Error ? error.message : "Could not copy the invite",
      );
    }
  };

  const handleImportWorkspace = async () => {
    if (!room || !isOwner || !fileTree.length) return;

    const ignoredDirectories = new Set([
      ".git",
      "node_modules",
      "dist",
      "build",
      "coverage",
      ".next",
      ".venv",
      "venv",
      "release",
    ]);
    const entries: Array<{ path: string; type: "file" | "folder"; content?: string }> = [];
    let totalBytes = 0;
    let skippedFiles = 0;
    const api = window.electronAPI;
    if (!api) {
      setSharedFilesError("Local file access is unavailable in this app window.");
      return;
    }

    setIsImportingWorkspace(true);
    setSharedFilesError(null);
    setSharedFilesNotice(null);
    try {
      const walk = async (node: FileItem, root: FileItem, rootPath: string): Promise<void> => {
        const name = node.name;
        if (node.type === "folder" && ignoredDirectories.has(name.toLowerCase())) {
          skippedFiles += 1;
          return;
        }

        const absolutePath = node.path?.replace(/\\/g, "/");
        const normalizedRoot = rootPath.replace(/\\/g, "/").replace(/\/+$/, "");
        const relative = absolutePath && absolutePath.toLowerCase().startsWith(`${normalizedRoot.toLowerCase()}/`)
          ? absolutePath.slice(normalizedRoot.length).replace(/^\/+/, "")
          : node === root ? "" : name;
        const sharedPath = [root.name, relative].filter(Boolean).join("/");
        if (!sharedPath) return;

        if (node.type === "folder") {
          entries.push({ path: sharedPath, type: "folder" });
          for (const child of node.children || []) {
            await walk(child, root, rootPath);
          }
          return;
        }

        if (
          /^\.env(?:\.(?!example$).+)?$/i.test(name) ||
          /\.(?:pem|key|p12|pfx)$/i.test(name) ||
          /^(?:id_rsa|id_ed25519|credentials\.json|\.npmrc)$/i.test(name)
        ) {
          skippedFiles += 1;
          return;
        }

        const readResult = await api.readFile(node.path || "");
        if (!readResult.success || typeof readResult.content !== "string" || readResult.content.includes("\0")) {
          skippedFiles += 1;
          return;
        }
        const size = new TextEncoder().encode(readResult.content).byteLength;
        if (size > MAX_SHARED_FILE_BYTES) {
          throw new Error(`${node.name} exceeds the 1 MB per-file limit. Remove it and retry.`);
        }
        totalBytes += size;
        if (totalBytes > MAX_SHARED_PROJECT_BYTES) {
          throw new Error("The shared project exceeds the 8 MB total limit. Remove files and retry.");
        }
        entries.push({ path: sharedPath, type: "file", content: readResult.content });
      };

      for (const root of fileTree) {
        const rootPath = root.path || workspaceRootPath || "";
        if (!rootPath) throw new Error(`Could not resolve the local path for ${root.name}`);
        await walk(root, root, rootPath);
      }
      if (entries.length > 5000) {
        throw new Error("The shared project is limited to 5,000 files and folders.");
      }
      await collaborationApi.replaceSharedTree(room.id, entries);
      await loadSharedFiles();
      setCollaborationSubTab("files");
      setSharedFilesNotice(
        skippedFiles > 0
          ? `Project shared. ${skippedFiles} binary, ignored, or credential file(s) were excluded.`
          : "Project shared successfully.",
      );
    } catch (error) {
      setSharedFilesError(getSharedWorkspaceErrorMessage(error, "Could not upload the workspace"));
    } finally {
      setIsImportingWorkspace(false);
    }
  };

  const handleCreateSharedEntry = async (
    parentPath: string,
    type: "file" | "folder",
  ) => {
    setSharedEntryDialog({ mode: "create", parentPath, type });
  };

  const handleSubmitSharedEntryName = async (value: string) => {
    const dialog = sharedEntryDialog;
    setSharedEntryDialog(null);
    if (!room || !dialog || !value.trim()) return;
    try {
      if (dialog.mode === "create") {
        await collaborationApi.createSharedEntry(
          room.id,
          dialog.parentPath,
          value.trim(),
          dialog.type,
        );
      } else {
        if (value.trim() === dialog.entry.name) return;
        await collaborationApi.renameSharedEntry(room.id, dialog.entry.path, value.trim());
      }
      await loadSharedFiles();
      setSharedFilesError(null);
      setSharedFilesNotice(
        dialog.mode === "create" ? "Shared entry created." : "Shared entry renamed.",
      );
    } catch (error) {
      setSharedFilesNotice(null);
      setSharedFilesError(
        getSharedWorkspaceErrorMessage(
          error,
          `Could not ${dialog.mode === "create" ? "create" : "rename"} the shared entry`,
        ),
      );
    }
  };

  const handleRenameSharedEntry = async (entry: SharedTreeNode) => {
    setSharedEntryDialog({ mode: "rename", entry });
  };

  const handleDeleteSharedEntry = async (entry: SharedTreeNode) => {
    setSharedConfirmDialog({ mode: "delete", entry });
  };

  const handleConfirmSharedAction = async () => {
    const dialog = sharedConfirmDialog;
    setSharedConfirmDialog(null);
    if (!dialog) return;
    if (dialog.mode === "import") {
      await handleImportWorkspace();
      return;
    }
    if (!room) return;
    try {
      await collaborationApi.deleteSharedEntry(room.id, dialog.entry.path);
      await loadSharedFiles();
      setSharedFilesError(null);
      setSharedFilesNotice("Shared entry deleted.");
    } catch (error) {
      setSharedFilesNotice(null);
      setSharedFilesError(getSharedWorkspaceErrorMessage(error, "Could not delete the entry"));
    }
  };

  const getUserInitials = () => {
    if (isGuest) return "GU";
    if (user && "full_name" in user && user.full_name) {
      const names = user.full_name.split(" ");
      return names.map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return "U";
  };

  const getUserDisplayName = () => {
    if (isGuest) return "Guest User";
    if (user && "full_name" in user && user.full_name) {
      return user.full_name;
    }
    return "User";
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "online":
        return "text-green-500";
      case "away":
        return "text-yellow-500";
      case "offline":
        return "text-gray-500";
      default:
        return "text-gray-500";
    }
  };

  const getRoleIcon = (role: string, size = 11) => {
    switch (role) {
      case "owner":
        return <Crown size={size} className="text-yellow-500" />;
      case "editor":
        return <Shield size={size} className="text-blue-400" />;
      case "viewer":
        return <User size={size} className="text-secondary/40" />;
      default:
        return null;
    }
  };

  const getCurrentUserRole = () => {
    if (!user) return null;
    const currentParticipant = participants.find((participant) =>
      isGuest
        ? participant.guestId === guestId
        : participant.userId === user.id,
    );
    return currentParticipant?.role || null;
  };

  const isOwner = getCurrentUserRole() === "owner";
  const isCurrentParticipant = (participant: Participant) =>
    isGuest
      ? participant.guestId === guestId
      : participant.userId === user?.id;

  // ============================================================
  // FIX: this is now a REAL toggle.
  //
  // Previously this function only ever called setActiveTab(...) —
  // it never touched `isOpen` (which lives in the parent via
  // isSidebarOpen/onToggle). That meant once the panel was opened it
  // could never be closed again by clicking an activity-bar icon;
  // clicking the same icon repeatedly just kept re-selecting the same
  // tab with no visible effect, and clicking a different icon always
  // just switched content but never opened/closed anything itself.
  //
  // New behavior (matches VS Code):
  //   - Clicking the tab that is ALREADY active while the panel is
  //     OPEN closes the panel (calls onToggle()).
  //   - Clicking any tab while the panel is CLOSED opens the panel
  //     and switches to that tab.
  //   - Clicking a DIFFERENT tab while the panel is already open just
  //     switches tabs (keeps it open) — this matches VS Code too.
  // ============================================================
  const handleTabClick = (tabId: SidebarTab) => {
    const isSameTabAlreadyOpen = activeTab === tabId && isOpen;

    if (isSameTabAlreadyOpen) {
      // Closing: same icon clicked again while its panel is showing.
      if (tabId === "search" && onToggleSearchPanel) {
        onToggleSearchPanel(false);
      }
      onToggle();
      return;
    }

    setActiveTab(tabId);
    onTabChange?.(tabId);
    if (tabId === "collaboration" && !isInRoom) {
      setActivePreRoomItem("home");
    }

    // Panel was closed (or we're switching tabs while closed) — open it.
    if (!isOpen) {
      onToggle();
    }

    if (tabId === "collaboration" && onCollaborationClick) {
      onCollaborationClick();
    }
    if (tabId === "explorer") {
      const currentWs = workspacePath || workspaceRootPath;
      if (currentWs) {
        void useGitStore.getState().refresh(currentWs);
      }
      if (onExplorerClick) {
        onExplorerClick();
      }
    }
    if (tabId === "search" && onToggleSearchPanel) {
      onToggleSearchPanel(true, false);
    }
  };

  const onlineCount = participants.filter((p) => p.status === "online").length;
  const canEditSharedFiles = ["owner", "editor"].includes(getCurrentUserRole() || "");
  const sharedTree = useMemo(() => buildSharedTree(sharedFiles), [sharedFiles]);
  const renderSharedNode = (node: SharedTreeNode, depth = 0): React.ReactNode => {
    const expanded = expandedSharedPaths.has(node.path);
    const isActive = activeSharedFilePath === node.path;
    return (
      <React.Fragment key={node.path}>
        <div
          className={`group flex min-w-0 items-center gap-1 rounded px-1 py-1 text-[10px] ${
            isActive
              ? "bg-[var(--vsc-menu-selection-background)]/40 text-[var(--vsc-foreground)]"
              : "text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)]"
          }`}
          style={{ paddingLeft: `${4 + depth * 12}px` }}
        >
          {node.type === "folder" ? (
            <button
              onClick={() =>
                setExpandedSharedPaths((current) => {
                  const next = new Set(current);
                  if (next.has(node.path)) next.delete(node.path);
                  else next.add(node.path);
                  return next;
                })
              }
              className="shrink-0 p-0.5"
              aria-label={`${expanded ? "Collapse" : "Expand"} ${node.name}`}
            >
              {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          {node.type === "folder" ? (
            <Folder size={12} className="shrink-0 text-cyan-400" />
          ) : (
            <FileCode2 size={12} className="shrink-0 text-[var(--vsc-descriptionForeground)]/70" />
          )}
          {node.type === "file" ? (
            <button
              className="min-w-0 flex-1 truncate text-left"
              onClick={() => onOpenSharedFile?.(node.path)}
              title={node.path}
            >
              {node.name}
            </button>
          ) : (
            <span className="min-w-0 flex-1 truncate">{node.name}</span>
          )}
          {canEditSharedFiles && (
            <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
              {node.type === "folder" && (
                <>
                  <button
                    className="rounded p-0.5 hover:text-cyan-300"
                    title="New file"
                    onClick={() => void handleCreateSharedEntry(node.path, "file")}
                  >
                    <FilePlus2 size={11} />
                  </button>
                  <button
                    className="rounded p-0.5 hover:text-cyan-300"
                    title="New folder"
                    onClick={() => void handleCreateSharedEntry(node.path, "folder")}
                  >
                    <FolderPlus size={11} />
                  </button>
                </>
              )}
              <button
                className="rounded p-0.5 hover:text-cyan-300"
                title="Rename"
                onClick={() => void handleRenameSharedEntry(node)}
              >
                <Pencil size={10} />
              </button>
              <button
                className="rounded p-0.5 text-red-400/70 hover:text-red-400"
                title="Delete"
                onClick={() => void handleDeleteSharedEntry(node)}
              >
                <Trash2 size={10} />
              </button>
            </span>
          )}
        </div>
        {node.type === "folder" && expanded &&
          node.children.map((child) => renderSharedNode(child, depth + 1))}
      </React.Fragment>
    );
  };
  const unsavedCount = unsavedFileIds?.size ?? 0;
  const selectedMemberDetails = selectedMember
    ? participants.find((participant) => participant.id === selectedMember.participant.id)
    : null;

  useEffect(() => {
    if (selectedMember && !selectedMemberDetails) setSelectedMember(null);
  }, [selectedMember, selectedMemberDetails]);

  const handleDebugUrlSubmit = () => {
    if (debugUrlValue.trim() && onDebugUrl) {
      onDebugUrl(debugUrlValue.trim());
    }
  };

  // ===== RENDER BREAKPOINTS SECTION =====
  const renderBreakpointsSection = () => (
    <>
      <button
        onClick={() => setBreakpointsSectionOpen(!breakpointsSectionOpen)}
        className="w-full flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[var(--vsc-descriptionForeground)]/80 hover:text-[var(--vsc-foreground)] transition-colors"
      >
        <ChevronRight
          size={12}
          className={`transition-transform ${breakpointsSectionOpen ? "rotate-90" : ""}`}
        />
        BREAKPOINTS
        {totalBreakpoints > 0 && (
          <span className="ml-auto text-[9px] text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded">
            {totalBreakpoints}
          </span>
        )}
      </button>

      {breakpointsSectionOpen && (
        <div className="px-2 pb-3 space-y-1">
          {totalBreakpoints === 0 ? (
            <p className="text-[10px] text-[var(--vsc-descriptionForeground)]/40 text-center py-2">
              No breakpoints set
            </p>
          ) : (
            Object.entries(groupedBreakpoints).map(([filePath, bps]) => (
              <div
                key={filePath}
                className="rounded border border-[var(--vsc-sideBar-border)]/50 overflow-hidden"
              >
                {/* ===== FILE NAME HEADER ===== */}
                <div className="px-2 py-1 bg-[var(--vsc-toolbar-hoverBackground)]/30 border-b border-[var(--vsc-sideBar-border)]/50 flex items-center gap-1">
                  <span className="text-[8px] font-medium text-[var(--vsc-foreground)]/70 truncate flex-1">
                    {getFileName(filePath)}
                  </span>
                  <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/30">
                    {bps.length}
                  </span>
                </div>
                {/* ===== BREAKPOINT LINES ===== */}
                <div className="divide-y divide-[var(--vsc-sideBar-border)]/30">
                  {bps.map((bp) => (
                    <div
                      key={bp.id}
                      className="px-2 py-0.5 flex items-center gap-1.5 hover:bg-[var(--vsc-toolbar-hoverBackground)]/30 transition-colors cursor-pointer group"
                      onClick={() => {
                        if (onSearchFileSelect) {
                          onSearchFileSelect(bp.filePath);
                        }
                      }}
                    >
                      <span className="text-red-400 text-[8px]">●</span>
                      <span className="text-[9px] text-[var(--vsc-foreground)]/70">
                        Line {bp.line}
                      </span>
                      {bp.condition && (
                        <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/30 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                          cond: {bp.condition}
                        </span>
                      )}
                      {bp.logMessage && (
                        <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/30 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                          log: {bp.logMessage}
                        </span>
                      )}
                      {bp.hitCount && bp.hitCount > 0 && (
                        <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/20 ml-auto">
                          hit {bp.hitCount}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="relative flex h-full min-w-0">
      {/* Activity Bar */}
      <div className="flex flex-col items-center py-2 w-[48px] flex-shrink-0 h-full">
        <div className="flex-1 flex flex-col items-center gap-1">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id && isOpen;
            const isDragging = draggedTab === tab.id;
            const isDragOver = dragOverTab === tab.id && draggedTab !== tab.id;
            return (
              <button
                key={tab.id}
                data-tab-id={tab.id}
                onPointerDown={(e) => handlePointerDown(e, tab.id)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onDragStart={(e) => handleDragStart(e, tab.id)}
                onClick={() => {
                  if (!draggedTab) handleTabClick(tab.id);
                }}
                style={{ touchAction: "none" }}
                className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group select-none ${
                  isActive ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
                } ${isDragging ? "opacity-30 cursor-grabbing" : "cursor-pointer"} ${
                  isDragOver ? "ring-2 ring-[var(--vsc-focusBorder)] ring-inset" : ""
                }`}
                title={tab.tooltip}
              >
                <Icon size={20} />
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
                )}
                {tab.id === "collaboration" && isInRoom && (
                  <span className="absolute top-1 right-1 w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                )}
                {tab.id === "explorer" && unsavedCount > 0 && (
                  <span
                    className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-[3px] rounded-full bg-red-500 text-white text-[9px] font-semibold leading-none flex items-center justify-center shadow-sm"
                    title={`${unsavedCount} unsaved file${unsavedCount === 1 ? "" : "s"}`}
                  >
                    {unsavedCount > 99 ? "99+" : unsavedCount}
                  </span>
                )}
                {tab.id === "source" && gitChangeCount > 0 && (
                  <span
                    className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-[3px] rounded-full bg-[var(--vsc-badge-background)] text-[var(--vsc-badge-foreground)] text-[9px] font-semibold leading-none flex items-center justify-center shadow-sm"
                    title={`${gitChangeCount} Git change${gitChangeCount === 1 ? "" : "s"}`}
                  >
                    {gitChangeCount > 99 ? "99+" : gitChangeCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenExtensions}
            className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              isExtensionsActive ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title="Extensions"
            aria-label="Extensions"
            aria-pressed={isExtensionsActive}
          >
            <Blocks size={20} aria-hidden="true" />
            {isExtensionsActive && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleAI}
            className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              isAIOpen ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title="AI Assistant (Ctrl+Shift+A)"
            aria-label="AI Assistant"
            aria-pressed={isAIOpen}
          >
            <Sparkles size={20} />
            {isAIOpen && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>
          <button
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setAiToolsMenuAnchor({ x: rect.right, y: rect.bottom });
            }}
            className="p-2 rounded transition-all duration-150 w-full flex items-center justify-center text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)] hover:bg-[var(--vsc-activityBar-hoverBackground)]"
            title="More"
            aria-label="More"
            aria-haspopup="menu"
            aria-expanded={aiToolsMenuAnchor !== null}
          >
            <MoreHorizontal size={20} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-1 pt-2 w-full">
          <button
            onClick={() => {
              if (activeTab === "settings" && isOpen) {
                onToggle();
                return;
              }
              setActiveTab("settings");
              onTabChange?.("settings");
              if (!isOpen) onToggle();
            }}
            className={`relative p-1 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              activeTab === "settings" && isOpen ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title={getUserDisplayName()}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center ${
                isGuest ? "bg-[var(--vsc-activityBar-inactiveForeground)]/30" : "bg-[var(--vsc-activityBar-foreground)]/20"
              }`}
            >
              <span className={`text-xs font-semibold ${isGuest ? "text-[var(--vsc-activityBar-inactiveForeground)]" : "text-[var(--vsc-activityBar-foreground)]"}`}>
                {getUserInitials()}
              </span>
            </div>
            {activeTab === "settings" && isOpen && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>

          <button
            onClick={(e) => {
              if (onOpenManageMenu) {
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenManageMenu({ x: rect.right + 4, y: rect.top });
              } else {
                if (activeTab === "settings" && isOpen) {
                  onToggle();
                  return;
                }
                setActiveTab("settings");
                onTabChange?.("settings");
                if (!isOpen) onToggle();
              }
            }}
            className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              activeTab === "settings" && isOpen ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title="Manage"
          >
            <Settings size={20} />
            {activeTab === "settings" && isOpen && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>
        </div>
      </div>

      {aiToolsMenuAnchor && (
        <ContextMenu
          x={aiToolsMenuAnchor.x}
          y={aiToolsMenuAnchor.y}
          items={aiToolsMenuItems}
          onClose={() => setAiToolsMenuAnchor(null)}
        />
      )}

      {/* Sidebar Panel */}
      <div
        style={{ 
          width: isOpen ? `${panelWidth}px` : "0px",
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? "auto" : "none",
          transition: "none"
        }}
        className="relative bg-[var(--vsc-sideBar-background)] flex flex-col h-full min-w-0 overflow-hidden"
      >
<div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className={activeTab === "explorer" ? "h-full flex flex-col min-h-0" : "hidden"}>
            <FileExplorer
              files={fileTree}
              workspaceRootPath={workspaceRootPath}
              onFileSelect={handleFileSelect}
              onFileCreate={handleFileCreate}
              onFolderCreate={handleFolderCreate}
              onFileDelete={handleFileDelete}
              onFileRename={onFileRename}
              onFileDuplicate={onFileDuplicate}
              onFileCopy={onFileCopy}
              onFileCut={onFileCut}
              onFilePaste={onFilePaste}
              onFileMove={onFileMove}
              onRevealInExplorer={onRevealInExplorer}
              onOpenWithDefaultApp={onOpenWithDefaultApp}
              onOpenInTerminal={onOpenInTerminal}
              onCopyPath={onCopyPath}
              onCopyRelativePath={onCopyRelativePath}
              onRunFile={onRunFile}
              onAddToChat={onAddToChat}
              onFindReferences={onFindReferences}
              hasClipboardItem={hasClipboardItem}
              selectedFileId={selectedFileId}
              emptyStateAction={onOpenFolder}
              triggerNewFile={triggerNewFile}
              triggerNewFolder={triggerNewFolder}
              expandedFolders={expandedFolders}
              onToggleFolder={onToggleFolder}
              // ===== Pass Outline/Timeline + diff/open-file props =====
              activeFileInfo={activeFileInfo}
              activeEditor={activeEditor}
              activeMonaco={activeMonaco}
              onOpenDiff={ onOpenDiff}
              onOpenFile={onOpenFile}
              registerSaveRecorder={registerSaveRecorder}
              // ===== Unsaved-dot indicator =====
              unsavedFileIds={unsavedFileIds}
              rootFolderName={rootFolderName}
              // ===== Open Editors section =====
              openTabs={openTabs}
              onCloseTab={onCloseTab}
            />
          </div>

          {activeTab === "search" && (
            <SearchPanel
              isOpen={isSearchOpen}
              onClose={onSearchClose}
              files={searchFiles}
              fileTree={searchFileTree}
              onFileSelect={onSearchFileSelect}
              onSearch={onSearch}
              fileContent={fileContent}
              onReplace={onReplace}
              initialShowReplace={false}
              onOpenNewSearchEditor={onOpenNewSearchEditor}
            />
          )}

          {/* Source Control */}
          {activeTab === "source" && (
            <div className="flex flex-col h-full w-full max-w-full overflow-hidden" style={panelContainerStyle}>
              <SourceControlPanel workspacePath={workspacePath} onOpenDiff={onOpenDiff} onOpenFile={onOpenFile} onCloneRepository={onCloneRepository} />
            </div>
          )}

          {/* Run and Debug */}
          {activeTab === "run" && (
            <div className="flex flex-col" style={panelContainerStyle}>
              <div
                className="relative flex items-center justify-between px-4 py-2 flex-shrink-0"
                style={panelHeaderStyle}
              >
                <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
                  Run and Debug
                </span>
                <button
                  className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)]/60 hover:text-[var(--vsc-descriptionForeground)]"
                  title="More Actions"
                >
                  <MoreVertical size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col">
                {/* RUN SECTION */}
                <button
                  onClick={() => setRunSectionOpen(!runSectionOpen)}
                  className="w-full flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[var(--vsc-descriptionForeground)]/80 hover:text-[var(--vsc-foreground)] transition-colors"
                >
                  <ChevronDown size={12} className={`transition-transform ${runSectionOpen ? "" : "-rotate-90"}`} />
                  Run
                </button>

                {runSectionOpen && (
                  <div className="px-3 pb-4 space-y-3">
                    <button
                      onClick={() => setShowDebuggerPicker(true)}
                      className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors flex items-center justify-center gap-2"
                      title="Run and Debug (Ctrl+Shift+D)"
                    >
                      <Play size={13} />
                      Run and Debug
                    </button>

                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 leading-relaxed">
                      To customize Run and Debug{" "}
                      <button onClick={onCreateLaunchJson} className="text-blue-400 hover:text-blue-300 hover:underline">
                        create a launch.json file
                      </button>
                      .
                    </p>

                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 leading-relaxed">
                      Debug using a{" "}
                      <button className="text-blue-400 hover:text-blue-300 hover:underline">terminal command</button> or in
                      an{" "}
                      <button className="text-blue-400 hover:text-blue-300 hover:underline">interactive chat</button>.
                    </p>

                    <button
                      onClick={onJsDebugTerminal}
                      className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors flex items-center justify-center gap-2"
                      title="JavaScript Debug Terminal"
                    >
                      <Terminal size={13} />
                      JavaScript Debug Terminal
                    </button>

                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 leading-relaxed">
                      You can use the JavaScript Debug Terminal to debug Node.js processes run on the command line.
                    </p>

                    <div className="space-y-1.5">
                      <button
                        onClick={handleDebugUrlSubmit}
                        className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors flex items-center justify-center gap-2"
                        title="Debug URL"
                      >
                        Debug URL
                      </button>
                      <input
                        type="text"
                        value={debugUrlValue}
                        onChange={(e) => setDebugUrlValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleDebugUrlSubmit();
                        }}
                        placeholder="http://localhost:3000"
                        className="w-full bg-[var(--vsc-input-background)] border border-[var(--vsc-input-border)] rounded px-2 py-1 text-[11px] text-[var(--vsc-input-foreground)] placeholder-[var(--vsc-descriptionForeground)]/40 outline-none focus:border-[var(--vsc-focusBorder)]"
                      />
                    </div>
                  </div>
                )}

                {showDebuggerPicker && (
                  <div className="fixed inset-0 z-[100] flex items-start justify-center pt-3 bg-black/20" onMouseDown={() => setShowDebuggerPicker(false)}>
                    <div className="w-[min(730px,calc(100vw-24px))] rounded border border-[var(--vsc-focus-border)] bg-[var(--vsc-menu-background,#252526)] shadow-2xl p-1" onMouseDown={(event) => event.stopPropagation()}>
                      <input autoFocus placeholder="Select debugger" className="w-full px-2 py-1.5 mb-1 rounded bg-[var(--vsc-input-background,#3c3c3c)] text-xs outline-none border border-[var(--vsc-focus-border)]" />
                      {[
                        ['node', 'Node.js'],
                        ['vscode-extension', 'VS Code Extension Development'],
                        ['chrome', 'Web App (Chrome)'],
                        ['edge', 'Web App (Edge)'],
                        ['browser', 'Web App (Integrated Browser)'],
                        ['python', 'Python'],
                      ].map(([id, label]) => (
                        <button key={id} className="w-full text-left px-2 py-1.5 text-xs text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => { setShowDebuggerPicker(false); onSelectDebugger?.(id); }}>
                          {label}
                        </button>
                      ))}
                      <div className="border-t border-[var(--vsc-menu-border)] my-1" />
                      {['More Node.js options...', 'More Dart & Flutter options...', 'More Python Debugger options...', 'Install an extension for TypeScript JSX...'].map((label) => (
                        <button key={label} className="w-full text-left px-2 py-1.5 text-xs text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => { setShowDebuggerPicker(false); onSelectDebugger?.(label); }}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-[var(--vsc-sideBar-border)]" />

                {/* ===== BREAKPOINTS SECTION - AT THE BOTTOM ===== */}
                {renderBreakpointsSection()}
              </div>
            </div>
          )}

          {/* Collaboration */}
{activeTab === "collaboration" && (
  <div className="flex flex-col" style={panelContainerStyle} key="collaboration-panel">
              <div
                className="flex items-center justify-between px-4 py-2 flex-shrink-0"
                style={panelHeaderStyle}
              >
                <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
                  Collaboration
                </span>
                {isInRoom && room ? (
                  <button
                    onClick={handleLeaveRoom}
                    className="text-[9px] text-red-500 hover:text-red-400 hover:bg-red-500/10 px-2 py-0.5 rounded transition-colors"
                  >
                    Leave
                  </button>
                ) : (
                  <div className="relative" ref={collaborationActionsRef}>
                    <button
                      type="button"
                      onClick={() =>
                        setIsCollaborationActionsOpen((isOpen) => !isOpen)
                      }
                      className="rounded p-1 text-[var(--vsc-descriptionForeground)]/60 transition-colors hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-descriptionForeground)]"
                      title="Collaboration actions"
                      aria-label="Collaboration actions"
                      aria-haspopup="menu"
                      aria-expanded={isCollaborationActionsOpen}
                    >
                      <MoreVertical size={14} />
                    </button>
                    {isCollaborationActionsOpen && (
                      <div
                        role="menu"
                        aria-label="Collaboration actions"
                        className="absolute right-0 top-full z-50 mt-1 min-w-[164px] rounded border border-[var(--vsc-menu-border)] bg-[var(--vsc-menu-background)] p-1 shadow-xl"
                      >
                        {[
                          {
                            label: "Home",
                            icon: Home,
                            action: () => {
                              setActivePreRoomItem("home");
                              onCollaborationClick?.();
                            },
                          },
                          {
                            label: "Create Room",
                            icon: FilePlus2,
                            action: () => {
                              setActivePreRoomItem("create");
                              setIsCreateRoomModalOpen(true);
                            },
                          },
                          {
                            label: "Join Room",
                            icon: Link,
                            action: () => {
                              setActivePreRoomItem("join");
                              setIsJoinRoomModalOpen(true);
                            },
                          },
                          {
                            label: "Refresh Rooms",
                            icon: RefreshCw,
                            action: () => setRoomListRefreshVersion((value) => value + 1),
                          },
                        ].map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.label}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setIsCollaborationActionsOpen(false);
                                item.action();
                              }}
                              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[10px] text-[var(--vsc-menu-foreground)] transition-colors hover:bg-[var(--vsc-menu-selection-background)]"
                            >
                              <Icon size={12} />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto">
                {isInRoom && room ? (
                  <div className="p-3 space-y-2">
                    <div className="px-2 py-1 bg-[var(--vsc-sideBarSectionHeader-background)] rounded">
                      <div className="text-[8px] text-[var(--vsc-descriptionForeground)]/40">Room</div>
                      <div className="text-xs text-[var(--vsc-foreground)] font-medium">{room.name}</div>
                      <div className="text-[8px] text-[var(--vsc-descriptionForeground)]/40 mt-0.5">
                        ID: {room.inviteCode} • {participants.length} members
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite()}
                        className="mt-1 flex items-center gap-1 text-[8px] text-cyan-400 hover:text-cyan-300"
                      >
                        <Copy size={10} />
                        {inviteCopied ? "Copied" : "Copy invite link"}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 px-2">
                      <Circle size={6} className="text-green-500 fill-green-500" />
                      <span className="text-[9px] text-[var(--vsc-descriptionForeground)]/60">{onlineCount} online</span>
                      {participants.length - onlineCount > 0 && (
                        <span className="text-[9px] text-[var(--vsc-descriptionForeground)]/40">
                          • {participants.length - onlineCount} offline
                        </span>
                      )}
                    </div>

                    <div className="flex border-b border-[var(--vsc-sideBar-border)]">
                      {(["people", "files", "activity"] as const).map((tab) => (
                        <button
                          key={tab}
                          onClick={() => setCollaborationSubTab(tab)}
                          className={`relative flex-1 py-1.5 text-[9px] capitalize transition-colors ${
                            collaborationSubTab === tab
                              ? "text-cyan-300"
                              : "text-[var(--vsc-descriptionForeground)]/60 hover:text-[var(--vsc-foreground)]"
                          }`}
                        >
                          {tab}
                          {collaborationSubTab === tab && (
                            <span className="absolute inset-x-1 bottom-0 h-0.5 rounded bg-cyan-400" />
                          )}
                        </button>
                      ))}
                    </div>

                    {collaborationSubTab === "people" && (
                    <>
                    <div className="space-y-0.5 max-h-[200px] overflow-y-auto">
                      {participants.map((participant) => {
                        const isCurrentUser = isCurrentParticipant(participant);
                        const isSelected = selectedMember?.participant.id === participant.id;

                        return (
                          <div key={participant.id} className="flex min-w-0 items-center rounded pr-1 hover:bg-[var(--vsc-toolbar-hoverBackground)]">
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-expanded={isSelected}
                              onClick={(event) => {
                                if (isSelected) {
                                  setSelectedMember(null);
                                } else {
                                  setSelectedMember({
                                    participant,
                                    anchor: event.currentTarget,
                                  });
                                }
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--vsc-focusBorder)] transition-colors group"
                            >
                              <div className="relative flex-shrink-0">
                                <div className="w-6 h-6 rounded-full bg-[var(--vsc-activityBar-foreground)]/10 flex items-center justify-center">
                                  <span className="text-[8px] font-semibold text-[var(--vsc-foreground)]">
                                    {participant.username.slice(0, 2).toUpperCase()}
                                  </span>
                                </div>
                                <Circle
                                  size={7}
                                  className={`absolute -bottom-0.5 -right-0.5 ${getStatusColor(
                                    participant.status
                                  )} fill-current`}
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <span className="truncate text-[10px] text-[var(--vsc-foreground)]">
                                    {participant.username}
                                    {isCurrentUser && (
                                      <span className="ml-1 text-[8px] text-[var(--vsc-descriptionForeground)]/40">(You)</span>
                                    )}
                                  </span>
                                  {getRoleIcon(participant.role)}
                                  <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/40 capitalize">
                                    {participant.role}
                                  </span>
                                  {participant.isTyping && (
                                    <span className="animate-pulse text-[6px] text-[var(--vsc-foreground)]/50">typing...</span>
                                  )}
                                </div>
                                {participant.currentFile && (
                                  <div className="truncate text-[7px] text-[var(--vsc-descriptionForeground)]/30">
                                    {participant.currentFile}
                                  </div>
                                )}
                              </div>
                            </button>
                            <div
                              ref={getCallMemberAnchorRef(participant.id)}
                              className="relative flex-shrink-0"
                            />
                          </div>
                        );
                      })}

                      {participants.length === 0 && (
                        <div className="text-center py-4 text-[var(--vsc-descriptionForeground)]/30 text-[9px]">No participants</div>
                      )}
                    </div>
                    {selectedMember && selectedMemberDetails && (
                      <MemberProfilePopover
                        participant={selectedMemberDetails}
                        roomId={room.id}
                        anchor={selectedMember.anchor}
                        isCurrentUser={isCurrentParticipant(selectedMemberDetails)}
                        canManage={isOwner}
                        onClose={() => setSelectedMember(null)}
                        onMessage={() => {
                          onCollaborationClick?.();
                          window.dispatchEvent(new Event("c2x:open-room-chat"));
                        }}
                        onChangeRole={(role) =>
                          updateParticipantRole(selectedMemberDetails.id, role)
                        }
                        onRemove={() => removeParticipant(selectedMemberDetails.id)}
                      />
                    )}
                    </>
                    )}

                    {collaborationSubTab === "files" && (
                      <div className="flex min-h-0 flex-1 flex-col gap-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[8px] text-[var(--vsc-descriptionForeground)]/50">
                            {sharedFiles.length ? `${sharedFiles.length} shared entries` : "Shared project"}
                          </span>
                          <div className="flex items-center gap-1">
                            {canEditSharedFiles && (
                              <>
                                <button
                                  onClick={() => void handleCreateSharedEntry("", "file")}
                                  className="rounded p-1 text-[var(--vsc-descriptionForeground)]/60 hover:text-cyan-300"
                                  title="New shared file"
                                >
                                  <FilePlus2 size={12} />
                                </button>
                                <button
                                  onClick={() => void handleCreateSharedEntry("", "folder")}
                                  className="rounded p-1 text-[var(--vsc-descriptionForeground)]/60 hover:text-cyan-300"
                                  title="New shared folder"
                                >
                                  <FolderPlus size={12} />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => void loadSharedFiles()}
                              disabled={sharedFilesLoading}
                              className="rounded p-1 text-[var(--vsc-descriptionForeground)]/60 hover:text-cyan-300 disabled:opacity-40"
                              title="Refresh shared files"
                            >
                              <RefreshCw size={11} className={sharedFilesLoading ? "animate-spin" : ""} />
                            </button>
                          </div>
                        </div>
                        {isOwner && (
                          <>
                            <button
                              onClick={() => setSharedConfirmDialog({ mode: "import" })}
                              disabled={isImportingWorkspace || !fileTree.length}
                              className="w-full rounded border border-cyan-400/20 bg-cyan-400/5 px-2 py-1.5 text-left text-[9px] text-cyan-300 hover:bg-cyan-400/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {isImportingWorkspace ? "Uploading project..." : "Share current project"}
                            </button>
                            <div className="text-[8px] text-[var(--vsc-descriptionForeground)]/50">
                              Maximum 1 MB per text file; 8 MB per imported project.
                            </div>
                          </>
                        )}
                        {sharedFilesError && (
                          <div className="rounded bg-red-500/10 px-2 py-1 text-[8px] text-red-300">
                            {sharedFilesError}
                          </div>
                        )}
                        {sharedFilesNotice && (
                          <div className="rounded bg-green-500/10 px-2 py-1 text-[8px] text-green-300">
                            {sharedFilesNotice}
                          </div>
                        )}
                        {sharedFilesLoading && sharedFiles.length === 0 ? (
                          <div className="py-4 text-center text-[9px] text-[var(--vsc-descriptionForeground)]/50">
                            Loading shared files...
                          </div>
                        ) : sharedFiles.length ? (
                          <div className="min-h-0 flex-1 overflow-y-auto">
                            {sharedTree.map((node) => renderSharedNode(node))}
                          </div>
                        ) : (
                          <div className="py-4 text-center text-[9px] text-[var(--vsc-descriptionForeground)]/50">
                            {isOwner
                                ? "No project shared yet. Import the current project or create shared files."
                                : "The room owner has not shared a project yet."}
                          </div>
                        )}
                        <div className="text-[7px] text-[var(--vsc-descriptionForeground)]/40">
                          Text files up to 1 MB are stored in the room database. Imported projects are limited to 8 MB; credential files and dependency folders are excluded.
                        </div>
                      </div>
                    )}

                    {collaborationSubTab === "activity" && (
                      <div className="min-h-0 flex-1 overflow-hidden">
                        <ActivityTimeline />
                      </div>
                    )}

                    <button
                      onClick={handleLeaveRoom}
                      className="w-full mt-2 py-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[10px] font-medium transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Phone size={12} className="rotate-135" />
                      Leave Meeting
                    </button>
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="space-y-1 px-2 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPreRoomSectionOpen((current) => ({
                            ...current,
                            collaboration: !current.collaboration,
                          }))
                        }
                        className="flex w-full items-center justify-between px-2 py-1 text-[9px] font-semibold tracking-wide text-[var(--vsc-descriptionForeground)]/65 hover:text-[var(--vsc-foreground)]"
                      >
                        <span>COLLABORATION</span>
                        <ChevronDown
                          size={12}
                          className={`transition-transform ${preRoomSectionOpen.collaboration ? "" : "-rotate-90"}`}
                        />
                      </button>
                      {preRoomSectionOpen.collaboration && (
                        <div className="space-y-0.5">
                          {[
                            { id: "home", label: "Home", icon: Home, action: () => onCollaborationClick?.() },
                            { id: "create", label: "Create Room", icon: FilePlus2, action: () => setIsCreateRoomModalOpen(true) },
                            { id: "join", label: "Join Room", icon: Link, action: () => setIsJoinRoomModalOpen(true) },
                          ].map((item) => {
                            const Icon = item.icon;
                            const active = activePreRoomItem === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setActivePreRoomItem(item.id);
                                  item.action();
                                }}
                                className={`flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-[10px] transition-colors ${
                                  active
                                    ? "bg-[var(--vsc-activityBar-foreground)]/12 text-[var(--vsc-foreground)]"
                                    : "text-[var(--vsc-descriptionForeground)]/75 hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)]"
                                }`}
                              >
                                <Icon size={13} className={active ? "text-[var(--vsc-accent-color)]" : ""} />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setPreRoomSectionOpen((current) => ({
                            ...current,
                            rooms: !current.rooms,
                          }))
                        }
                        className="mt-3 flex w-full items-center justify-between px-2 py-1 text-[9px] font-semibold tracking-wide text-[var(--vsc-descriptionForeground)]/65 hover:text-[var(--vsc-foreground)]"
                      >
                        <span>YOUR ROOMS</span>
                        <ChevronDown
                          size={12}
                          className={`transition-transform ${preRoomSectionOpen.rooms ? "" : "-rotate-90"}`}
                        />
                      </button>
                      {preRoomSectionOpen.rooms && (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 px-3 pt-1 text-[9px] text-[var(--vsc-descriptionForeground)]/60">
                            <History size={12} />
                            <span>Recent Rooms</span>
                          </div>
                          {renderPreviousRooms(recentRoomIds)}
                          <div className="flex items-center gap-2 px-3 pt-2 text-[9px] text-[var(--vsc-descriptionForeground)]/60">
                            <Star size={12} />
                            <span>Starred Rooms</span>
                          </div>
                          {renderPreviousRooms(starredRoomIds)}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setPreRoomSectionOpen((current) => ({
                            ...current,
                            personal: !current.personal,
                          }))
                        }
                        className="mt-3 flex w-full items-center justify-between px-2 py-1 text-[9px] font-semibold tracking-wide text-[var(--vsc-descriptionForeground)]/65 hover:text-[var(--vsc-foreground)]"
                      >
                        <span>PERSONAL</span>
                        <ChevronDown
                          size={12}
                          className={`transition-transform ${preRoomSectionOpen.personal ? "" : "-rotate-90"}`}
                        />
                      </button>
                      {preRoomSectionOpen.personal && (
                        <div className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => setActivePreRoomItem("invitations")}
                            className={`flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-[10px] transition-colors ${
                              activePreRoomItem === "invitations"
                                ? "bg-[var(--vsc-activityBar-foreground)]/12 text-[var(--vsc-foreground)]"
                                : "text-[var(--vsc-descriptionForeground)]/75 hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)]"
                            }`}
                          >
                            <Mail size={13} />
                            <span className="flex-1">Invitations</span>
                            {pendingRoomInvitations.filter((invitation) => !invitation.read).length > 0 && (
                              <span className="rounded-full bg-[var(--vsc-accent-color)]/20 px-1.5 py-0.5 text-[8px] text-[var(--vsc-accent-color)]">
                                {pendingRoomInvitations.filter((invitation) => !invitation.read).length}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActivePreRoomItem("settings")}
                            className={`flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-[10px] transition-colors ${
                              activePreRoomItem === "settings"
                                ? "bg-[var(--vsc-activityBar-foreground)]/12 text-[var(--vsc-foreground)]"
                                : "text-[var(--vsc-descriptionForeground)]/75 hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)]"
                            }`}
                          >
                            <Settings size={13} />
                            <span>Settings</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {preRoomError && (
                      <div role="alert" className="mx-3 mt-1 rounded border border-red-500/20 bg-red-500/5 p-2 text-[9px] leading-4 text-red-300">
                        {preRoomError}
                      </div>
                    )}

                    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
                      {activePreRoomItem === "invitations" && (
                        <div className="space-y-2">
                          <div className="text-[10px] font-medium text-[var(--vsc-foreground)]">Pending invitations</div>
                          {pendingRoomInvitations.length === 0 ? (
                            <p className="text-[9px] leading-4 text-[var(--vsc-descriptionForeground)]/55">
                              No pending room invitations.
                            </p>
                          ) : (
                            pendingRoomInvitations.map((invitation) => (
                              <div key={invitation.id} className="rounded border border-[var(--vsc-sideBar-border)] p-2">
                                <div className="truncate text-[10px] font-medium text-[var(--vsc-foreground)]">{invitation.title}</div>
                                <div className="mt-1 text-[9px] leading-4 text-[var(--vsc-descriptionForeground)]/65">{invitation.message}</div>
                                <div className="mt-2 flex gap-2">
                                  <button
                                    type="button"
                                    disabled={invitationActionId === invitation.id}
                                    onClick={() => void acceptRoomInvitation(invitation)}
                                    className="rounded bg-[var(--vsc-accent-color)]/15 px-2 py-1 text-[9px] text-[var(--vsc-accent-color)] hover:bg-[var(--vsc-accent-color)]/25 disabled:opacity-50"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    disabled={invitationActionId === invitation.id}
                                    onClick={() => removeInvitation(invitation.id)}
                                    className="rounded px-2 py-1 text-[9px] text-[var(--vsc-descriptionForeground)]/70 hover:bg-[var(--vsc-toolbar-hoverBackground)] hover:text-[var(--vsc-foreground)] disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}

                      {activePreRoomItem === "settings" && (
                        <div className="space-y-3">
                          <div className="text-[10px] font-medium text-[var(--vsc-foreground)]">Collaboration settings</div>
                          <label className="flex cursor-pointer items-start gap-2 text-[9px] leading-4 text-[var(--vsc-descriptionForeground)]/75">
                            <input
                              type="checkbox"
                              checked={isNotificationSoundEnabled}
                              onChange={(event) => {
                                const enabled = event.target.checked;
                                setIsNotificationSoundEnabled(enabled);
                                localStorage.setItem(
                                  "codesync.notifications.sound",
                                  enabled ? "on" : "off",
                                );
                              }}
                              className="mt-0.5 accent-[var(--vsc-accent-color)]"
                            />
                            <span>Play a sound for new notifications</span>
                          </label>
                        </div>
                      )}

                      {activePreRoomItem === "home" && (
                        <div className="text-[9px] leading-4 text-[var(--vsc-descriptionForeground)]/45">
                          Select Home to view the collaboration workspace.
                        </div>
                      )}
                    </div>
                    <CreateRoomModal
                      isOpen={isCreateRoomModalOpen}
                      onClose={() => setIsCreateRoomModalOpen(false)}
                    />
                    <JoinRoomModal
                      isOpen={isJoinRoomModalOpen}
                      onClose={() => setIsJoinRoomModalOpen(false)}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

{/* ===== CodeSync Hub Sidebar Navigation ===== */}
{activeTab === "hub" && (
  <div className="h-full flex flex-col" style={panelContainerStyle} key="hub-panel">
    <div
      className="flex items-center justify-between px-4 py-2 flex-shrink-0"
      style={panelHeaderStyle}
    >
      <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
        Developer Hub
      </span>
    </div>
    <div className="flex-1 overflow-y-auto">
      {hubContent}
    </div>
  </div>
)}

          {activeTab === "settings" && (
            <div className="p-3 space-y-4">
              <div className="bg-[var(--vsc-toolbar-hoverBackground)] rounded p-4 border border-[var(--vsc-sideBar-border)]">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                      isGuest ? "bg-[var(--vsc-activityBar-inactiveForeground)]/30" : "bg-[var(--vsc-activityBar-foreground)]/20"
                    }`}
                  >
                    <span className={`text-lg font-semibold ${isGuest ? "text-[var(--vsc-activityBar-inactiveForeground)]" : "text-[var(--vsc-activityBar-foreground)]"}`}>
                      {getUserInitials()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--vsc-foreground)] truncate">
                      {getUserDisplayName()}
                      {isGuest && (
                        <span className="ml-2 px-1.5 py-0.5 text-[8px] bg-[var(--vsc-activityBar-inactiveForeground)]/20 text-[var(--vsc-activityBar-inactiveForeground)] rounded-full font-medium">
                          Guest
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[var(--vsc-descriptionForeground)]/70 truncate">
                      {isGuest ? "guest@temporary.local" : user && "email" in user ? user.email : "user@example.com"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--vsc-descriptionForeground)] uppercase tracking-wider px-2 py-1">
                  Preferences
                </div>
                <button
                  className="w-full text-left px-3 py-2 text-xs text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] rounded transition-colors duration-150 flex items-center gap-2"
                  onClick={() => {
                    if (isGuest) navigate("/login");
                  }}
                  title="Open Settings"
                >
                  <Settings size={14} />
                  Settings
                </button>
                <button
                  className="w-full text-left px-3 py-2 text-xs text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] rounded transition-colors duration-150 flex items-center gap-2"
                  onClick={() => {
                    if (isGuest) navigate("/login");
                  }}
                  title="Keyboard Shortcuts"
                >
                  <Settings size={14} />
                  Keyboard Shortcuts
                </button>
                <GitHubIntegrationPanel workspacePath={workspacePath} onCloneRepository={onCloneRepository} />
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 text-xs text-red-500 hover:bg-red-500/10 rounded transition-colors duration-150 flex items-center gap-2 mt-2 border-t border-[var(--vsc-sideBar-border)] pt-2"
                  title="Sign Out"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {isInRoom && room && (
        <RoomCallControl
          roomId={room.id}
          roomName={room.name}
          memberAnchors={participants.flatMap((participant) => {
            const anchor = callMemberAnchors[participant.id];
            return anchor
              ? [{
                  participantId: participant.id,
                  anchor,
                  isLocal: isCurrentParticipant(participant),
                }]
              : [];
          })}
        />
      )}

      <InputModal
        isOpen={sharedEntryDialog !== null}
        title={
          sharedEntryDialog?.mode === "rename"
            ? "Rename shared entry"
            : `Create shared ${sharedEntryDialog?.type || "file"}`
        }
        message={
          sharedEntryDialog?.mode === "rename"
            ? `Enter a new name for "${sharedEntryDialog.entry.name}".`
            : `Enter a name for the new shared ${sharedEntryDialog?.type || "file"}.`
        }
        defaultValue={
          sharedEntryDialog?.mode === "rename" ? sharedEntryDialog.entry.name : ""
        }
        placeholder="Name"
        onClose={() => setSharedEntryDialog(null)}
        onConfirm={(value) => void handleSubmitSharedEntryName(value)}
      />
      <ConfirmDialog
        isOpen={sharedConfirmDialog !== null}
        title={
          sharedConfirmDialog?.mode === "delete"
            ? "Delete shared entry?"
            : "Share current project?"
        }
        message={
          sharedConfirmDialog?.mode === "delete"
            ? `Delete "${sharedConfirmDialog.entry.path}" from this room's shared project?`
            : "Upload this workspace's text files to the room database? Common dependency/build folders and credential files are skipped."
        }
        confirmLabel={sharedConfirmDialog?.mode === "delete" ? "Delete" : "Share project"}
        destructive={sharedConfirmDialog?.mode === "delete"}
        onCancel={() => setSharedConfirmDialog(null)}
        onConfirm={() => void handleConfirmSharedAction()}
      />

      {isOpen && (
        <div
          onMouseDown={() => setIsResizing(true)}
          className={`absolute top-0 bottom-0 w-1 cursor-col-resize z-20 hover:bg-[var(--vsc-focusBorder)]/50 transition-colors ${
            isResizing ? "bg-[var(--vsc-focusBorder)]" : "bg-transparent"
          }`}
          style={{ right: "-2px" }}
        />
      )}
    </div>
  );
};

export default Sidebar;