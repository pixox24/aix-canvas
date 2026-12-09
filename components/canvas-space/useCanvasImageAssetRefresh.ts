"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createCanvasImageAssetRef,
  getCanvasImageAssetRefKey,
  type CanvasImageAssetRef,
} from "@/lib/canvas-space/image-assets";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import { parseIdbMediaUri } from "@/lib/local-store/types";

export type CanvasResolvedImageAsset = {
  imageUrl: string;
  thumbnailUrl: string | null;
  imageAsset: CanvasImageAssetRef;
};

/**
 * Resolves `idb://media/<id>` or stale local `blob:` references from IndexedDB `media_blobs`
 * via LocalBlobManager so every image node self-heals cleanly across browser reloads.
 */
export function useCanvasImageAssetRefresh({
  imageAsset,
  currentImageUrl,
  onResolved,
  enabled = true,
}: {
  imageAsset: CanvasImageAssetRef | null | undefined;
  currentImageUrl?: string | null;
  onResolved: (resolved: CanvasResolvedImageAsset) => void;
  enabled?: boolean;
}) {
  const [isRefreshingImageAsset, setIsRefreshingImageAsset] = useState(false);
  const lastHydratedKeyRef = useRef<string | null>(null);
  const assetKey = getCanvasImageAssetRefKey(imageAsset);
  const mediaId =
    imageAsset?.mediaAssetId ??
    parseIdbMediaUri(imageAsset?.imageUrl)?.mediaId ??
    null;

  const missingLiveDisplayUrl =
    currentImageUrl !== undefined &&
    (!currentImageUrl ||
      Boolean(parseIdbMediaUri(currentImageUrl)) ||
      (currentImageUrl.startsWith("blob:") &&
        !localBlobManager.lookupManagedObjectUrl(currentImageUrl)));

  const needsHydration = Boolean(
    mediaId &&
      (missingLiveDisplayUrl ||
        !imageAsset?.imageUrl ||
        Boolean(parseIdbMediaUri(imageAsset.imageUrl)) ||
        (imageAsset.imageUrl.startsWith("blob:") &&
          !localBlobManager.lookupManagedObjectUrl(imageAsset.imageUrl)))
  );

  const refreshImageAsset = useCallback(async () => {
    if (!mediaId) {
      return null;
    }

    setIsRefreshingImageAsset(true);
    try {
      const liveUrl = await localBlobManager.resolveMediaUrl(mediaId, "original");
      if (!liveUrl) {
        return null;
      }

      const liveThumbUrl =
        (await localBlobManager.resolveMediaUrl(mediaId, "thumb")) ?? liveUrl;

      const resolvedAsset = createCanvasImageAssetRef({
        generationId: imageAsset?.generationId ?? null,
        mediaAssetId: mediaId,
        imageUrl: liveUrl,
        thumbnailUrl: liveThumbUrl,
      });

      if (!resolvedAsset) {
        return null;
      }

      const resolved: CanvasResolvedImageAsset = {
        imageUrl: liveUrl,
        thumbnailUrl: liveThumbUrl,
        imageAsset: resolvedAsset,
      };
      onResolved(resolved);
      return resolved;
    } finally {
      setIsRefreshingImageAsset(false);
    }
  }, [imageAsset?.generationId, mediaId, onResolved]);

  useEffect(() => {
    if (!enabled || !needsHydration || !assetKey) {
      return;
    }

    if (lastHydratedKeyRef.current === assetKey) {
      return;
    }

    lastHydratedKeyRef.current = assetKey;
    void refreshImageAsset();
  }, [assetKey, enabled, needsHydration, refreshImageAsset]);

  return {
    isRefreshingImageAsset,
    refreshImageAsset,
  };
}
