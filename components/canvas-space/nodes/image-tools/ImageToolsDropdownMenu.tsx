"use client";

import type React from "react";
import { createPortal } from "react-dom";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { cn } from "@/lib/utils";

export type ImageToolsDropdownOption = {
  key: string;
  label: string;
  active: boolean;
  disabled?: boolean;
  onSelect: () => void;
};

export function ImageToolsDropdownMenu({
  isOpen,
  position,
  menuRef,
  widthClassName,
  options,
}: {
  isOpen: boolean;
  position: { left: number; top: number; maxHeight: number } | null;
  menuRef: React.RefObject<HTMLDivElement>;
  widthClassName: string;
  options: readonly ImageToolsDropdownOption[];
}) {
  if (!isOpen || !position || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={menuRef}
      className={cn("fixed z-[160]", widthClassName)}
      style={{
        left: position.left,
        top: position.top,
      }}
    >
      <CanvasDropdown
        className="rounded-[18px] border-[#303030] bg-[#1d1d1d]"
        contentClassName="overflow-y-auto"
      >
        <div style={{ maxHeight: position.maxHeight }}>
          {options.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled={option.disabled}
              className={cn(
                "mx-1.5 flex w-[calc(100%-12px)] items-center rounded-[14px] px-3 py-2 text-left text-sm font-semibold transition-colors",
                option.active
                  ? "bg-white/8 text-indigo-200"
                  : "text-zinc-300 hover:bg-white/5 hover:text-zinc-100",
                option.disabled && "cursor-not-allowed opacity-40"
              )}
              onClick={option.onSelect}
            >
              {option.label}
            </button>
          ))}
        </div>
      </CanvasDropdown>
    </div>,
    document.body
  );
}
