"use client";

import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CanvasImageStackItem } from "@/lib/canvas-space/image-stack";
import {
  resolveCanvasLodImageSrc,
  useCanvasLowDetailMode,
} from "@/components/canvas-space/useCanvasViewportLod";
import OptimizedImage from "@/components/shared/OptimizedImage";

type CanvasImageStackPreviewProps = {
  items: readonly CanvasImageStackItem[];
  stackNodeId?: string;
  selected?: boolean;
  className?: string;
  imageClassName?: string;
  style?: React.CSSProperties;
  emptyContent?: React.ReactNode;
  primaryLabel?: string | null;
  topLeftOverlay?: ReactNode;
  topRightOverlay?: ReactNode;
  stackDropPreview?: "candidate" | "armed" | null;
  onOpenImage?: (index: number) => void;
  onSelectPrimary?: (index: number) => void;
  onReorder?: (fromIndex: number, insertionIndex: number) => void;
  onRemove?: (index: number) => void;
  onPrimaryLoad?: (event: React.SyntheticEvent<HTMLImageElement>) => void;
  onPrimaryError?: () => void;
  onThumbnailDragStart?: (
    index: number,
    item: CanvasImageStackItem,
    event: React.DragEvent<HTMLElement>
  ) => void;
  onThumbnailDragMove?: (event: React.DragEvent<HTMLElement>) => void;
  onThumbnailDragEnd?: (event: React.DragEvent<HTMLElement>) => void;
};

const STACK_THUMBNAIL_INDEX_MIME = "application/x-ooxoo-stack-thumbnail-index";
const STACK_THUMBNAIL_NODE_MIME = "application/x-ooxoo-stack-thumbnail-node";
const THUMBNAIL_SELECT_PRIMARY_DELAY_MS = 180;

export function calculateThumbnailInsertionIndex(
  stripElement: HTMLElement,
  clientX: number
) {
  const thumbnails = Array.from(
    stripElement.querySelectorAll<HTMLElement>("[data-stack-thumbnail-index]")
  ).sort((a, b) => {
    const aIndex = Number.parseInt(a.dataset.stackThumbnailIndex ?? "0", 10);
    const bIndex = Number.parseInt(b.dataset.stackThumbnailIndex ?? "0", 10);
    return aIndex - bIndex;
  });

  for (const thumbnail of thumbnails) {
    const index = Number.parseInt(
      thumbnail.dataset.stackThumbnailIndex ?? "0",
      10
    );
    const rect = thumbnail.getBoundingClientRect();
    if (clientX < rect.left + rect.width / 2) {
      return index;
    }
  }

  return thumbnails.length;
}

