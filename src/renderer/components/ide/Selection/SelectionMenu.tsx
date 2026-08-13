// src/renderer/ide/Selection/SelectionMenu.tsx

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  action?: () => void;
  items?: MenuItem[];
}

export interface SelectionMenuProps {
  onSelectAll?: () => void;
  onExpandSelection?: () => void;
  onShrinkSelection?: () => void;
  onCopyLineUp?: () => void;
  onCopyLineDown?: () => void;
  onMoveLineUp?: () => void;
  onMoveLineDown?: () => void;
  onDuplicateSelection?: () => void;
  onAddCursorAbove?: () => void;
  onAddCursorBelow?: () => void;
  onAddCursorsToLineEnds?: () => void;
  onAddNextOccurrence?: () => void;
  onAddPreviousOccurrence?: () => void;
  onSelectAllOccurrences?: () => void;
  onToggleColumnSelectionMode?: () => void;
}

export const SelectionMenuItems = ({
  onSelectAll,
  onExpandSelection,
  onShrinkSelection,
  onCopyLineUp,
  onCopyLineDown,
  onMoveLineUp,
  onMoveLineDown,
  onDuplicateSelection,
  onAddCursorAbove,
  onAddCursorBelow,
  onAddCursorsToLineEnds,
  onAddNextOccurrence,
  onAddPreviousOccurrence,
  onSelectAllOccurrences,
  onToggleColumnSelectionMode,
}: SelectionMenuProps): MenuItem[] => {
  return [
    { label: 'Select All', shortcut: 'Ctrl+A', action: onSelectAll },
    { label: 'Expand Selection', shortcut: 'Shift+Alt+→', action: onExpandSelection },
    { label: 'Shrink Selection', shortcut: 'Shift+Alt+←', action: onShrinkSelection },
    { label: '---' },
    { label: 'Copy Line Up', shortcut: 'Shift+Alt+↑', action: onCopyLineUp },
    { label: 'Copy Line Down', shortcut: 'Shift+Alt+↓', action: onCopyLineDown },
    { label: 'Move Line Up', shortcut: 'Alt+↑', action: onMoveLineUp },
    { label: 'Move Line Down', shortcut: 'Alt+↓', action: onMoveLineDown },
    { label: 'Duplicate Selection', shortcut: 'Ctrl+Shift+D', action: onDuplicateSelection },
    { label: '---' },
    { label: 'Add Cursor Above', shortcut: 'Ctrl+Alt+↑', action: onAddCursorAbove },
    { label: 'Add Cursor Below', shortcut: 'Ctrl+Alt+↓', action: onAddCursorBelow },
    { label: 'Add Cursors to Line Ends', shortcut: 'Shift+Alt+I', action: onAddCursorsToLineEnds },
    { label: 'Add Next Occurrence', shortcut: 'Ctrl+D', action: onAddNextOccurrence },
    {
      label: 'Add Previous Occurrence',
      shortcut: 'Ctrl+K Ctrl+D',
      action: onAddPreviousOccurrence,
    },
    { label: 'Select All Occurrences', shortcut: 'Ctrl+Shift+L', action: onSelectAllOccurrences },
    { label: '---' },
    {
      label: 'Switch to Ctrl+Click for Multi-Cursor',
      action: () => console.log('Switch to Ctrl+Click for Multi-Cursor'),
    },
    { label: 'Column Selection Mode', action: onToggleColumnSelectionMode },
  ];
};

export default SelectionMenuItems;
