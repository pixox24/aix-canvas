"use client";

import { useCallback, useRef } from "react";
import { useStore } from "@xyflow/react";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { isSafeCanvasImageUrl } from "@/lib/canvas-space/image-persistence";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import { buildIdbMediaUri, parseIdbMediaUri } from "@/lib/local-store/types";

export const CANVAS_LOD_ENTER_ZOOM = 0.48;
export const CANVAS_LOD_EXIT_ZOOM = 0.58;

/**
 * Hysteresis-stabilized low-detail mode selector.
 * Returns `true` when zoomed far out (`zoom <= 0.48`) and stays `true` until `zoom >= 0.58`,
 * causing zero re-renders during panning or normal zooming outside the threshold band.
 */
export function useCanvasLowDetailMode(): boolean {
  const prevLowDetailRef = useRef(false);

  const selector = useCallback(
    (state: { transform: [number, number, number] }) => {
      const zoom = state.transform[2] ?? 1;
      const next = prevLowDetailRef.current
        ? zoom < CANVAS_LOD_EXIT_ZOOM
        : zoom <= CANVAS_LOD_ENTER_ZOOM;
      prevLowDetailRef.current = next;
      return next;
    },
    []
  );

  return useStore(selector);
}

function isRenderableLiveThumbnailUrl(value: string | null | undefined): value is string {
  if (!value || !value.trim()) {
    return false;
  }
  if (parseIdbMediaUri(value)) {
    return false;
  }
  return isSafeCanvasImageUrl(value);
}

/**
 * Resolves a lightweight 320px WebP thumbnail URL when `preferThumbnail` is true
 * (e.g. zoomed-out canvas LOD or 56px reference strip thumbnails), avoiding 2K/4K RGBA GPU texture thrashing.
 */
export function resolveCanvasLodImageSrc(
  primarySrc: string | null | undefined,
  imageAsset?: CanvasImageAssetRef | null,
  preferThumbnail = false
): string | null {
  if (!primarySrc) {
    return null;
  }

  if (!preferThumbnail) {
    return primarySrc;
  }

  if (isRenderableLiveThumbnailUrl(imageAsset?.thumbnailUrl)) {
    return imageAsset.thumbnailUrl;
  }

  const mediaId =
    imageAsset?.mediaAssetId ??
    parseIdbMediaUri(imageAsset?.thumbnailUrl)?.mediaId ??
    parseIdbMediaUri(imageAsset?.imageUrl)?.mediaId ??
    localBlobManager.lookupManagedObjectUrl(primarySrc)?.mediaId ??
    null;

  if (mediaId) {
    const cachedThumb = localBlobManager.getCachedMediaUrl(mediaId, "thumb");
    if (cachedThumb) {
      return cachedThumb;
    }
    // Warm up thumbnail asynchronously for subsequent renders without blocking paint
    void localBlobManager.resolveUri(buildIdbMediaUri(mediaId, "thumb")).catch(() => {});
  }

  return primarySrc;
}
