import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, CalendarDays, Loader2, Pin, Search, X } from "lucide-react";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import { useChat } from "../hooks/useChat";
import { useCollaboration } from "../context/CollaborationContext";
import { Message, SendMessageData } from "../types";

interface ChatPanelProps {
  targetMessageId?: string | null;
}

const PAGE_SIZE = 50;

const getDayLabel = (date: Date) => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const dayKey = (value: Date) =>
    `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
  if (dayKey(date) === dayKey(today)) return "Today";
  if (dayKey(date) === dayKey(yesterday)) return "Yesterday";
  return date.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
};

const sameSender = (left: Message, right: Message) =>
  left.userId != null && right.userId != null
    ? String(left.userId) === String(right.userId)
    : left.guestId != null && right.guestId != null
      ? left.guestId === right.guestId
      : left.username === right.username;

const ChatPanel: React.FC<ChatPanelProps> = ({ targetMessageId }) => {
  const { messages, sendMessage, sendTyping } = useChat();
  const {
    participants,
    room,
    isConnected,
    fetchMessages,
    openRoomForMessage,
    searchMessages,
    fetchPinnedMessages,
    markMessagesRead,
    fetchReadReceipts,
  } = useCollaboration();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef(new Map<string, HTMLDivElement>());
  const previousScrollMetricsRef = useRef<{ height: number; top: number } | null>(null);
  const previousLastMessageRef = useRef<string | null>(null);
  const loadedRoomIdRef = useRef<string | null>(null);
  const requestedMessageIdRef = useRef<string | null>(null);
  const autoScrollRef = useRef(true);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [unreadFromId, setUnreadFromId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [senderFilter, setSenderFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [pinnedMessages, setPinnedMessages] = useState<Message[] | null>(null);
  const [showPinnedMessages, setShowPinnedMessages] = useState(false);
  const [focusMessageId, setFocusMessageId] = useState(targetMessageId || null);

  const loadHistory = useCallback(async () => {
    if (!room || loadedRoomIdRef.current === room.id) return;
    loadedRoomIdRef.current = room.id;
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const count = await fetchMessages(PAGE_SIZE, 0);
      setHasOlderMessages(count === PAGE_SIZE);
      autoScrollRef.current = true;
    } catch (error) {
      loadedRoomIdRef.current = null;
      setHistoryError(error instanceof Error ? error.message : "Could not load messages.");
    } finally {
      setIsLoadingHistory(false);
    }
  }, [fetchMessages, room]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (targetMessageId) setFocusMessageId(targetMessageId);
  }, [targetMessageId]);

  useEffect(() => {
    if (!focusMessageId || !room) return;
    const target = messageRefs.current.get(focusMessageId);
    if (!target) {
      if (requestedMessageIdRef.current === focusMessageId) return;
      requestedMessageIdRef.current = focusMessageId;
      void openRoomForMessage(room.id, focusMessageId).catch((error: unknown) => {
        setHistoryError(error instanceof Error ? error.message : "Could not open this message.");
      });
      return;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(focusMessageId);
    const timer = window.setTimeout(() => setHighlightedMessageId(null), 2200);
    return () => window.clearTimeout(timer);
  }, [focusMessageId, messages, openRoomForMessage, room]);

  useEffect(() => {
    if (!room || !isConnected || messages.length === 0) return;
    const timer = window.setTimeout(() => {
      void fetchReadReceipts().then(() => markMessagesRead()).catch((error: unknown) => {
        console.warn("Could not sync chat read state:", error);
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [fetchReadReceipts, isConnected, markMessagesRead, messages.length, room?.id]);

  useEffect(() => {
    const term = searchText.trim();
    if (term.length < 2) {
      setSearchResults(null);
      setSearchError(null);
      setIsSearching(false);
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setSearchResults([]);
      setSearchError("Start date must be on or before the end date.");
      setIsSearching(false);
      return;
    }
    const sender = participants.find(
      (participant) =>
        (participant.userId != null && `u:${participant.userId}` === senderFilter) ||
        (participant.guestId != null && `g:${participant.guestId}` === senderFilter),
    );
    const timer = window.setTimeout(() => {
      setIsSearching(true);
      setSearchError(null);
      void searchMessages({
        term,
        senderUserId: sender?.userId ?? null,
        senderGuestId: sender?.guestId ?? null,
        from: fromDate || null,
        to: toDate || null,
      })
        .then(setSearchResults)
        .catch((error: unknown) => {
          setSearchError(error instanceof Error ? error.message : "Message search failed.");
        })
        .finally(() => setIsSearching(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [fromDate, participants, searchMessages, searchText, senderFilter, toDate]);

  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || messages.length === 0) return;

    const priorScroll = previousScrollMetricsRef.current;
    if (priorScroll) {
      requestAnimationFrame(() => {
        const current = scrollContainerRef.current;
        if (current) current.scrollTop = current.scrollHeight - priorScroll.height + priorScroll.top;
      });
      previousScrollMetricsRef.current = null;
      return;
    }

    const lastId = messages[messages.length - 1].id;
    const newMessageArrived =
      previousLastMessageRef.current !== null &&
      previousLastMessageRef.current !== lastId;
    if (autoScrollRef.current || previousLastMessageRef.current === null) {
      scroller.scrollTop = scroller.scrollHeight;
      setShowScrollToBottom(false);
      setUnreadFromId(null);
    } else if (newMessageArrived) {
      setShowScrollToBottom(true);
      setUnreadFromId((current) => current || lastId);
    }
    previousLastMessageRef.current = lastId;
  }, [messages]);

  const loadOlderMessages = async () => {
    const scroller = scrollContainerRef.current;
    if (!scroller || isLoadingHistory || !hasOlderMessages || !room) return;
    previousScrollMetricsRef.current = {
      height: scroller.scrollHeight,
      top: scroller.scrollTop,
    };
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const count = await fetchMessages(PAGE_SIZE, messages.length);
      setHasOlderMessages(count === PAGE_SIZE);
      if (count === 0) previousScrollMetricsRef.current = null;
    } catch (error) {
      previousScrollMetricsRef.current = null;
      setHistoryError(error instanceof Error ? error.message : "Could not load older messages.");
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleScroll = () => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const nearBottom =
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
    autoScrollRef.current = nearBottom;
    setShowScrollToBottom(!nearBottom && messages.length > 0);
    if (scroller.scrollTop < 36) void loadOlderMessages();
  };

  const handleSend = async (
    content: string,
    parentId?: string | null,
    messageType?: Exclude<SendMessageData["messageType"], "system">,
  ) => {
    await sendMessage(content, parentId, messageType);
    setReplyTo(null);
  };

  const handleTyping = useCallback(
    (typing: boolean) => sendTyping(typing),
    [sendTyping],
  );

  const scrollToMessage = async (messageId: string) => {
    const target = messageRefs.current.get(messageId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMessageId(messageId);
      return;
    }
    if (!room) return;
    try {
      await openRoomForMessage(room.id, messageId);
      setFocusMessageId(messageId);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Could not open this message.");
    }
  };

  const filteredMessages = searchText.trim().length >= 2
    ? searchResults || []
    : messages;

  const togglePinnedMessages = async () => {
    if (!showPinnedMessages && !pinnedMessages) {
      try {
        setPinnedMessages(await fetchPinnedMessages());
      } catch (error) {
        setHistoryError(error instanceof Error ? error.message : "Could not load pinned messages.");
        return;
      }
    }
    setShowPinnedMessages((visible) => !visible);
  };

  const typingUsers = participants
    .filter((participant) => participant.isTyping && participant.username !== "You")
    .map((participant) => participant.username);

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <span className="flex-1 text-[10px] font-medium uppercase tracking-wider text-secondary/70">
          Chat · {messages.length} messages
        </span>
        <span
          className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-green-500" : "bg-red-400"}`}
          title={isConnected ? "Connected" : "Offline"}
        />
        <label className="relative">
          <Search
            size={12}
            className="absolute left-2 top-1/2 -translate-y-1/2 text-secondary/40"
          />
          <input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search"
            aria-label="Search loaded messages"
            className="w-24 rounded border border-border bg-[#1e1e1e] py-1 pl-6 pr-2 text-[10px] text-primary outline-none focus:border-primary/40"
          />
        </label>
        {isSearching && <Loader2 size={12} className="animate-spin text-secondary/50" />}
        <select
          value={senderFilter}
          onChange={(event) => setSenderFilter(event.target.value)}
          aria-label="Filter search by sender"
          className="max-w-20 rounded border border-border bg-[#1e1e1e] px-1 py-1 text-[9px] text-secondary/60 outline-none"
        >
          <option value="">All</option>
          {participants.map((participant) => (
            <option
              key={participant.id}
              value={participant.userId != null ? `u:${participant.userId}` : `g:${participant.guestId}`}
            >
              {participant.username}
            </option>
          ))}
        </select>
        <details className="relative">
          <summary
            className={`cursor-pointer list-none rounded p-1 ${
              fromDate || toDate ? "text-primary" : "text-secondary/50 hover:text-secondary"
            }`}
            aria-label="Filter search by date"
            title="Filter search by date"
          >
            <CalendarDays size={12} />
          </summary>
          <div className="absolute right-0 top-full z-30 mt-1 grid w-48 gap-2 rounded-lg border border-border bg-card p-2 shadow-xl">
            <label className="grid gap-1 text-[9px] text-secondary/60">
              From
              <input
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                className="rounded border border-border bg-[#1e1e1e] px-2 py-1 text-[10px] text-primary outline-none"
                aria-label="Search from date"
              />
            </label>
            <label className="grid gap-1 text-[9px] text-secondary/60">
              To
              <input
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                className="rounded border border-border bg-[#1e1e1e] px-2 py-1 text-[10px] text-primary outline-none"
                aria-label="Search to date"
              />
            </label>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                className="text-left text-[9px] text-primary hover:underline"
              >
                Clear dates
              </button>
            )}
          </div>
        </details>
        <button
          type="button"
          onClick={() => void togglePinnedMessages()}
          className={`rounded p-1 ${showPinnedMessages ? "text-yellow-400" : "text-secondary/50 hover:text-secondary"}`}
          title={showPinnedMessages ? "Close pinned messages" : "View pinned messages"}
          aria-label="View pinned messages"
        >
          <Pin size={12} />
        </button>
      </div>

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative min-h-0 flex-1 space-y-1 overflow-y-auto p-3"
        aria-label="Chat messages"
      >
        {showPinnedMessages && (
          <div className="sticky top-0 z-10 mb-2 rounded-lg border border-border bg-card p-2 shadow-lg">
            <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-secondary/70">
              <span>Pinned messages</span>
              <button type="button" onClick={() => setShowPinnedMessages(false)} aria-label="Close pinned messages">
                <X size={12} />
              </button>
            </div>
            {pinnedMessages?.length ? pinnedMessages.map((message) => (
              <button
                type="button"
                key={message.id}
                onClick={() => {
                  setShowPinnedMessages(false);
                  void scrollToMessage(message.id);
                }}
                className="block w-full truncate rounded px-2 py-1 text-left text-[10px] text-primary hover:bg-btn-hover"
              >
                <span className="text-secondary/50">{message.username}: </span>
                {message.content}
              </button>
            )) : <div className="py-2 text-center text-[10px] text-secondary/45">No pinned messages.</div>}
          </div>
        )}
        {searchError && <div role="alert" className="mb-2 text-[10px] text-red-400">{searchError}</div>}
        {isLoadingHistory && messages.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-secondary/50">
            <Loader2 size={14} className="animate-spin" /> Loading messages...
          </div>
        )}
        {historyError && (
          <div role="alert" className="mb-2 rounded border border-red-500/20 bg-red-500/5 p-2 text-[10px] text-red-300">
            {historyError}
            <button type="button" onClick={() => void loadHistory()} className="ml-2 underline">
              Retry
            </button>
          </div>
        )}
        {filteredMessages.length === 0 && !isLoadingHistory && !historyError && (
          <div className="py-8 text-center text-xs text-secondary/40">
            {searchText.trim().length >= 2
              ? "No messages match your search."
              : "No messages yet. Start the conversation!"}
          </div>
        )}
        {filteredMessages.map((message, index) => {
          const date = new Date(message.createdAt);
          const previous = filteredMessages[index - 1];
          const isNewDay =
            !previous ||
            new Date(previous.createdAt).toDateString() !== date.toDateString();
          const continuesGroup =
            Boolean(previous) &&
            sameSender(previous!, message) &&
            date.getTime() - new Date(previous!.createdAt).getTime() < 5 * 60 * 1000 &&
            !isNewDay;
          return (
            <React.Fragment key={message.id}>
              {isNewDay && (
                <div className="my-3 flex items-center gap-2" aria-label={getDayLabel(date)}>
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-[9px] text-secondary/40">{getDayLabel(date)}</span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}
              {unreadFromId === message.id && (
                <div className="my-2 flex items-center gap-2 text-[9px] text-primary">
                  <div className="h-px flex-1 bg-primary/40" />
                  New messages
                  <div className="h-px flex-1 bg-primary/40" />
                </div>
              )}
              <div
                ref={(element) => {
                  if (element) messageRefs.current.set(message.id, element);
                  else messageRefs.current.delete(message.id);
                }}
                className={`scroll-mt-4 ${highlightedMessageId === message.id ? "rounded-lg ring-1 ring-blue-400/60" : ""}`}
              >
                <ChatMessage
                  message={message}
                  replyMessage={message.parentId ? messages.find((entry) => entry.id === message.parentId) : undefined}
                  showSender={!continuesGroup}
                  showAvatar={!continuesGroup}
                  onReply={() => setReplyTo(message)}
                  onQuoteClick={(id) => void scrollToMessage(id)}
                />
              </div>
            </React.Fragment>
          );
        })}
        {typingUsers.length > 0 && (
          <div className="flex items-center gap-1.5 text-[10px] text-secondary/45">
            <span className="animate-pulse">
              {typingUsers.length === 1
                ? `${typingUsers[0]} is typing...`
                : `${typingUsers.join(", ")} are typing...`}
            </span>
          </div>
        )}
      </div>

      {showScrollToBottom && (
        <button
          type="button"
          onClick={() => {
            const scroller = scrollContainerRef.current;
            if (scroller) scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
            autoScrollRef.current = true;
            setShowScrollToBottom(false);
            setUnreadFromId(null);
          }}
          className="absolute bottom-20 right-4 z-10 rounded-full border border-border bg-card p-2 text-primary shadow-lg hover:bg-btn-hover"
          title="Scroll to latest messages"
          aria-label="Scroll to latest messages"
        >
          <ArrowDown size={14} />
        </button>
      )}

      {replyTo && (
        <div className="flex flex-shrink-0 items-center gap-2 border-t border-border bg-[#252526] px-3 py-1.5">
          <Pin size={11} className="shrink-0 text-primary/70" />
          <button
            type="button"
            onClick={() => void scrollToMessage(replyTo.id)}
            className="min-w-0 flex-1 truncate text-left text-[9px] text-secondary/60 hover:text-primary"
          >
            Replying to {replyTo.username}: {replyTo.content}
          </button>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            aria-label="Cancel reply"
            className="rounded p-1 text-secondary/40 hover:bg-btn-hover hover:text-secondary"
          >
            <X size={12} />
          </button>
        </div>
      )}
      {room && (
        <ChatInput
          roomId={room.id}
          onSend={handleSend}
          onTyping={handleTyping}
          replyToId={replyTo?.id}
        />
      )}
    </div>
  );
};

export default ChatPanel;