export default function CanvasImageStackPreview({
  items,
  stackNodeId,
  selected = false,
  className,
  imageClassName,
  style,
  emptyContent,
  primaryLabel = null,
  topLeftOverlay,
  topRightOverlay,
  stackDropPreview = null,
  onOpenImage,
  onSelectPrimary,
  onReorder,
  onRemove,
  onPrimaryLoad,
  onPrimaryError,
  onThumbnailDragStart,
  onThumbnailDragMove,
  onThumbnailDragEnd,
}: CanvasImageStackPreviewProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropInsertionIndex, setDropInsertionIndex] = useState<number | null>(
    null
  );
  const selectPrimaryTimerRef = useRef<number | null>(null);
  const isLowDetail = useCanvasLowDetailMode();
  const primary = items[0] ?? null;
  const hasKnownPrimaryDimensions = Boolean(
    primary &&
      typeof primary.width === "number" &&
      primary.width > 0 &&
      typeof primary.height === "number" &&
      primary.height > 0
  );
  const primaryDisplaySrc = primary
    ? resolveCanvasLodImageSrc(
        primary.imageSrc,
        primary.imageAsset,
        isLowDetail && hasKnownPrimaryDimensions
      ) ?? primary.imageSrc
    : null;
  const isUsingLodThumbnail = Boolean(
    primary && primaryDisplaySrc && primaryDisplaySrc !== primary.imageSrc
  );
  const isStack = items.length > 1;
  const isStackDropPreviewActive =
    stackDropPreview === "candidate" || stackDropPreview === "armed";
  const canDragThumbnails = Boolean(onReorder || onThumbnailDragStart);

  const clearPendingSelectPrimary = () => {
    if (selectPrimaryTimerRef.current !== null) {
      window.clearTimeout(selectPrimaryTimerRef.current);
      selectPrimaryTimerRef.current = null;
    }
  };

  const scheduleSelectPrimary = (index: number) => {
    clearPendingSelectPrimary();
    selectPrimaryTimerRef.current = window.setTimeout(() => {
      selectPrimaryTimerRef.current = null;
      onSelectPrimary?.(index);
    }, THUMBNAIL_SELECT_PRIMARY_DELAY_MS);
  };

  useEffect(() => clearPendingSelectPrimary, []);

  const handleStripDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (!onReorder) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropInsertionIndex(
      calculateThumbnailInsertionIndex(event.currentTarget, event.clientX)
    );
    onThumbnailDragMove?.(event);
  };

  const handleStripDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (!onReorder) return;

    event.preventDefault();
    event.stopPropagation();
    setDropInsertionIndex(null);

    const sourceNodeId = event.dataTransfer.getData(
      STACK_THUMBNAIL_NODE_MIME
    );
    if (stackNodeId && sourceNodeId && sourceNodeId !== stackNodeId) {
      setDragIndex(null);
      return;
    }

    const fromIndex =
      dragIndex ??
      Number.parseInt(
        event.dataTransfer.getData(STACK_THUMBNAIL_INDEX_MIME) ||
          event.dataTransfer.getData("text/plain"),
        10
      );
    const insertionIndex = calculateThumbnailInsertionIndex(
      event.currentTarget,
      event.clientX
    );
    setDragIndex(null);

    if (
      Number.isInteger(fromIndex) &&
      fromIndex >= 0 &&
      insertionIndex >= 0
    ) {
      onReorder(fromIndex, insertionIndex);
    }
  };

  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-950",
        "rounded-[inherit]",
        className
      )}
      style={style}
    >
      {primary && primaryDisplaySrc ? (
        <div className="absolute inset-[-1px]">
          <OptimizedImage
            src={primaryDisplaySrc}
            alt={primary.label ?? "Canvas image"}
            onLoad={isUsingLodThumbnail ? undefined : onPrimaryLoad}
            onError={onPrimaryError}
            className={cn(
              "h-full w-full object-cover pointer-events-none",
              imageClassName
            )}
          />
        </div>
      ) : (
        emptyContent
      )}

      {topLeftOverlay ? (
        <div className="absolute left-3 top-3 z-20 pointer-events-auto">
          {topLeftOverlay}
        </div>
      ) : isStack ? (
        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md border border-white/10 bg-black/55 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-100 backdrop-blur-sm">
          {items.length} refs
        </div>
      ) : primary && primaryLabel ? (
        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md border border-white/10 bg-black/35 px-2 py-1 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
          {primaryLabel}
        </div>
      ) : null}

      {topRightOverlay ? (
        <div className="absolute right-3 top-3 z-20 pointer-events-auto">
          {topRightOverlay}
        </div>
      ) : null}

      {isStack ? (
        <div
          data-stack-thumbnail-strip
          className={cn(
            "nodrag nopan absolute inset-x-2 bottom-2 flex max-w-full gap-1 overflow-x-auto rounded-md border border-white/10 bg-black/68 p-1 backdrop-blur-md",
            !selected && "opacity-88"
          )}
          onPointerDownCapture={(event) => event.stopPropagation()}
          onDragOver={handleStripDragOver}
          onDragLeave={() => setDropInsertionIndex(null)}
          onDrop={handleStripDrop}
        >
          {items.map((item, index) => (
            <React.Fragment key={`${item.id}-${index}`}>
              {dropInsertionIndex === index ? (
                <div
                  aria-hidden="true"
                  className="h-12 w-1.5 shrink-0 rounded-full bg-emerald-300"
                />
              ) : null}
              <div
                data-stack-thumbnail-index={index}
                role="button"
                tabIndex={0}
                draggable={canDragThumbnails}
                className={cn(
                  "group/thumb relative h-12 w-14 shrink-0 overflow-hidden rounded border bg-zinc-950 transition-colors",
                  index === 0
                    ? "border-[var(--canvas-accent)]/80"
                    : "border-white/10 hover:border-white/30",
                  dragIndex === index && "opacity-50"
                )}
                onClick={(event) => {
                  event.stopPropagation();
                  scheduleSelectPrimary(index);
                }}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  clearPendingSelectPrimary();
                  onOpenImage?.(index);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    onSelectPrimary?.(index);
                  }
                }}
                onDragStart={(event) => {
                  event.stopPropagation();
                  clearPendingSelectPrimary();
                  setDragIndex(index);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", String(index));
                  event.dataTransfer.setData(
                    STACK_THUMBNAIL_INDEX_MIME,
                    String(index)
                  );
                  if (stackNodeId) {
                    event.dataTransfer.setData(
                      STACK_THUMBNAIL_NODE_MIME,
                      stackNodeId
                    );
                  }
                  onThumbnailDragStart?.(index, item, event);
                }}
                onDrag={(event) => {
                  onThumbnailDragMove?.(event);
                }}
                onDragEnd={(event) => {
                  setDragIndex(null);
                  setDropInsertionIndex(null);
                  onThumbnailDragEnd?.(event);
                }}
              >
                <OptimizedImage
                  src={
                    resolveCanvasLodImageSrc(
                      item.imageSrc,
                      item.imageAsset,
                      true
                    ) ?? item.imageSrc
                  }
                  alt={item.label ?? `Reference ${index + 1}`}
                  className="h-full w-full object-cover opacity-90 transition-opacity group-hover/thumb:opacity-100"
                />
                <span className="absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded bg-black/70 px-1 text-[9px] font-semibold text-white">
                  {index + 1}
                </span>
                {selected && canDragThumbnails ? (
                  <span className="absolute bottom-1 left-1 flex h-4 w-4 items-center justify-center rounded bg-black/65 text-zinc-200 opacity-0 transition-opacity group-hover/thumb:opacity-100">
                    <GripVertical size={11} />
                  </span>
                ) : null}
                {selected && items.length > 1 && onRemove ? (
                  <button
                    type="button"
                    aria-label={`Remove reference ${index + 1}`}
                    className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded bg-black/75 text-zinc-200 opacity-0 transition-opacity hover:bg-red-500/85 group-hover/thumb:opacity-100"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      onRemove(index);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        onRemove(index);
                      }
                    }}
                  >
                    <Trash2 size={10} />
                  </button>
                ) : null}
              </div>
            </React.Fragment>
          ))}
          {dropInsertionIndex === items.length ? (
            <div
              aria-hidden="true"
              className="h-12 w-1.5 shrink-0 rounded-full bg-emerald-300"
            />
          ) : null}
          {isStackDropPreviewActive ? (
            <div
              aria-hidden="true"
              className={cn(
                "flex h-12 w-14 shrink-0 items-center justify-center rounded border border-dashed bg-zinc-950/75 transition-colors",
                stackDropPreview === "armed"
                  ? "border-emerald-300/75 text-emerald-200"
                  : "border-cyan-300/65 text-cyan-200"
              )}
            >
              <Plus size={14} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
