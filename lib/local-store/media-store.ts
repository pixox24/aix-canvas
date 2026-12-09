"use client";

import {
  createCanvasImageAssetRef,
  type CanvasImageAssetRef,
} from "@/lib/canvas-space/image-assets";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import {
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  LOCAL_STORE_NAMES,
} from "@/lib/local-store/db";
import { collectReferencedMediaIds } from "@/lib/local-store/state-hydration";
import {
  createLocalUuid,
  type LocalDraftRecord,
  type LocalMediaBlobRecord,
  type LocalMediaSource,
  type LocalProjectRecord,
  type LocalSnapshotRecord,
} from "@/lib/local-store/types";

const THUMBNAIL_MAX_EDGE = 360;
const THUMBNAIL_QUALITY = 0.82;

export const ALLOWED_STORED_RASTER_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
]);

export function assertAllowedStoredRasterMimeType(rawMimeType: string): string {
  const normalized = rawMimeType.split(";")[0]?.trim().toLowerCase() || "image/png";
  if (normalized === "image/jpg") {
    return "image/jpeg";
  }
  if (!ALLOWED_STORED_RASTER_MIME_TYPES.has(normalized)) {
    throw new Error(
      "出于安全策略，不支持存储 SVG 或非位图格式图片，请使用 PNG / JPG / WEBP / GIF。"
    );
  }
  return normalized;
}

export async function assertSafeRasterBlobHeader(blob: Blob): Promise<void> {
  if (blob.size <= 0) {
    throw new Error("图像文件数据为空。");
  }
  const head = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  const asciiPrefix = new TextDecoder("utf-8", { fatal: false })
    .decode(head)
    .trimStart()
    .toLowerCase();
  if (
    asciiPrefix.startsWith("<svg") ||
    asciiPrefix.startsWith("<?xml") ||
    asciiPrefix.startsWith("<!doctype") ||
    asciiPrefix.startsWith("<html") ||
    asciiPrefix.startsWith("<script")
  ) {
    throw new Error("检测到伪装成位图的 SVG/HTML 脚本内容，已拒绝存储。");
  }
}

type LocalMediaChangeListener = () => void;
const localMediaChangeListeners = new Set<LocalMediaChangeListener>();

export function subscribeLocalMediaChanges(listener: LocalMediaChangeListener) {
  localMediaChangeListeners.add(listener);
  return () => {
    localMediaChangeListeners.delete(listener);
  };
}

export function notifyLocalMediaChanged() {
  for (const listener of Array.from(localMediaChangeListeners)) {
    try {
      listener();
    } catch {
      // Never let one subscriber break media notifications.
    }
  }
}

export type SavedLocalMediaResult = {
  record: LocalMediaBlobRecord;
  imageUrl: string;
  thumbnailUrl: string;
  imageAsset: CanvasImageAssetRef;
};

export function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string } {
  const trimmed = dataUrl.trim();
  if (!trimmed.slice(0, 5).toLowerCase().startsWith("data:")) {
    throw new Error("Invalid image data URL.");
  }

  const commaIndex = trimmed.indexOf(",");
  if (commaIndex === -1) {
    throw new Error("Invalid image data URL.");
  }

  const header = trimmed.slice(5, commaIndex);
  const payload = trimmed.slice(commaIndex + 1);
  const headerParts = header.split(";").map((part) => part.trim()).filter(Boolean);
  const isBase64 = headerParts.some((part) => part.toLowerCase() === "base64");
  const rawMime =
    headerParts[0] && !headerParts[0].toLowerCase().startsWith("base64")
      ? headerParts[0]
      : "image/png";
  const mimeType = assertAllowedStoredRasterMimeType(rawMime);

  if (!isBase64) {
    const decoded = decodeURIComponent(payload);
    const bytes = new TextEncoder().encode(decoded);
    return {
      blob: new Blob([bytes], { type: mimeType }),
      mimeType,
    };
  }

  const normalizedPayload = payload.replace(/\s+/g, "");
  const binary = atob(normalizedPayload);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return {
    blob: new Blob([bytes], { type: mimeType }),
    mimeType,
  };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to encode image blob."));
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Failed to encode image blob."));
    };
    reader.readAsDataURL(blob);
  });
}

