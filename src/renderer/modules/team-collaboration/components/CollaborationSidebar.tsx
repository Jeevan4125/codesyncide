import React, { useState } from 'react';
import {
  MessageSquare,
  ListChecks,
  Activity,
  Bell,
  X,
} from 'lucide-react';
import { useCollaboration } from '../context/CollaborationContext';
import { useChat } from '../hooks/useChat';
import { useTasks } from '../hooks/useTasks';
import ChatPanel from './ChatPanel';
import TaskBoard from './TaskBoard';
import ActivityTimeline from './ActivityTimeline';

interface CollaborationSidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

type TabType = 'chat' | 'tasks' | 'activity' | 'notifications';

const CollaborationSidebar: React.FC<CollaborationSidebarProps> = ({
  isOpen,
  onToggle,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('chat');
  const { participants, room, isInRoom } = useCollaboration();
  const { messages } = useChat();
  const { tasks } = useTasks();

  const tabs = [
    { id: 'chat' as TabType, icon: MessageSquare, label: 'Chat', count: messages?.length || 0 },
    { id: 'tasks' as TabType, icon: ListChecks, label: 'Tasks', count: tasks?.length || 0 },
    { id: 'activity' as TabType, icon: Activity, label: 'Activity' },
    { id: 'notifications' as TabType, icon: Bell, label: 'Notifications' },
  ];

  if (!isOpen || !isInRoom) return null;

  const renderContent = () => {
    switch (activeTab) {
      case 'chat':
        return <ChatPanel />;
      case 'tasks':
        return <TaskBoard />;
      case 'activity':
        return <ActivityTimeline />;
      case 'notifications':
        return (
          <div className="h-full flex flex-col">
            <div className="px-3 py-2 border-b border-border flex-shrink-0">
              <span className="text-[10px] font-medium text-secondary/70 uppercase tracking-wider">
                Notifications
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <div className="text-center py-8 text-secondary/40 text-xs">
                No notifications yet
              </div>
            </div>
          </div>
        );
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