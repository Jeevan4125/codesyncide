import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Copy,
  Crown,
  MessageSquare,
  Shield,
  User,
  UserMinus,
  X,
} from "lucide-react";
import { collaborationApi } from "../services/collaborationApi";
import type { Participant, ParticipantProfile } from "../types";

interface MemberProfilePopoverProps {
  participant: Participant;
  roomId: string;
  anchor: HTMLElement;
  isCurrentUser: boolean;
  canManage: boolean;
  onClose: () => void;
  onMessage: () => void;
  onChangeRole: (role: "editor" | "viewer") => Promise<void>;
  onRemove: () => Promise<void>;
}

const MemberProfilePopover: React.FC<MemberProfilePopoverProps> = ({
  participant,
  roomId,
  anchor,
  isCurrentUser,
  canManage,
  onClose,
  onMessage,
  onChangeRole,
  onRemove,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [position, setPosition] = useState({ left: 8, top: 8 });
  const [showProfile, setShowProfile] = useState(false);
  const [profile, setProfile] = useState<ParticipantProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [showPermissions, setShowPermissions] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useLayoutEffect(() => {
    const updatePosition = () => {
      const anchorRect = anchor.getBoundingClientRect();
      const popoverRect = popoverRef.current?.getBoundingClientRect();
      const width = popoverRect?.width || 280;
      const height = popoverRect?.height || 300;
      const preferredLeft = anchorRect.right + 8;
      const left = preferredLeft + width <= window.innerWidth - 8
        ? preferredLeft
        : anchorRect.left - width - 8;
      setPosition({
        left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
        top: Math.max(8, Math.min(anchorRect.top, window.innerHeight - height - 8)),
      });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [
    anchor,
    confirmRemoval,
    error,
    profile,
    profileLoading,
    showPermissions,
    showProfile,
  ]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", closeOnEscape, true);
    popoverRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.removeEventListener("keydown", closeOnEscape, true);
      if (popoverRef.current?.contains(document.activeElement)) anchor.focus();
    };
  }, [anchor]);

  const keepFocusInside = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = popoverRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const copyMemberId = async () => {
    try {
      await navigator.clipboard.writeText(participant.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (copyError) {
      console.error("Could not copy member ID:", copyError);
      setError("Could not copy the member ID.");
    }
  };

  const toggleProfile = async () => {
    if (showProfile) {
      setShowProfile(false);
      return;
    }

    setShowProfile(true);
    if (profile) return;

    setProfileLoading(true);
    setError(null);
    try {
      const response = await collaborationApi.getParticipantProfile(
        roomId,
        participant.id,
      );
      setProfile(response.data);
    } catch (profileError) {
      setError(
        profileError instanceof Error
          ? profileError.message
          : "Could not load member profile.",
      );
    } finally {
      setProfileLoading(false);
    }
  };

  const changeRole = async (role: "editor" | "viewer") => {
    setPending(true);
    setError(null);
    try {
      await onChangeRole(role);
      setShowPermissions(false);
      onClose();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Could not update role.");
    } finally {
      setPending(false);
    }
  };

  const removeMember = async () => {
    setPending(true);
    setError(null);
    try {
      await onRemove();
      onClose();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Could not remove this member.");
    } finally {
      setPending(false);
    }
  };

  const statusText = participant.status[0].toUpperCase() + participant.status.slice(1);
  const formatDate = (value?: Date | string | null) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
  };
  const joinedAt = formatDate(participant.joinedAt);
  const lastActive = formatDate(participant.lastActive);
  const accountCreatedAt = formatDate(profile?.accountCreatedAt);
  const safeCurrentFile = participant.currentFile?.split(/[\\/]/).pop();

  return createPortal(
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[80] cursor-default"
        onClick={onClose}
      />
      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${participant.username} member profile`}
        className="fixed z-[81] w-[280px] max-w-[calc(100vw-16px)] max-h-[min(80vh,520px)] overflow-y-auto rounded-md border border-[var(--vsc-menu-border)] bg-[var(--vsc-menu-background)] p-3 text-[var(--vsc-menu-foreground)] shadow-2xl"
        style={{ left: position.left, top: position.top }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();
          keepFocusInside(event);
        }}
      >
        <div className="flex items-start gap-2.5">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--vsc-menu-selection-background)]/20 text-xs font-semibold text-[var(--vsc-menu-selection-foreground)]">
            {participant.username.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-[var(--vsc-menu-foreground)]">{participant.username}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[var(--vsc-descriptionForeground)]">
              <span className={`h-1.5 w-1.5 rounded-full ${
                participant.status === "online" ? "bg-green-500" :
                  participant.status === "away" ? "bg-yellow-500" : "bg-gray-500"
              }`} />
              {statusText}
              <span className="text-[var(--vsc-descriptionForeground)]">|</span>
              {participant.role === "owner" ? <Crown size={11} className="text-[var(--vsc-accent-color)]" /> :
                participant.role === "editor" ? <Shield size={11} className="text-[var(--vsc-accent-color)]" /> :
                  <User size={11} />}
              <span>{participant.role[0].toUpperCase() + participant.role.slice(1)}</span>
              {isCurrentUser && <span>(you)</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-menu-selection-background)]/20 hover:text-[var(--vsc-menu-selection-foreground)]"
            aria-label="Close profile"
          >
            <X size={14} />
          </button>
        </div>

        <div className="my-3 border-t border-[var(--vsc-menu-border)]" />
        <div className="space-y-2 text-[10px]">
          {joinedAt && <div><span className="text-[var(--vsc-descriptionForeground)]">Joined</span><div className="mt-0.5">{joinedAt}</div></div>}
          {lastActive && <div><span className="text-[var(--vsc-descriptionForeground)]">Last active</span><div className="mt-0.5">{lastActive}</div></div>}
          {safeCurrentFile && <div><span className="text-[var(--vsc-descriptionForeground)]">Current file</span><div className="mt-0.5 truncate">{safeCurrentFile}</div></div>}
          {!joinedAt && !lastActive && !safeCurrentFile && (
            <div className="text-[var(--vsc-descriptionForeground)]">No additional member details are available.</div>
          )}
        </div>

        <div className="my-3 border-t border-[var(--vsc-menu-border)]" />
        {!isCurrentUser && (
          <button
            type="button"
            onClick={() => { onClose(); onMessage(); }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] hover:bg-[var(--vsc-menu-selection-background)]/20 hover:text-[var(--vsc-menu-selection-foreground)]"
          >
            <MessageSquare size={13} />
            Message in room chat
          </button>
        )}
        <button
          type="button"
          onClick={() => void toggleProfile()}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] hover:bg-[var(--vsc-menu-selection-background)]/20 hover:text-[var(--vsc-menu-selection-foreground)]"
        >
          <User size={13} />
          {showProfile ? "Hide profile details" : "View profile"}
        </button>
        {showProfile && (
          <div className="mt-1 rounded border border-[var(--vsc-menu-border)] bg-[var(--vsc-editor-background)] p-2 text-[10px]">
            {profileLoading ? (
              <div role="status" className="text-[var(--vsc-descriptionForeground)]">Loading profile...</div>
            ) : profile ? (
              <>
                <div className="font-medium text-[var(--vsc-menu-foreground)]">{profile.displayName}</div>
                {profile.username && <div className="mt-1"> @{profile.username}</div>}
                {profile.isVerified && <div className="mt-1 text-[var(--vsc-accent-color)]">Verified account</div>}
                {accountCreatedAt && (
                  <div className="mt-2">
                    <span className="text-[var(--vsc-descriptionForeground)]">Account created</span>
                    <div className="mt-0.5">{accountCreatedAt}</div>
                  </div>
                )}
                <div className="mt-2">
                  <span className="text-[var(--vsc-descriptionForeground)]">Room member ID</span>
                  <div className="mt-0.5 break-all font-mono">{profile.memberId}</div>
                </div>
                <div className="mt-2 text-[var(--vsc-descriptionForeground)]">Private account details are not shared with room members.</div>
              </>
            ) : (
              <div className="text-[var(--vsc-descriptionForeground)]">Profile details could not be loaded. Close and reopen this section to retry.</div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => void copyMemberId()}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] hover:bg-[var(--vsc-menu-selection-background)]/20 hover:text-[var(--vsc-menu-selection-foreground)]"
        >
          {copied ? <Check size={13} className="text-green-500" /> : <Copy size={13} />}
          {copied ? "Member ID copied" : "Copy member ID"}
        </button>

        {canManage && participant.role !== "owner" && (
          <>
            <button
              type="button"
              onClick={() => setShowPermissions((open) => !open)}
              className="mt-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] hover:bg-[var(--vsc-menu-selection-background)]/20 hover:text-[var(--vsc-menu-selection-foreground)]"
            >
              <Shield size={13} />
              Manage permissions
            </button>
            {showPermissions && (
              <div className="mt-1 rounded border border-[var(--vsc-menu-border)] bg-[var(--vsc-editor-background)] p-2">
                <div className="mb-1.5 text-[10px] text-[var(--vsc-descriptionForeground)]">Room role</div>
                <button
                  type="button"
                  disabled={pending || participant.role === "editor"}
                  onClick={() => void changeRole("editor")}
                  className="w-full rounded px-2 py-1.5 text-left text-[10px] hover:bg-[var(--vsc-menu-selection-background)]/20 disabled:opacity-40"
                >
                  Editor - may edit supported collaborative code
                </button>
                <button
                  type="button"
                  disabled={pending || participant.role === "viewer"}
                  onClick={() => void changeRole("viewer")}
                  className="w-full rounded px-2 py-1.5 text-left text-[10px] hover:bg-[var(--vsc-menu-selection-background)]/20 disabled:opacity-40"
                >
                  Viewer - view-only role
                </button>
                    <div className="mt-1 text-[9px] text-[var(--vsc-descriptionForeground)]">
                      Only the room owner can change roles. No separate project permission switches are configured.
                    </div>
              </div>
            )}
            {!confirmRemoval ? (
              <button
                type="button"
                onClick={() => setConfirmRemoval(true)}
                className="mt-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-[var(--vsc-error-foreground)] hover:bg-[var(--vsc-error-foreground)]/10"
              >
                <UserMinus size={13} />
                Remove from room
              </button>
            ) : (
              <div className="mt-2 rounded border border-[var(--vsc-error-foreground)]/30 bg-[var(--vsc-error-foreground)]/5 p-2">
                <div className="text-[10px] text-[var(--vsc-menu-foreground)]">Remove {participant.username} from this room?</div>
                <div className="mt-1 text-[9px] text-[var(--vsc-descriptionForeground)]">This removes only their membership in this collaboration room.</div>
                <div className="mt-2 flex justify-end gap-2">
                  <button type="button" disabled={pending} onClick={() => setConfirmRemoval(false)} className="rounded px-2 py-1 text-[10px] hover:bg-[var(--vsc-menu-selection-background)]/20">Cancel</button>
                  <button type="button" disabled={pending} onClick={() => void removeMember()} className="rounded bg-[var(--vsc-error-foreground)] px-2 py-1 text-[10px] text-[var(--vsc-menu-selection-foreground)] hover:opacity-90 disabled:opacity-50">{pending ? "Removing..." : "Remove"}</button>
                </div>
              </div>
            )}
          </>
        )}
        {error && <div role="alert" className="mt-2 text-[10px] text-[var(--vsc-error-foreground)]">{error}</div>}
      </div>
    </>,
    document.body,
  );
};

export default MemberProfilePopover;
