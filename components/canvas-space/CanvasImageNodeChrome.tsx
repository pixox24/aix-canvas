"use client";

import React, { type KeyboardEvent, type Ref } from "react";
import {
  Brush,
  CopyPlus,
  Download,
  Image as ImageIcon,
  Maximize2,
  Snowflake,
  Trash2,
} from "lucide-react";
import {
  CanvasActionButton,
  CanvasActionDivider,
} from "@/components/canvas-space/CanvasActionButton";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
export {
  CANVAS_IMAGE_NODE_OVERLAY_CLASS,
  CanvasImageNodeEmptyState,
  CanvasImageNodeInputActions,
  CanvasImageNodeUploadOverlay,
} from "@/components/canvas-space/CanvasImageInputActions";

type CanvasImageNodeToolbarProps = {
  isVisible: boolean;
  hasImage: boolean;
  onAnnotate: () => void;
  onView: () => void;
  onDownload: () => void;
  onFreeze: () => void;
  freezeDisabled: boolean;
  isFrozen: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function CanvasImageNodeToolbar({
  isVisible,
  hasImage,
  onAnnotate,
  onView,
  onDownload,
  onFreeze,
  freezeDisabled,
  isFrozen,
  onDuplicate,
  onDelete,
}: CanvasImageNodeToolbarProps) {
  return (
    <NodeFloatingToolbar
      isVisible={isVisible}
      offset={36}
      contentClassName="bg-zinc-900/90"
    >
        {hasImage ? (
          <>
            <CanvasActionButton
              icon={Brush}
              label={CANVAS_ACTION_SHORTCUTS.annotate.label}
              shortcut={CANVAS_ACTION_SHORTCUTS.annotate.key}
              onClick={onAnnotate}
              disabled={!hasImage}
            />
            <CanvasActionButton
              icon={Maximize2}
              label={CANVAS_ACTION_SHORTCUTS.view.label}
              shortcut={CANVAS_ACTION_SHORTCUTS.view.key}
              onClick={onView}
            />
            <CanvasActionDivider />
          </>
        ) : null}
        <CanvasActionButton
          icon={Download}
          label={CANVAS_ACTION_SHORTCUTS.download.label}
          shortcut={CANVAS_ACTION_SHORTCUTS.download.key}
          onClick={onDownload}
          disabled={!hasImage}
        />

        <CanvasActionDivider />

        <CanvasActionButton
          icon={Snowflake}
          label={CANVAS_ACTION_SHORTCUTS.freeze.label}
          description={CANVAS_ACTION_SHORTCUTS.freeze.description}
          shortcut={CANVAS_ACTION_SHORTCUTS.freeze.key}
          onClick={onFreeze}
          disabled={freezeDisabled}
          className={
            isFrozen
              ? "bg-cyan-500/10 text-cyan-300 hover:text-cyan-200"
              : undefined
          }
        />

        <CanvasActionDivider />

        <CanvasActionButton
          icon={CopyPlus}
          label={CANVAS_ACTION_SHORTCUTS.duplicate.label}
          shortcut={CANVAS_ACTION_SHORTCUTS.duplicate.key}
          onClick={onDuplicate}
        />

        <CanvasActionDivider />

        <CanvasActionButton
          icon={Trash2}
          label={CANVAS_ACTION_SHORTCUTS.delete.label}
          shortcut={CANVAS_ACTION_SHORTCUTS.delete.key}
          onClick={onDelete}
          tone="danger"
        />
    </NodeFloatingToolbar>
  );
}
type CanvasImageNodeTitleOverlayProps = {
  title: string;
  isEditingTitle: boolean;
  inputRef: Ref<HTMLInputElement>;
  onTitleChange: (value: string) => void;
  onTitleBlur: () => void;
  onTitleKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onTitleDoubleClick: () => void;
};

export function CanvasImageNodeTitleOverlay({
  title,
  isEditingTitle,
  inputRef,
  onTitleChange,
  onTitleBlur,
  onTitleKeyDown,
  onTitleDoubleClick,
}: CanvasImageNodeTitleOverlayProps) {
  return (
    <div
      data-canvas-node-outside-title=""
      className="pointer-events-none absolute -top-6 left-5 flex max-w-full select-none items-center gap-1.5"
    >
      <ImageIcon
        size={13}
        className="shrink-0 text-[var(--canvas-node-tone-input)]"
      />
      {isEditingTitle ? (
        <input
          ref={inputRef}
          className="nodrag pointer-events-auto max-w-[220px] rounded border border-zinc-700 bg-[#1a1a1c] px-1 text-xs text-white outline-none"
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          onBlur={onTitleBlur}
          onKeyDown={onTitleKeyDown}
        />
      ) : (
        <span
          className="pointer-events-auto block max-w-[260px] truncate rounded px-0.5 text-xs font-medium text-[var(--canvas-text-secondary)] transition-colors hover:text-[var(--canvas-text-primary)]"
          onDoubleClick={onTitleDoubleClick}
        >
          {title}
        </span>
      )}
    </div>
  );
}
