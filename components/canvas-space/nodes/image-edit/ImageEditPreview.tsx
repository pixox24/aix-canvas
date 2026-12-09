"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";
import { CanvasActionTooltip } from "@/components/canvas-space/CanvasActionButton";
import CanvasImageComparePreview from "@/components/canvas-space/CanvasImageComparePreview";
import CanvasResonanceLoader from "@/components/canvas-space/CanvasResonanceLoader";
import { NodeMediaPreviewFrame } from "@/components/canvas-space/node-runtime/NodeMediaPreviewFrame";
import {
  NodeEmptyState,
  NodeLoadingState,
} from "@/components/canvas-space/node-runtime/NodeRunStatus";
import {
  resolveCanvasLodImageSrc,
  useCanvasLowDetailMode,
} from "@/components/canvas-space/useCanvasViewportLod";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { cn } from "@/lib/utils";
import OptimizedImage from "@/components/shared/OptimizedImage";

function ImageCompareIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6h8v12H4z" />
      <path d="M12 6h8v12h-8z" strokeDasharray="2 2" />
      <path d="M12 6v12" />
    </svg>
  );
}

export function ImageEditPreview({
  isGenerating,
  generatedImage,
  activeSourceImage,
  activeSourceImages,
  imageAsset,
  isCompareEnabled,
  canCompare,
  comparePosition,
  onComparePositionChange,
  onToggleCompare,
  onRefreshImageAsset,
  topRightActions,
}: {
  isGenerating: boolean;
  generatedImage: string | null;
  activeSourceImage: string | null;
  activeSourceImages: readonly string[];
  imageAsset: CanvasImageAssetRef | null;
  isCompareEnabled: boolean;
  canCompare: boolean;
  comparePosition: number;
  onComparePositionChange: (position: number) => void;
  onToggleCompare: () => void;
  onRefreshImageAsset: () => void;
  topRightActions?: ReactNode;
}) {
  const isLowDetail = useCanvasLowDetailMode();
  const displayGeneratedSrc = resolveCanvasLodImageSrc(
    generatedImage,
    imageAsset,
    isLowDetail
  );
  const displaySourceSrc = resolveCanvasLodImageSrc(
    activeSourceImage,
    null,
    isLowDetail
  );

  return (
    <NodeMediaPreviewFrame
      data-canvas-node-image-edit-preview=""
      className="w-full bg-[#171717]"
    >
      <AnimatePresence mode="wait">
        {isGenerating ? (
          <motion.div
            key="generating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <NodeLoadingState
              label={<CanvasResonanceLoader label="Editing" />}
            />
          </motion.div>
        ) : generatedImage ? (
          <motion.div
            key="generated"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-3"
          >
            {isCompareEnabled && canCompare ? (
              <CanvasImageComparePreview
                beforeImage={activeSourceImage as string}
                afterImage={generatedImage}
                splitPosition={comparePosition}
                onSplitPositionChange={onComparePositionChange}
              />
            ) : (
              <OptimizedImage
                src={displayGeneratedSrc ?? generatedImage}
                alt="Generated"
                onError={() => {
                  if (imageAsset) onRefreshImageAsset();
                }}
                className="h-full w-full object-contain nodrag pointer-events-none"
              />
            )}
          </motion.div>
        ) : activeSourceImage ? (
          <motion.div
            key="source"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-3"
          >
            <OptimizedImage
              src={displaySourceSrc ?? activeSourceImage}
              alt="Source"
              className="h-full w-full object-contain nodrag pointer-events-none"
            />
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            className="rounded-md px-3 py-2"
          >
            <NodeEmptyState label="Connect or upload an image" />
          </motion.div>
        )}
      </AnimatePresence>
      {topRightActions ? (
        <div className="absolute right-4 top-4 z-20 flex items-center gap-1">
          {canCompare ? (
            <span className="group nodrag nopan inline-flex">
              <button
                type="button"
                aria-label="Toggle image compare"
                className={cn(
                  "nodrag nopan flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-black/20 text-zinc-500 backdrop-blur-sm transition-colors hover:border-[var(--canvas-accent)]/60 hover:bg-[var(--canvas-accent)]/20 hover:text-[var(--canvas-accent)]",
                  isCompareEnabled
                    ? "border-[var(--canvas-accent)]/60 bg-[var(--canvas-accent)]/20 text-[var(--canvas-accent)]"
                    : "border-white/10 bg-black/20 text-zinc-500"
                )}
                onPointerDownCapture={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleCompare();
                }}
                aria-pressed={isCompareEnabled}
              >
                <ImageCompareIcon />
              </button>
              <CanvasActionTooltip
                label="Compare"
                placement="bottom"
                align="end"
                size="compact"
              />
            </span>
          ) : null}
          {topRightActions}
        </div>
      ) : null}
    </NodeMediaPreviewFrame>
  );
}
