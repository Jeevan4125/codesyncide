// src/renderer/ide/View/ViewMenu.tsx

import { MenuItem } from '../Selection/SelectionMenu';

export interface ViewMenuProps {
  onToggleSidebar?: () => void;
  onToggleRightSidebar?: () => void;
  onToggleTerminal?: () => void;
  onToggleAI?: () => void;
  onOpenCommandPalette?: () => void;
  onToggleFullScreen?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onOpenEditorLayout?: () => void;
  onOpenViewSettings?: () => void;
  minimapEnabled?: boolean;
  onToggleMinimap?: () => void;
  onToggleBreadcrumbs?: () => void;
  onToggleStatusBar?: () => void;
  onToggleEditorTabs?: () => void;
  onOpenExplorer?: () => void;
  onOpenSearch?: () => void;
  onOpenView?: () => void; // Add this
  onOpenSourceControl?: () => void;
  onOpenDebug?: () => void;
  onOpenExtensions?: () => void;
  onToggleWordWrap?: () => void;
  onOpenChat?: () => void;
  onOpenBrowser?: () => void;
  onOpenProblems?: () => void;
  onOpenOutput?: () => void;
  onOpenDebugConsole?: () => void;
}

export const ViewMenuItems = ({
  onToggleSidebar,
  onToggleRightSidebar,
  onToggleTerminal,
  onToggleAI,
  onOpenCommandPalette,
  onToggleFullScreen,
  onZoomIn,
  onZoomOut,
  onOpenEditorLayout,
  onOpenViewSettings,
  minimapEnabled,
  onToggleMinimap,
  onToggleBreadcrumbs,
  onToggleStatusBar,
  onToggleEditorTabs,
  onOpenExplorer,
  onOpenSearch,
  onOpenView, // Add this
  onOpenSourceControl,
  onOpenDebug,
  onOpenExtensions,
  onToggleWordWrap,
  onOpenChat,
  onOpenBrowser,
  onOpenProblems,
  onOpenOutput,
  onOpenDebugConsole,
}: ViewMenuProps): MenuItem[] => {
  return [
    { label: 'Command Palette...', shortcut: 'Ctrl+Shift+P', action: onOpenCommandPalette },
    { label: 'Open View...', action: onOpenView }, // Updated with action
    { label: '---' },
    { label: 'Appearance' },
    { label: 'Editor Layout', action: onOpenEditorLayout },
    { label: '---' },
    { label: 'Explorer', shortcut: 'Ctrl+Shift+E', action: onOpenExplorer },
    { label: 'Search', shortcut: 'Ctrl+Shift+F', action: onOpenSearch },
    { label: 'Source Control', shortcut: 'Ctrl+Shift+G', action: onOpenSourceControl },
    { label: 'Run', shortcut: 'Ctrl+Shift+D', action: onOpenDebug },
    { label: 'Extensions', shortcut: 'Ctrl+Shift+X', action: onOpenExtensions },
    { label: '---' },
    { label: 'Chat', shortcut: 'Ctrl+Alt+I', action: onOpenChat },
    { label: 'Browser', shortcut: 'Ctrl+Alt+/', action: onOpenBrowser },
    { label: '---' },
    { label: 'Problems', shortcut: 'Ctrl+Shift+M', action: onOpenProblems },
    { label: 'Output', shortcut: 'Ctrl+Shift+U', action: onOpenOutput },
    { label: 'Debug Console', shortcut: 'Ctrl+Shift+Y', action: onOpenDebugConsole },
    { label: 'Terminal', shortcut: 'Ctrl+`', action: onToggleTerminal },
    { label: '---' },
    { label: 'Toggle Sidebar', shortcut: 'Ctrl+B', action: onToggleSidebar },
    { label: 'Toggle Right Sidebar', shortcut: 'Ctrl+Shift+B', action: onToggleRightSidebar },
    { label: 'Toggle AI Assistant', shortcut: 'Ctrl+Shift+A', action: onToggleAI },
    { label: '---' },
    { label: 'Toggle Full Screen', shortcut: 'F11', action: onToggleFullScreen },
    { label: 'Zoom In', shortcut: 'Ctrl+=', action: onZoomIn },
    { label: 'Zoom Out', shortcut: 'Ctrl+-', action: onZoomOut },
    { label: '---' },
    { label: minimapEnabled ? 'Hide Minimap' : 'Show Minimap', action: onToggleMinimap },
    { label: 'Breadcrumbs', action: onToggleBreadcrumbs },
    { label: 'Status Bar', action: onToggleStatusBar },
    { label: 'Editor Tabs', action: onToggleEditorTabs },
    { label: '---' },
    { label: 'Word Wrap', shortcut: 'Alt+Z', action: onToggleWordWrap },
  ];
};

export default ViewMenuItems;
