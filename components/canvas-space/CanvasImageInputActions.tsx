"use client";

import React from "react";
import { Image as ImageIcon, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";

export const CANVAS_IMAGE_NODE_OVERLAY_CLASS =
  "canvas-image-node-overlay rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-medium leading-none text-white backdrop-blur-sm";

export function CanvasImageNodeEmptyState({ label }: { label: string }) {
  return (
    <div
      className={cn(
        "w-full h-full flex flex-col items-center justify-center gap-3 bg-[#181818]",
        CANVAS_NODE_RADIUS_CLASSES.inner,
      )}
    >
      <ImageIcon size={24} className="text-zinc-500" />
      <span className="text-zinc-500 text-sm font-medium">{label}</span>
    </div>
  );
}

type CanvasImageNodeInputActionsProps = {
  hasImage: boolean;
  canReplace?: boolean;
  canRemove?: boolean;
  disabled?: boolean;
  onUpload: () => void;
  onReplace?: () => void;
  onRemove?: () => void;
  uploadLabel?: string;
  replaceLabel?: string;
  removeAriaLabel?: string;
  className?: string;
  children?: React.ReactNode;
};

export function CanvasImageNodeInputActions({
  hasImage,
  canReplace = hasImage,
  canRemove = false,
  disabled = false,
  onUpload,
  onReplace,
  onRemove,
  uploadLabel = "上传",
  replaceLabel = "替换",
  removeAriaLabel = "Remove source image",
  className,
  children,
}: CanvasImageNodeInputActionsProps) {
  const showUpload = !hasImage;
  const showReplace = hasImage && canReplace && Boolean(onReplace);
  const showRemove = hasImage && canRemove && Boolean(onRemove);

  if (!showUpload && !showReplace && !showRemove && !children) {
    return null;
  }

  return (
    <div
      className={cn("nodrag nopan inline-flex items-center gap-1", className)}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {children}
      {showUpload ? (
        <button
          type="button"
          className={cn(
            CANVAS_IMAGE_NODE_OVERLAY_CLASS,
            "inline-flex h-9 items-center bg-[#242424] px-3 text-xs text-zinc-300 transition-colors hover:bg-[#2e2e2e] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
          )}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!disabled) onUpload();
          }}
          disabled={disabled}
        >
          <span>{uploadLabel}</span>
        </button>
      ) : null}
      {showReplace ? (
        <button
          type="button"
          className={cn(
            CANVAS_IMAGE_NODE_OVERLAY_CLASS,
            "inline-flex h-9 items-center px-3 text-xs transition-colors hover:bg-black/55 disabled:cursor-not-allowed disabled:opacity-50"
          )}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!disabled) onReplace?.();
          }}
          disabled={disabled}
        >
          <span>{replaceLabel}</span>
        </button>
      ) : null}
      {showRemove ? (
        <button
          type="button"
          aria-label={removeAriaLabel}
          className={cn(
            CANVAS_IMAGE_NODE_OVERLAY_CLASS,
            "inline-flex h-9 w-9 items-center justify-center px-0 text-zinc-200 transition-colors hover:bg-red-500/80 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          )}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!disabled) onRemove?.();
          }}
          disabled={disabled}
        >
          <Trash2 size={13} />
        </button>
      ) : null}
    </div>
  );
}

type CanvasImageNodeUploadOverlayProps = {
  visible: boolean;
  onClick: () => void;
};

export function CanvasImageNodeUploadOverlay({
  visible,
  onClick,
}: CanvasImageNodeUploadOverlayProps) {
  if (!visible) {
    return null;
  }

  return (
    <button
      type="button"
      className={cn(
        CANVAS_IMAGE_NODE_OVERLAY_CLASS,
        "nodrag nopan absolute right-3 top-3 z-20 inline-flex h-9 items-center bg-[#242424] px-3 text-xs text-zinc-300 transition-colors hover:bg-[#2e2e2e] hover:text-zinc-100"
      )}
      onClick={onClick}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <span>上传</span>
    </button>
  );
}
