import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  CameraOff,
  Headphones,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Signal,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from "lucide-react";
import {
  ConnectionState,
  Participant,
  RemoteAudioTrack,
  Room,
  RoomEvent,
  Track,
} from "livekit-client";
import { useAuth } from "../../../components/AuthContext";
import { collaborationApi } from "../services/collaborationApi";

interface RoomCallControlProps {
  roomId: string | null;
  roomName: string | null;
  memberAnchors: Array<{ participantId: string; anchor: HTMLElement; isLocal: boolean }>;
}

interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

const getErrorMessage = (error: unknown) => {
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
  return error instanceof Error ? error.message : "The call could not be started.";
};

const VideoTile: React.FC<{
  participant: Participant;
  isLocal: boolean;
  revision: number;
}> = ({ participant, isLocal, revision }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoTrack = useMemo(() => {
    void revision;
    return participant
      .getTrackPublications()
      .find(
        (publication) =>
          publication.source === Track.Source.Camera &&
          publication.track &&
          !publication.isMuted,
      )?.track;
  }, [participant, revision]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoTrack) return;
    videoTrack.attach(video);
    video.muted = true;
    video.playsInline = true;
    void video.play().catch((error: unknown) => {
      console.warn("Video playback could not start:", error);
    });
    return () => {
      videoTrack.detach(video);
      video.pause();
      video.srcObject = null;
    };
  }, [isLocal, videoTrack]);

  const cameraEnabled = participant.isCameraEnabled && Boolean(videoTrack);
  const quality = participant.connectionQuality;
  const QualityIcon =
    quality === "excellent"
      ? SignalHigh
      : quality === "good"
        ? SignalMedium
        : quality === "poor" || quality === "lost"
          ? SignalLow
          : Signal;

  return (
    <div className="relative min-h-[112px] overflow-hidden rounded border border-[var(--vsc-panel-border)] bg-[var(--vsc-editor-background)]">
      {cameraEnabled ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
          aria-label={`${participant.name || participant.identity} camera`}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[var(--vsc-descriptionForeground)]">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--vsc-menu-selection-background)]/20 text-sm font-semibold text-[var(--vsc-menu-foreground)]">
            {(participant.name || participant.identity).slice(0, 2).toUpperCase()}
          </div>
          <span className="flex items-center gap-1 text-[10px]">
            <CameraOff size={12} /> Camera off
          </span>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-2 py-1 text-[10px] text-white">
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {participant.isMicrophoneEnabled ? <Mic size={11} /> : <MicOff size={11} />}
          <span className="truncate">
            {participant.name || participant.identity}
            {isLocal ? " (you)" : ""}
          </span>
        </span>
        <QualityIcon size={12} aria-label={`Connection quality: ${quality}`} />
      </div>
    </div>
  );
};

const RemoteAudio: React.FC<{
  track: RemoteAudioTrack;
  onPlaybackBlocked: () => void;
}> = ({ track, onPlaybackBlocked }) => {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    track.attach(audio);
    audio.autoplay = true;
    audio.muted = false;
    void audio.play().catch((error: unknown) => {
      console.warn("Remote audio autoplay was blocked:", error);
      onPlaybackBlocked();
    });
    return () => {
      track.detach(audio);
      audio.pause();
      audio.srcObject = null;
    };
  }, [onPlaybackBlocked, track]);

  return <audio ref={audioRef} autoPlay />;
};