async function probeImageAndGenerateThumbnail(blob: Blob): Promise<{
  width: number | null;
  height: number | null;
  thumbnailBlob: Blob | null;
}> {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined"
  ) {
    return { width: null, height: null, thumbnailBlob: null };
  }

  const tempUrl = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = tempUrl;
    });

    if (!image || image.naturalWidth <= 0 || image.naturalHeight <= 0) {
      return { width: null, height: null, thumbnailBlob: null };
    }

    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const maxDim = Math.max(width, height);
    const scale = maxDim > THUMBNAIL_MAX_EDGE ? THUMBNAIL_MAX_EDGE / maxDim : 1;
    const thumbWidth = Math.max(1, Math.round(width * scale));
    const thumbHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = thumbWidth;
    canvas.height = thumbHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { width, height, thumbnailBlob: null };
    }

    ctx.drawImage(image, 0, 0, thumbWidth, thumbHeight);
    const preferredType =
      blob.type === "image/png" || blob.type === "image/webp"
        ? "image/webp"
        : "image/jpeg";

    const thumbnailBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
            return;
          }
          canvas.toBlob((fallback) => resolve(fallback), "image/jpeg", THUMBNAIL_QUALITY);
        },
        preferredType,
        THUMBNAIL_QUALITY
      );
    });
    canvas.width = 0;
    canvas.height = 0;

    return {
      width,
      height,
      thumbnailBlob,
    };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export async function saveMediaBlob(input: {
  blob: Blob;
  thumbnailBlob?: Blob | null;
  width?: number | null;
  height?: number | null;
  fileName?: string | null;
  source?: LocalMediaSource;
  prompt?: string | null;
  modelName?: string | null;
  id?: string;
}): Promise<SavedLocalMediaResult> {
  const id = input.id?.trim() || createLocalUuid("media");
  const mimeType = assertAllowedStoredRasterMimeType(
    input.blob.type?.trim().toLowerCase() || "image/png"
  );
  await assertSafeRasterBlobHeader(input.blob);

  const normalizedBlob =
    input.blob.type === mimeType
      ? input.blob
      : new Blob([input.blob], { type: mimeType });

  let prebuiltThumbnailBlob: Blob | null = null;
  if (input.thumbnailBlob && input.thumbnailBlob.size > 0) {
    const thumbMime = assertAllowedStoredRasterMimeType(
      input.thumbnailBlob.type?.trim().toLowerCase() || "image/webp"
    );
    await assertSafeRasterBlobHeader(input.thumbnailBlob);
    prebuiltThumbnailBlob =
      input.thumbnailBlob.type === thumbMime
        ? input.thumbnailBlob
        : new Blob([input.thumbnailBlob], { type: thumbMime });
  }

  const hasKnownDims =
    typeof input.width === "number" &&
    input.width > 0 &&
    typeof input.height === "number" &&
    input.height > 0;

  const probed =
    prebuiltThumbnailBlob && hasKnownDims
      ? {
          width: input.width ?? null,
          height: input.height ?? null,
          thumbnailBlob: prebuiltThumbnailBlob,
        }
      : await probeImageAndGenerateThumbnail(normalizedBlob);

  const record: LocalMediaBlobRecord = {
    id,
    blob: normalizedBlob,
    thumbnailBlob: prebuiltThumbnailBlob ?? probed.thumbnailBlob,
    mimeType,
    width: hasKnownDims ? (input.width ?? null) : probed.width,
    height: hasKnownDims ? (input.height ?? null) : probed.height,
    byteSize: normalizedBlob.size,
    fileName: input.fileName?.trim() || null,
    source: input.source ?? "upload",
    prompt: input.prompt ?? null,
    modelName: input.modelName ?? null,
    createdAt: new Date().toISOString(),
  };

  await idbPut(LOCAL_STORE_NAMES.mediaBlobs, record);
  const { originalUrl, thumbUrl } = localBlobManager.registerBlob(
    record.id,
    record.blob,
    record.thumbnailBlob,
    { replaceExisting: Boolean(input.id) }
  );
  notifyLocalMediaChanged();

  const imageAsset = createCanvasImageAssetRef({
    mediaAssetId: record.id,
    imageUrl: originalUrl,
    thumbnailUrl: thumbUrl,
  });

  if (!imageAsset) {
    throw new Error("Failed to construct local media asset reference.");
  }

  return {
    record,
    imageUrl: originalUrl,
    thumbnailUrl: thumbUrl,
    imageAsset,
  };
}

export async function saveMediaDataUrl(input: {
  dataUrl: string;
  fileName?: string | null;
  source?: LocalMediaSource;
  prompt?: string | null;
  modelName?: string | null;
  id?: string;
}): Promise<SavedLocalMediaResult> {
  const { blob } = dataUrlToBlob(input.dataUrl);
  return saveMediaBlob({
    blob,
    fileName: input.fileName,
    source: input.source,
    prompt: input.prompt,
    modelName: input.modelName,
    id: input.id,
  });
}

export async function getMediaBlobRecord(
  id: string
): Promise<LocalMediaBlobRecord | null> {
  return idbGet<LocalMediaBlobRecord>(LOCAL_STORE_NAMES.mediaBlobs, id);
}

