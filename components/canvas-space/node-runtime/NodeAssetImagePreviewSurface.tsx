"use client";

import type { DragEvent, ReactNode, Ref, SyntheticEvent } from "react";
import { cn } from "@/lib/utils";
import CanvasImageStackPreview from "@/components/canvas-space/CanvasImageStackPreview";
import {
  CanvasImageNodeEmptyState,
} from "@/components/canvas-space/CanvasImageInputActions";
import { NodeMediaPreviewFrame } from "@/components/canvas-space/node-runtime/NodeMediaPreviewFrame";
import type { CanvasImageStackItem } from "@/lib/canvas-space/image-stack";

type NodeAssetImagePreviewSurfaceProps = {
  items: readonly CanvasImageStackItem[];
  stackNodeId: string;
  selected: boolean;
  emptyLabel: string;
  imageClassName?: string;
  topLeftOverlay?: ReactNode;
  topRightOverlay?: ReactNode;
  overlay?: ReactNode;
  surfaceRef?: Ref<HTMLDivElement>;
  stackDropPreview?: "candidate" | "armed" | null;
  onOpenImage?: (index: number) => void;
  onSelectPrimary?: (index: number) => void;
  onReorder?: (fromIndex: number, insertionIndex: number) => void;
  onRemove?: (index: number) => void;
  onPrimaryLoad?: (event: SyntheticEvent<HTMLImageElement>) => void;
  onPrimaryError?: () => void;
  onThumbnailDragStart?: (
    index: number,
    item: CanvasImageStackItem,
    event: DragEvent<HTMLElement>,
  ) => void;
  onThumbnailDragMove?: (event: DragEvent<HTMLElement>) => void;
  onThumbnailDragEnd?: (event: DragEvent<HTMLElement>) => void;
};

export function NodeAssetImagePreviewSurface({
  items,
  stackNodeId,
  selected,
  emptyLabel,
  imageClassName,
  topLeftOverlay,
  topRightOverlay,
  overlay,
  surfaceRef,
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
}: NodeAssetImagePreviewSurfaceProps) {
  const hasImage = items.length > 0 && Boolean(items[0]?.imageSrc);
  const stackDropLabel =
    stackDropPreview === "armed" ? "Release to stack" : "Drop to stack";

  return (
    <NodeMediaPreviewFrame
      ref={surfaceRef}
      data-canvas-node-asset-preview-surface=""
      className="w-full rounded-[inherit] bg-zinc-950"
    >
      {stackDropPreview && items.length <= 1 ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 z-0 rounded-[inherit] border-2 bg-zinc-900/70 transition-all duration-200",
            stackDropPreview === "armed"
              ? "translate-x-3 translate-y-3 rotate-1 border-emerald-300/45"
              : "translate-x-2 translate-y-2 rotate-[0.6deg] border-cyan-300/35",
          )}
        />
      ) : null}

      {stackDropPreview ? (
        <div
          className={cn(
            "pointer-events-none absolute right-3 top-3 z-20 rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide backdrop-blur-sm",
            stackDropPreview === "armed"
              ? "border-emerald-300/40 bg-emerald-950/75 text-emerald-100"
              : "border-cyan-300/35 bg-cyan-950/70 text-cyan-100",
          )}
        >
          {stackDropLabel}
        </div>
      ) : null}

      {hasImage ? (
        <CanvasImageStackPreview
          stackNodeId={stackNodeId}
          items={items}
          selected={selected}
          imageClassName={imageClassName}
          topLeftOverlay={topLeftOverlay}
          topRightOverlay={topRightOverlay}
          stackDropPreview={stackDropPreview}
          onSelectPrimary={onSelectPrimary}
          onOpenImage={onOpenImage}
          onReorder={onReorder}
          onRemove={onRemove}
          onPrimaryLoad={onPrimaryLoad}
          onPrimaryError={onPrimaryError}
          onThumbnailDragStart={onThumbnailDragStart}
          onThumbnailDragMove={onThumbnailDragMove}
          onThumbnailDragEnd={onThumbnailDragEnd}
        />
      ) : (
        <CanvasImageNodeEmptyState label={emptyLabel} />
      )}

      {!hasImage && topRightOverlay ? (
        <div className="absolute right-3 top-3 z-20 pointer-events-auto">
          {topRightOverlay}
        </div>
      ) : null}

      {overlay}
    </NodeMediaPreviewFrame>
  );
}