const RoomCallControl: React.FC<RoomCallControlProps> = ({
  roomId,
  roomName,
  memberAnchors,
}) => {
  const { isGuest } = useAuth();
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Disconnected,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [panelPosition, setPanelPosition] = useState<{ left: number; top: number } | null>(null);
  const [panelSize, setPanelSize] = useState({ width: 440, height: 420 });
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [microphones, setMicrophones] = useState<MediaDeviceOption[]>([]);
  const [cameras, setCameras] = useState<MediaDeviceOption[]>([]);
  const [selectedMicrophone, setSelectedMicrophone] = useState("");
  const [selectedCamera, setSelectedCamera] = useState("");
  const [cameraError, setCameraError] = useState(false);
  const callPanelRef = useRef<HTMLElement>(null);
  const expandedPanelPositionRef = useRef<{ left: number; top: number } | null>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const resizeStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const activeRoomRef = useRef<Room | null>(null);
  const joinedRoomIdRef = useRef<string | null>(null);
  const currentRoomIdRef = useRef(roomId);
  currentRoomIdRef.current = roomId;
  const refreshRevision = useCallback(() => setRevision((value) => value + 1), []);
  const onPlaybackBlocked = useCallback(() => setAudioBlocked(true), []);

  const toggleCollapsed = () => {
    if (!collapsed) {
      const currentPosition = panelPosition ?? {
        left: Math.max(12, window.innerWidth - 356 - panelSize.width),
        top: Math.max(12, window.innerHeight - 16 - panelSize.height),
      };
      expandedPanelPositionRef.current = currentPosition;
      const dockWidth = Math.min(334, window.innerWidth - 24);
      setPanelPosition({
        left: (window.innerWidth - dockWidth) / 2,
        top: Math.max(12, window.innerHeight - 52),
      });
      setCollapsed(true);
      return;
    }

    setCollapsed(false);
    const expandedPosition = expandedPanelPositionRef.current;
    setPanelPosition(
      expandedPosition
        ? {
            left: Math.max(
              12,
              Math.min(expandedPosition.left, window.innerWidth - panelSize.width - 12),
            ),
            top: Math.max(
              12,
              Math.min(expandedPosition.top, window.innerHeight - panelSize.height - 12),
            ),
          }
        : null,
    );
  };

  useEffect(() => {
    if (!activeRoom || panelPosition) return;
    const width = Math.min(440, window.innerWidth - 24);
    const height = Math.min(420, window.innerHeight - 32);
    const rightOffset = window.innerWidth >= 768 ? 356 : 12;
    setPanelSize({ width, height });
    setPanelPosition({
      left: Math.max(12, window.innerWidth - rightOffset - width),
      top: Math.max(12, window.innerHeight - 16 - height),
    });
  }, [activeRoom, panelPosition]);

  useEffect(() => {
    const clampPanel = () => {
      const width = collapsed
        ? Math.min(334, window.innerWidth - 24)
        : Math.min(panelSize.width, Math.max(280, window.innerWidth - 24));
      const height = collapsed
        ? 40
        : Math.min(panelSize.height, Math.max(220, window.innerHeight - 24));
      if (!collapsed) setPanelSize({ width, height });
      setPanelPosition((position) =>
        position
          ? {
              left: Math.max(12, Math.min(position.left, window.innerWidth - width - 12)),
              top: Math.max(12, Math.min(position.top, window.innerHeight - height - 12)),
            }
          : null,
      );
    };
    window.addEventListener("resize", clampPanel);
    return () => window.removeEventListener("resize", clampPanel);
  }, [collapsed, panelSize.height, panelSize.width]);

  const beginPanelDrag = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const rect = callPanelRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const panel = callPanelRef.current;
    if (panel) panel.style.willChange = "transform";
    dragStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: rect.left,
      top: rect.top,
    };
  };

  const movePanelDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const width = callPanelRef.current?.offsetWidth || panelSize.width;
    const height = callPanelRef.current?.offsetHeight || 44;
    const left = Math.max(
      0,
      Math.min(window.innerWidth - width, drag.left + event.clientX - drag.x),
    );
    const top = Math.max(
      0,
      Math.min(window.innerHeight - height, drag.top + event.clientY - drag.y),
    );
    if (callPanelRef.current) {
      callPanelRef.current.style.transform = `translate3d(${left - drag.left}px, ${top - drag.top}px, 0)`;
    }
  };

  const endPanelDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const width = callPanelRef.current?.offsetWidth || panelSize.width;
    const height = callPanelRef.current?.offsetHeight || 44;
    const position = {
      left: Math.max(
        0,
        Math.min(window.innerWidth - width, drag.left + event.clientX - drag.x),
      ),
      top: Math.max(
        0,
        Math.min(window.innerHeight - height, drag.top + event.clientY - drag.y),
      ),
    };
    if (callPanelRef.current) {
      callPanelRef.current.style.transform = "";
      callPanelRef.current.style.willChange = "";
    }
    dragStartRef.current = null;
    setPanelPosition(position);
  };

  const beginPanelResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = callPanelRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: rect.width,
      height: rect.height,
    };
  };

  const resizePanel = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    setPanelSize({
      width: Math.max(280, Math.min(window.innerWidth - (panelPosition?.left || 0) - 12, start.width + event.clientX - start.x)),
      height: Math.max(220, Math.min(window.innerHeight - (panelPosition?.top || 0) - 12, start.height + event.clientY - start.y)),
    });
  };

  const endPanelResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (resizeStartRef.current?.pointerId === event.pointerId) resizeStartRef.current = null;
  };

  const refreshDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicrophones(
        devices
          .filter((device) => device.kind === "audioinput")
          .map(({ deviceId, label }, index) => ({
            deviceId,
            label: label || `Microphone ${index + 1}`,
          })),
      );
      setCameras(
        devices
          .filter((device) => device.kind === "videoinput")
          .map(({ deviceId, label }, index) => ({
            deviceId,
            label: label || `Camera ${index + 1}`,
          })),
      );
    } catch (deviceError) {
      console.error("Could not enumerate call devices:", deviceError);
      setError("Could not list microphone and camera devices.");
    }
  }, []);

  useEffect(() => {
    if (!activeRoom) return;
    const updateCallState = () => {
      setConnectionState(activeRoom.state);
      setMicrophoneEnabled(activeRoom.localParticipant.isMicrophoneEnabled);
      setCameraEnabled(activeRoom.localParticipant.isCameraEnabled);
      if (activeRoom.state === ConnectionState.Disconnected) {
        setError("The call disconnected. Leave the call, then join again to reconnect.");
      }
      refreshRevision();
    };
    const eventNames = [
      RoomEvent.Disconnected,
      RoomEvent.ConnectionStateChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ConnectionQualityChanged,
      RoomEvent.AudioPlaybackStatusChanged,
    ];
    eventNames.forEach((eventName) => activeRoom.on(eventName, updateCallState));
    updateCallState();
    return () => {
      eventNames.forEach((eventName) => activeRoom.off(eventName, updateCallState));
    };
  }, [activeRoom, refreshRevision]);

  useEffect(() => {
    if (activeRoom) void refreshDevices();
  }, [activeRoom, refreshDevices]);

  useEffect(() => {
    if (!activeRoom) return;
    const onDeviceChange = () => void refreshDevices();
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () =>
      navigator.mediaDevices.removeEventListener("devicechange", onDeviceChange);
  }, [activeRoom, refreshDevices]);

  useEffect(() => {
    return () => {
      currentRoomIdRef.current = null;
      const room = activeRoomRef.current;
      activeRoomRef.current = null;
      if (room) void room.disconnect(true);
    };
  }, []);

  const leaveCall = useCallback(async () => {
    const room = activeRoomRef.current;
    activeRoomRef.current = null;
    joinedRoomIdRef.current = null;
    setActiveRoom(null);
    setConnectionState(ConnectionState.Disconnected);
    setMicrophoneEnabled(false);
    setCameraEnabled(false);
    setAudioBlocked(false);
    setError(null);
    if (room) await room.disconnect(true);
  }, []);

  useEffect(() => {
    if (joinedRoomIdRef.current && joinedRoomIdRef.current !== roomId) {
      void leaveCall();
    }
  }, [leaveCall, roomId]);

  const connectAndEnable = async (media: "microphone" | "camera") => {
    if (!roomId || isGuest || busy) return;
    setBusy(true);
    setError(null);
    setCameraError(false);
    setConnectionState(ConnectionState.Connecting);
    const previousRoom = activeRoomRef.current;
    if (previousRoom) await previousRoom.disconnect(true);
    setActiveRoom(null);
    const room = new Room({ adaptiveStream: true, dynacast: true });
    activeRoomRef.current = room;
    try {
      const response = await collaborationApi.getCallToken(roomId);
      if (currentRoomIdRef.current !== roomId) {
        throw new Error("The collaboration room changed before the call connected.");
      }
      await room.connect(response.data.serverUrl, response.data.token, {
        autoSubscribe: true,
      });
      if (currentRoomIdRef.current !== roomId) {
        await room.disconnect(true);
        throw new Error("The collaboration room changed before the call connected.");
      }
      joinedRoomIdRef.current = roomId;
      setActiveRoom(room);
      setConnectionState(room.state);
      try {
        await room.startAudio();
      } catch (playbackError) {
        console.warn("Audio playback needs user interaction:", playbackError);
        setAudioBlocked(true);
      }
      if (media === "microphone") {
        await room.localParticipant.setMicrophoneEnabled(true, {
          deviceId: selectedMicrophone || undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        });
        setMicrophoneEnabled(room.localParticipant.isMicrophoneEnabled);
        void refreshDevices();
      } else {
        await room.localParticipant.setCameraEnabled(true, {
          deviceId: selectedCamera || undefined,
          frameRate: 24,
        });
        setCameraEnabled(room.localParticipant.isCameraEnabled);
        void refreshDevices();
      }
      refreshRevision();
    } catch (joinError) {
      console.error("Could not join collaboration call:", joinError);
      setError(getErrorMessage(joinError));
      if (media === "camera") setCameraError(true);
      if (room.state !== ConnectionState.Connected) {
        activeRoomRef.current = null;
        await room.disconnect(true).catch((disconnectError: unknown) => {
          console.error("Could not clean up failed call connection:", disconnectError);
        });
        setConnectionState(ConnectionState.Disconnected);
      } else {
        setActiveRoom(room);
        setConnectionState(room.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleMicrophone = async () => {
    if (!activeRoom || activeRoom.state === ConnectionState.Disconnected) {
      await connectAndEnable("microphone");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const enabled = !activeRoom.localParticipant.isMicrophoneEnabled;
      await activeRoom.localParticipant.setMicrophoneEnabled(
        enabled,
        enabled
          ? {
              deviceId: selectedMicrophone || undefined,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : undefined,
      );
      setMicrophoneEnabled(enabled);
      refreshRevision();
      if (enabled) void refreshDevices();
    } catch (micError) {
      console.error("Could not change microphone state:", micError);
      setError(getErrorMessage(micError));
    } finally {
      setBusy(false);
    }
  };

  const toggleCamera = async () => {
    if (!activeRoom || activeRoom.state === ConnectionState.Disconnected) {
      await connectAndEnable("camera");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    setCameraError(false);
    try {
      const enabled = !activeRoom.localParticipant.isCameraEnabled;
      await activeRoom.localParticipant.setCameraEnabled(
        enabled,
        enabled
          ? { deviceId: selectedCamera || undefined, frameRate: 24 }
          : undefined,
      );
      setCameraEnabled(enabled);
      refreshRevision();
      if (enabled) void refreshDevices();
    } catch (videoError) {
      console.error("Could not change camera state:", videoError);
      setCameraError(true);
      setError(getErrorMessage(videoError));
    } finally {
      setBusy(false);
    }
  };

  const enableAudioPlayback = async () => {
    if (!activeRoom) return;
    try {
      await activeRoom.startAudio();
      setAudioBlocked(false);
    } catch (playbackError) {
      console.error("Could not enable remote audio playback:", playbackError);
      setError("Audio playback is still blocked. Check your browser audio permissions.");
    }
  };

  const changeDevice = async (
    kind: "audioinput" | "videoinput",
    deviceId: string,
  ) => {
    if (!activeRoom) {
      if (kind === "audioinput") setSelectedMicrophone(deviceId);
      else setSelectedCamera(deviceId);
      return;
    }
    const isEnabled =
      kind === "audioinput"
        ? activeRoom.localParticipant.isMicrophoneEnabled
        : activeRoom.localParticipant.isCameraEnabled;
    if (!isEnabled) {
      if (kind === "audioinput") setSelectedMicrophone(deviceId);
      else setSelectedCamera(deviceId);
      return;
    }
    try {
      const switched = await activeRoom.switchActiveDevice(kind, deviceId);
      if (!switched) {
        throw new Error("The selected device could not be activated.");
      }
      if (kind === "audioinput") setSelectedMicrophone(deviceId);
      else setSelectedCamera(deviceId);
    } catch (deviceError) {
      console.error("Could not switch call device:", deviceError);
      setError(getErrorMessage(deviceError));
    }
  };

  const participants = useMemo(() => {
    if (!activeRoom) return [];
    return [
      activeRoom.localParticipant,
      ...activeRoom.remoteParticipants.values(),
    ];
  }, [activeRoom, revision]);

  const remoteAudioTracks = useMemo(() => {
    if (!activeRoom) return [];
    return Array.from(activeRoom.remoteParticipants.values()).flatMap(
      (participant) =>
        Array.from(participant.audioTrackPublications.values())
          .filter(
            (publication) =>
              publication.source === Track.Source.Microphone &&
              publication.isSubscribed &&
              publication.track instanceof RemoteAudioTrack &&
              !publication.isMuted,
          )
          .map((publication) => ({
            identity: participant.identity,
            track: publication.track as RemoteAudioTrack,
          })),
    );
  }, [activeRoom, revision]);

  const qualityLabel =
    activeRoom?.localParticipant.connectionQuality === "excellent"
      ? "Excellent connection"
      : activeRoom?.localParticipant.connectionQuality === "good"
        ? "Good connection"
        : activeRoom?.localParticipant.connectionQuality === "poor"
          ? "Poor connection"
          : "Connection quality unknown";
  const stateLabel =
    connectionState === ConnectionState.Connected
      ? "Connected"
      : connectionState === ConnectionState.Reconnecting ||
          connectionState === ConnectionState.SignalReconnecting
        ? "Reconnecting"
        : connectionState === ConnectionState.Disconnected
          ? "Disconnected"
          : "Connecting";

  return (
    <>
      {memberAnchors.map(({ participantId, anchor, isLocal }) => {
        const mediaParticipant = isLocal
          ? activeRoom?.localParticipant
          : activeRoom?.getParticipantByIdentity(`participant-${participantId}`);
        const memberMicEnabled = Boolean(mediaParticipant?.isMicrophoneEnabled);
        const memberCameraEnabled = Boolean(mediaParticipant?.isCameraEnabled);
        return createPortal(
          <>
            <div
              key={participantId}
              className="ml-auto flex flex-shrink-0 items-center gap-0.5"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                disabled={!isLocal || busy || isGuest || !roomId}
                onClick={() => void toggleMicrophone()}
                aria-label={
                  isLocal
                    ? memberMicEnabled
                      ? "Mute your microphone"
                      : "Enable your microphone"
                    : `${memberMicEnabled ? "Microphone active for" : "Microphone muted or not in call for"} ${mediaParticipant?.name || participantId}`
                }
                title={
                  isLocal
                    ? isGuest
                      ? "Sign in to use voice calls"
                      : memberMicEnabled
                        ? "Mute microphone"
                        : "Enable microphone and join room call"
                    : memberMicEnabled
                      ? "Microphone active"
                      : "Microphone muted or not in call"
                }
                className={`rounded p-1 ${
                  memberMicEnabled
                    ? "text-[var(--vsc-accent-color)]"
                    : "text-[var(--vsc-descriptionForeground)]"
                } hover:bg-[var(--vsc-menu-selection-background)]/20 disabled:cursor-default disabled:opacity-80`}
              >
                {isLocal && busy ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : memberMicEnabled ? (
                  <Mic size={12} />
                ) : (
                  <MicOff size={12} />
                )}
              </button>
              <button
                type="button"
                disabled={!isLocal || busy || isGuest || !roomId}
                onClick={() => void toggleCamera()}
                aria-label={
                  isLocal
                    ? memberCameraEnabled
                      ? "Turn your camera off"
                      : "Enable your camera"
                    : `${memberCameraEnabled ? "Camera active for" : "Camera off or not in call for"} ${mediaParticipant?.name || participantId}`
                }
                title={
                  isLocal
                    ? isGuest
                      ? "Sign in to use video calls"
                      : memberCameraEnabled
                        ? "Turn camera off"
                        : "Enable camera and join room call"
                    : memberCameraEnabled
                      ? "Camera active"
                      : "Camera off or not in call"
                }
                className={`rounded p-1 ${
                  memberCameraEnabled
                    ? "text-[var(--vsc-accent-color)]"
                    : "text-[var(--vsc-descriptionForeground)]"
                } hover:bg-[var(--vsc-menu-selection-background)]/20 disabled:cursor-default disabled:opacity-80`}
              >
                {isLocal && busy ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : memberCameraEnabled ? (
                  <Camera size={12} />
                ) : (
                  <CameraOff size={12} />
                )}
              </button>
            </div>
            {isLocal && error && (
              <div
                role="alert"
                className="absolute right-0 top-full z-[75] mt-1 w-48 rounded border border-[var(--vsc-error-foreground)]/40 bg-[var(--vsc-menu-background)] p-2 text-[9px] text-[var(--vsc-error-foreground)] shadow-lg"
              >
                {error}
              </div>
            )}
          </>,
          anchor,
        );
      })}
      {activeRoom &&
        createPortal(
          <section
            ref={callPanelRef}
            aria-label="Room voice and video call"
            className="fixed z-[70] flex max-h-[calc(100vh-24px)] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-lg border border-[var(--vsc-panel-border)] bg-[var(--vsc-menu-background)] text-[var(--vsc-menu-foreground)] shadow-2xl"
            style={{
              left: panelPosition?.left ?? Math.max(12, window.innerWidth - 356 - panelSize.width),
              top: panelPosition?.top ?? Math.max(12, window.innerHeight - 16 - panelSize.height),
              width: collapsed
                ? Math.min(334, window.innerWidth - 24)
                : panelSize.width,
              height: collapsed ? 40 : panelSize.height,
              borderRadius: collapsed ? 9999 : 8,
              transition:
                "left 650ms cubic-bezier(0.22, 1, 0.36, 1), top 650ms cubic-bezier(0.22, 1, 0.36, 1), width 550ms cubic-bezier(0.22, 1, 0.36, 1), height 550ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 550ms ease, box-shadow 550ms ease",
            }}
          >
            <div className="sr-only">
              {remoteAudioTracks.map(({ identity, track }) => (
                <RemoteAudio
                  key={`${identity}:${track.sid}`}
                  track={track}
                  onPlaybackBlocked={onPlaybackBlocked}
                />
              ))}
            </div>
            <header
              onPointerDown={beginPanelDrag}
              onPointerMove={movePanelDrag}
              onPointerUp={endPanelDrag}
              onPointerCancel={endPanelDrag}
              onDoubleClick={(event) => {
                if (!(event.target as HTMLElement).closest("button")) {
                  toggleCollapsed();
                }
              }}
              className={`flex shrink-0 cursor-move touch-none select-none items-center gap-2 px-3 py-2 active:cursor-grabbing ${
                collapsed ? "" : "border-b border-[var(--vsc-panel-border)]"
              }`}
              title="Drag to move · Double-click to collapse or expand"
            >
              <span className="min-w-0 flex-1 truncate text-xs font-medium">
                {roomName || "Room call"}
              </span>
              <span className="flex items-center gap-1 text-[10px] text-[var(--vsc-descriptionForeground)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    connectionState === ConnectionState.Connected
                      ? "bg-green-500"
                      : connectionState === ConnectionState.Reconnecting ||
                          connectionState === ConnectionState.SignalReconnecting
                        ? "bg-yellow-500"
                        : "bg-[var(--vsc-error-foreground)]"
                  }`}
                />
                {stateLabel}
              </span>
              <button
                type="button"
                onClick={toggleCollapsed}
                className="rounded p-1 text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-menu-selection-background)]/20"
                aria-label={collapsed ? "Expand call" : "Minimize call"}
                title={collapsed ? "Expand call" : "Minimize call"}
              >
                {collapsed ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
              </button>
            </header>

            {!collapsed && (
              <>
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
                  {audioBlocked && (
                    <button
                      type="button"
                      onClick={() => void enableAudioPlayback()}
                      className="flex items-center justify-center gap-2 rounded border border-[var(--vsc-focus-border)] px-2 py-1.5 text-[10px] hover:bg-[var(--vsc-menu-selection-background)]/20"
                    >
                      <Headphones size={13} /> Enable incoming audio
                    </button>
                  )}
                  {cameraError && (
                    <div className="text-[10px] text-[var(--vsc-error-foreground)]">
                      Camera could not be started. Check browser permission and device availability.
                    </div>
                  )}
                  <div className="call-members-scroll grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto">
                    {participants.map((participant) => (
                      <VideoTile
                        key={participant.identity}
                        participant={participant}
                        isLocal={participant === activeRoom.localParticipant}
                        revision={revision}
                      />
                    ))}
                    {participants.length === 0 && (
                      <div className="col-span-2 flex items-center justify-center text-xs text-[var(--vsc-descriptionForeground)]">
                        Waiting for participants to join...
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 truncate text-[9px] text-[var(--vsc-descriptionForeground)]">
                    <Signal size={11} />
                    {qualityLabel} · {participants.length} participant
                    {participants.length === 1 ? "" : "s"}
                  </div>
                  {busy && (
                    <div role="status" className="text-center text-[9px] text-[var(--vsc-descriptionForeground)]">
                      Updating call media...
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="min-w-0">
                      <span className="sr-only">Microphone device</span>
                      <select
                        value={selectedMicrophone}
                        onChange={(event) =>
                          void changeDevice("audioinput", event.target.value)
                        }
                        className="w-full truncate rounded border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-1.5 py-1 text-[9px] text-[var(--vsc-input-foreground)]"
                      >
                        <option value="">Default microphone</option>
                        {microphones.map((device) => (
                          <option key={device.deviceId} value={device.deviceId}>
                            {device.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="min-w-0">
                      <span className="sr-only">Camera device</span>
                      <select
                        value={selectedCamera}
                        onChange={(event) =>
                          void changeDevice("videoinput", event.target.value)
                        }
                        className="w-full truncate rounded border border-[var(--vsc-input-border)] bg-[var(--vsc-input-background)] px-1.5 py-1 text-[9px] text-[var(--vsc-input-foreground)]"
                      >
                        <option value="">Default camera</option>
                        {cameras.map((device) => (
                          <option key={device.deviceId} value={device.deviceId}>
                            {device.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                {error && (
                  <div role="alert" className="px-2 pb-1 text-[10px] text-[var(--vsc-error-foreground)]">
                    {error}
                  </div>
                )}
                <footer className="flex shrink-0 items-center justify-center gap-2 border-t border-[var(--vsc-panel-border)] p-2">
                  <button
                    type="button"
                    disabled={busy || connectionState !== ConnectionState.Connected}
                    onClick={() => void toggleMicrophone()}
                    className={`rounded-full p-2 ${
                      microphoneEnabled
                        ? "bg-[var(--vsc-button-background)] text-[var(--vsc-button-foreground)]"
                        : "bg-[var(--vsc-button-secondary-background)] text-[var(--vsc-button-secondary-foreground)]"
                    } disabled:opacity-50`}
                    aria-label={microphoneEnabled ? "Mute microphone" : "Unmute microphone"}
                    title={microphoneEnabled ? "Mute microphone" : "Unmute microphone"}
                  >
                    {microphoneEnabled ? <Mic size={15} /> : <MicOff size={15} />}
                  </button>
                  <button
                    type="button"
                    disabled={busy || connectionState !== ConnectionState.Connected}
                    onClick={() => void toggleCamera()}
                    className={`rounded-full p-2 ${
                      cameraEnabled
                        ? "bg-[var(--vsc-button-background)] text-[var(--vsc-button-foreground)]"
                        : "bg-[var(--vsc-button-secondary-background)] text-[var(--vsc-button-secondary-foreground)]"
                    } disabled:opacity-50`}
                    aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                    title={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                  >
                    {cameraEnabled ? <Camera size={15} /> : <CameraOff size={15} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void leaveCall()}
                    className="rounded-full bg-[var(--vsc-error-foreground)] p-2 text-[var(--vsc-button-foreground)] hover:opacity-90"
                    aria-label="Leave call"
                    title="Leave call (does not leave the collaboration room)"
                  >
                    <PhoneOff size={15} />
                  </button>
                </footer>
              </>
            )}
            {!collapsed && (
              <button
                type="button"
                onPointerDown={beginPanelResize}
                onPointerMove={resizePanel}
                onPointerUp={endPanelResize}
                onPointerCancel={endPanelResize}
                onKeyDown={(event) => {
                  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
                  event.preventDefault();
                  setPanelSize((size) => ({
                    width: Math.max(
                      280,
                      Math.min(window.innerWidth - (panelPosition?.left || 0) - 12, size.width + (event.key === "ArrowRight" ? 16 : event.key === "ArrowLeft" ? -16 : 0)),
                    ),
                    height: Math.max(
                      220,
                      Math.min(window.innerHeight - (panelPosition?.top || 0) - 12, size.height + (event.key === "ArrowDown" ? 16 : event.key === "ArrowUp" ? -16 : 0)),
                    ),
                  }));
                }}
                className="absolute bottom-0 right-0 z-10 h-5 w-5 cursor-nwse-resize touch-none bg-transparent focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--vsc-focusBorder)]"
                aria-label="Resize call panel. Use arrow keys to resize."
                title="Drag to resize"
              >
                <span className="pointer-events-none absolute bottom-1 right-1 h-2.5 w-2.5 border-b-2 border-r-2 border-[var(--vsc-descriptionForeground)]/60" />
              </button>
            )}
          </section>,
          document.body,
        )}
    </>
  );
};

export default RoomCallControl;
