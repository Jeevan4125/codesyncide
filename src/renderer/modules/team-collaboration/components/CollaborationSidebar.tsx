import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  ListChecks,
  X,
} from 'lucide-react';
import { useCollaboration } from '../context/CollaborationContext';
import { useChat } from '../hooks/useChat';
import { useTasks } from '../hooks/useTasks';
import ChatPanel from './ChatPanel';
import TaskBoard from './TaskBoard';

interface CollaborationSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onRestore: () => void;
}

type TabType = 'chat' | 'tasks';

const CollaborationSidebar: React.FC<CollaborationSidebarProps> = ({
  isOpen,
  onClose,
  onRestore,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('chat');
  const [targetMessageId, setTargetMessageId] = useState<string | null>(null);
  const { participants, room, isInRoom } = useCollaboration();
  const { messages } = useChat();
  const { tasks } = useTasks();

  useEffect(() => {
    const openRoomChat = (event: Event) => {
      const { roomId, messageId } =
        (event as CustomEvent<{ roomId?: string; messageId?: string }>).detail || {};
      if (roomId && room?.id !== roomId) return;
      setActiveTab('chat');
      setTargetMessageId(messageId || null);
    };
    window.addEventListener('c2x:open-room-chat', openRoomChat);
    return () => window.removeEventListener('c2x:open-room-chat', openRoomChat);
  }, [room?.id]);

  const tabs = [
    { id: 'chat' as TabType, icon: MessageSquare, label: 'Chat', count: messages?.length || 0 },
    { id: 'tasks' as TabType, icon: ListChecks, label: 'Tasks', count: tasks?.length || 0 },
  ];

  if (!isInRoom) return null;

  if (!isOpen) {
    return (
      <>
        <style>{`
          @keyframes c2x-chat-dock-in {
            0% { opacity: 0; transform: translate3d(0, -100px, 0) scale(.7); }
            42% { opacity: 1; transform: translate3d(0, 12px, 0) scale(1.06); }
            58% { transform: translate3d(0, -22px, 0) scale(.98); }
            72% { transform: translate3d(0, 8px, 0) scale(1.02); }
            84% { transform: translate3d(0, -9px, 0) scale(.995); }
            93% { transform: translate3d(0, 3px, 0) scale(1.005); }
            100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
          }
          @media (prefers-reduced-motion: reduce) {
            .c2x-chat-dock { animation: none !important; }
          }
        `}</style>
        <button
          type="button"
          onClick={onRestore}
          aria-label="Reopen collaboration chat"
          title="Reopen collaboration chat"
          className="c2x-chat-dock fixed bottom-12 right-4 z-[80] flex h-12 w-12 items-center justify-center rounded-full border border-indigo-300/30 bg-indigo-600 text-white shadow-md transition duration-200 hover:scale-110 hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          style={{
            animation: "c2x-chat-dock-in 1.1s cubic-bezier(.22,1,.36,1) both",
          }}
        >
          <MessageSquare size={20} strokeWidth={2.2} />
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#111318] bg-emerald-400" />
        </button>
      </>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'chat':
        return <ChatPanel targetMessageId={targetMessageId} />;
      case 'tasks':
        return <TaskBoard />;
      default:
        return null;
    }
  };

  return (
    <div className="bg-card border-l border-border flex flex-col h-full w-[340px] flex-shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare size={14} className="text-primary" />
          <div>
            <span className="text-[11px] font-semibold text-primary">Chat</span>
            {room && (
              <span className="ml-1.5 text-[9px] text-secondary/40">
                • {room.name}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/40 hover:text-secondary"
            title="Close collaboration"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border flex-shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-[9px] transition-colors duration-150 relative ${
                isActive
                  ? 'text-primary'
                  : 'text-secondary/40 hover:text-secondary'
              }`}
            >
              <Icon size={13} />
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className={`text-[8px] px-1 py-0.5 rounded ${
                  isActive ? 'bg-primary/20 text-primary' : 'bg-[#252526] text-secondary/40'
                }`}>
                  {tab.count}
                </span>
              )}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {renderContent()}
      </div>
    </div>
  );
};

export default CollaborationSidebar;