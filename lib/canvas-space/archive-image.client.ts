"use client";

import { createCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import type { ArchivedImportedImageSource } from "@/lib/canvas-space/image-import";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import {
  getMediaBlobRecord,
  saveMediaBlob,
  saveMediaDataUrl,
} from "@/lib/local-store/media-store";
import type { LocalMediaSource } from "@/lib/local-store/types";

export async function archiveCanvasImageDataUrl({
  imageDataUrl,
  fileName,
  source = "upload",
}: {
  imageDataUrl: string;
  fileName?: string | null;
  source?: LocalMediaSource;
}): Promise<ArchivedImportedImageSource> {
  const managed = localBlobManager.lookupManagedObjectUrl(imageDataUrl);
  if (managed) {
    const existing = await getMediaBlobRecord(managed.mediaId);
    const liveImageUrl =
      (await localBlobManager.resolveMediaUrl(managed.mediaId, "original")) ??
      imageDataUrl;
    const liveThumbUrl =
      (await localBlobManager.resolveMediaUrl(managed.mediaId, "thumb")) ??
      liveImageUrl;
    const imageAsset = createCanvasImageAssetRef({
      mediaAssetId: managed.mediaId,
      imageUrl: liveImageUrl,
      thumbnailUrl: liveThumbUrl,
    });
    if (imageAsset) {
      return {
        imageUrl: liveImageUrl,
        thumbnailUrl: liveThumbUrl,
        imageAsset,
        width: existing?.width ?? null,
        height: existing?.height ?? null,
        mimeType: existing?.mimeType ?? null,
        bytes: existing?.byteSize ?? null,
      };
    }
  }

  const saved = await saveMediaDataUrl({
    dataUrl: imageDataUrl,
    fileName,
    source,
  });

  return {
    imageUrl: saved.imageUrl,
    thumbnailUrl: saved.thumbnailUrl,
    imageAsset: saved.imageAsset,
    width: saved.record.width,
    height: saved.record.height,
    mimeType: saved.record.mimeType,
    bytes: saved.record.byteSize,
  };
}

export async function archiveCanvasImageBlob({
  blob,
  fileName,
  source = "upload",
}: {
  blob: Blob;
  fileName?: string | null;
  source?: LocalMediaSource;
}): Promise<ArchivedImportedImageSource> {
  const saved = await saveMediaBlob({
    blob,
    fileName,
    source,
  });

  return {
    imageUrl: saved.imageUrl,
    thumbnailUrl: saved.thumbnailUrl,
    imageAsset: saved.imageAsset,
    width: saved.record.width,
    height: saved.record.height,
    mimeType: saved.record.mimeType,
    bytes: saved.record.byteSize,
  };
}
