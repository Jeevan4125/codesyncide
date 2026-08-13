// src/renderer/components/ide/EditorManager/Splitter.tsx

import React, { useState, useRef, useCallback, useEffect } from "react";
import { SplitDirection } from "./SplitViewManager";

interface SplitterProps {
  direction: SplitDirection;
  onResize: (primarySize: number) => void;
  primarySize: number; // 0-100
  minSize?: number;
  maxSize?: number;
}

export const Splitter: React.FC<SplitterProps> = ({
  direction,
  onResize,
  primarySize,
  minSize = 20,
  maxSize = 80,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const startPosRef = useRef<{
    x: number;
    y: number;
    startSize: number;
  } | null>(null);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      startPosRef.current = {
        x: e.clientX,
        y: e.clientY,
        startSize: primarySize,
      };
      // Prevent text selection / Monaco swallowing mouse events while dragging
      document.body.style.userSelect = "none";
      document.body.style.cursor =
        direction === "right" ? "col-resize" : "row-resize";
    },
    [primarySize, direction],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !startPosRef.current || !containerRef.current) return;

      // Measure against the flex container that holds both panes + this splitter
      const container = containerRef.current.parentElement;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const size = direction === "right" ? rect.width : rect.height;
      if (size <= 0) return;

      const deltaPx =
        direction === "right"
          ? e.clientX - startPosRef.current.x
          : e.clientY - startPosRef.current.y;

      const deltaPercent = (deltaPx / size) * 100;

      const newSize = Math.min(
        Math.max(startPosRef.current.startSize + deltaPercent, minSize),
        maxSize,
      );

      onResize(newSize);
    },
    [isDragging, direction, minSize, maxSize, onResize],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    startPosRef.current = null;
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
  }, []);

  const handleDoubleClick = useCallback(() => {
    onResize(50);
  }, [onResize]);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      return () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  const cursorStyle = direction === "right" ? "col-resize" : "row-resize";
  const isActive = isDragging || isHovering;

  // The outer element is the *hit area* (wide enough to grab comfortably).
  // It uses a negative margin so it visually overlaps the two panes on
  // either side without taking up extra layout space - this is exactly
  // how VS Code's "sash" works, so the divider line stays perfectly
  // centered between the two editor groups no matter which pane is
  // being resized.
  return (
    <div
      ref={containerRef}
      className={`relative flex-shrink-0 select-none z-20 group ${
        direction === "right"
          ? "w-[9px] -mx-[4px] cursor-col-resize"
          : "h-[9px] -my-[4px] cursor-row-resize"
      }`}
      onMouseDown={handleMouseDown}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onDoubleClick={handleDoubleClick}
      style={{ cursor: cursorStyle }}
      title="Drag to resize. Double-click to reset to 50/50."
    >
      {/* Thin centered divider line - always visible, like VS Code */}
      <div
        className={`
          absolute bg-border transition-colors duration-100
          ${direction === "right" ? "inset-y-0 left-1/2 -translate-x-1/2 w-px" : "inset-x-0 top-1/2 -translate-y-1/2 h-px"}
          ${isActive ? "!bg-primary" : ""}
        `}
      />

      {/* Wider highlight that appears on hover/drag, centered on the line */}
      <div
        className={`
          absolute transition-opacity duration-150 pointer-events-none
          ${direction === "right" ? "inset-y-0 left-1/2 -translate-x-1/2 w-[3px]" : "inset-x-0 top-1/2 -translate-y-1/2 h-[3px]"}
          ${isActive ? "opacity-100 bg-primary/40" : "opacity-0"}
        `}
      />

      {/* Full-screen overlay while dragging so the cursor stays correct
          even if the mouse moves faster than layout, or over Monaco */}
      {isDragging && (
        <div className="fixed inset-0 z-50" style={{ cursor: cursorStyle }} />
      )}
    </div>
  );
};

export default Splitter;
