"use client";

import { AnimatePresence, motion } from "framer-motion";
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
import OptimizedImage from "@/components/shared/OptimizedImage";

export function ImageGeneratorPreview({
  imageUrl,
  imageAsset,
  isRunning,
  onRefreshAsset,
}: {
  imageUrl: string | null;
  imageAsset: CanvasImageAssetRef | null;
  isRunning: boolean;
  onRefreshAsset: () => void;
}) {
  const isLowDetail = useCanvasLowDetailMode();
  const displayUrl = resolveCanvasLodImageSrc(imageUrl, imageAsset, isLowDetail);
  return (
    <NodeMediaPreviewFrame
      data-canvas-node-image-pilot-output=""
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
    >
      <AnimatePresence mode="wait">
        {isRunning ? (
          <motion.div
            key="generating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <NodeLoadingState
              label={<CanvasResonanceLoader label="Generating" />}
            />
          </motion.div>
        ) : displayUrl ? (
          <motion.div
            key="generated"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-4"
          >
            <OptimizedImage
              src={displayUrl}
              alt="Generated"
              onError={() => {
                if (imageAsset) onRefreshAsset();
              }}
              className="nodrag pointer-events-none h-full w-full object-contain"
            />
          </motion.div>
        ) : (
          <motion.div key="empty">
            <NodeEmptyState label="No image yet" />
          </motion.div>
        )}
      </AnimatePresence>
    </NodeMediaPreviewFrame>
  );
}