export async function listMediaBlobs(options?: {
  source?: LocalMediaSource | LocalMediaSource[];
  limit?: number;
}): Promise<LocalMediaBlobRecord[]> {
  const all = await idbGetAll<LocalMediaBlobRecord>(LOCAL_STORE_NAMES.mediaBlobs);
  const sources = options?.source
    ? Array.isArray(options.source)
      ? new Set(options.source)
      : new Set([options.source])
    : null;

  const filtered = sources
    ? all.filter((item) => sources.has(item.source))
    : all;

  filtered.sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );

  return options?.limit ? filtered.slice(0, options.limit) : filtered;
}

export async function deleteMediaBlob(id: string): Promise<void> {
  localBlobManager.revokeMedia(id);
  await idbDelete(LOCAL_STORE_NAMES.mediaBlobs, id);
  notifyLocalMediaChanged();
}

export type MediaReferenceReport = {
  isReferenced: boolean;
  projectIds: string[];
  projectNames: string[];
  referencedInDrafts: boolean;
};

export async function inspectMediaReferences(
  mediaId: string
): Promise<MediaReferenceReport> {
  const targetId = mediaId.trim();
  if (!targetId) {
    return {
      isReferenced: false,
      projectIds: [],
      projectNames: [],
      referencedInDrafts: false,
    };
  }

  const [projects, snapshots, drafts] = await Promise.all([
    idbGetAll<LocalProjectRecord>(LOCAL_STORE_NAMES.projects),
    idbGetAll<LocalSnapshotRecord>(LOCAL_STORE_NAMES.snapshots),
    idbGetAll<LocalDraftRecord>(LOCAL_STORE_NAMES.drafts),
  ]);

  const projectById = new Map(projects.map((project) => [project.id, project]));
  const matchedProjectIds = new Set<string>();

  for (const project of projects) {
    if (project.coverMediaId === targetId) {
      matchedProjectIds.add(project.id);
    }
  }

  for (const snapshotRecord of snapshots) {
    const ids = collectReferencedMediaIds(snapshotRecord.snapshot.state);
    if (ids.includes(targetId)) {
      matchedProjectIds.add(snapshotRecord.projectId);
    }
  }

  let referencedInDrafts = false;
  for (const draft of drafts) {
    const ids = collectReferencedMediaIds(draft.state);
    if (ids.includes(targetId)) {
      referencedInDrafts = true;
      if (draft.projectId) {
        matchedProjectIds.add(draft.projectId);
      }
    }
  }

  const projectIds = Array.from(matchedProjectIds);
  const projectNames = projectIds.map(
    (id) => projectById.get(id)?.name || "未命名画板"
  );

  return {
    isReferenced: projectIds.length > 0 || referencedInDrafts,
    projectIds,
    projectNames,
    referencedInDrafts,
  };
}

export async function gcUnreferencedMediaBlobs(options?: {
  includeLibrarySources?: boolean;
  protectedMediaIds?: Iterable<string>;
  dryRun?: boolean;
}): Promise<{ removedIds: string[]; freedBytes: number }> {
  const [projects, snapshots, drafts, mediaBlobs] = await Promise.all([
    idbGetAll<LocalProjectRecord>(LOCAL_STORE_NAMES.projects),
    idbGetAll<LocalSnapshotRecord>(LOCAL_STORE_NAMES.snapshots),
    idbGetAll<LocalDraftRecord>(LOCAL_STORE_NAMES.drafts),
    idbGetAll<LocalMediaBlobRecord>(LOCAL_STORE_NAMES.mediaBlobs),
  ]);

  const referencedIds = new Set<string>();
  if (options?.protectedMediaIds) {
    for (const id of options.protectedMediaIds) {
      if (id?.trim()) {
        referencedIds.add(id.trim());
      }
    }
  }
  for (const project of projects) {
    if (project.coverMediaId) {
      referencedIds.add(project.coverMediaId);
    }
  }
  for (const snapshotRecord of snapshots) {
    for (const mediaId of collectReferencedMediaIds(snapshotRecord.snapshot.state)) {
      referencedIds.add(mediaId);
    }
  }
  for (const draftRecord of drafts) {
    for (const mediaId of collectReferencedMediaIds(draftRecord.state)) {
      referencedIds.add(mediaId);
    }
  }

  const removable = mediaBlobs.filter((record) => {
    if (referencedIds.has(record.id)) {
      return false;
    }
    if (!options?.includeLibrarySources && record.source !== "cover") {
      return false;
    }
    return true;
  });

  const removedIds: string[] = [];
  let freedBytes = 0;

  for (const record of removable) {
    removedIds.push(record.id);
    freedBytes += record.byteSize + (record.thumbnailBlob?.size ?? 0);
    if (!options?.dryRun) {
      await deleteMediaBlob(record.id);
    }
  }

  return { removedIds, freedBytes };
}
