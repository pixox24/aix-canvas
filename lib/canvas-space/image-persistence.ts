import { readCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { buildIdbMediaUri, parseIdbMediaUri } from "@/lib/local-store/types";

const UNSAFE_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const SAFE_RASTER_DATA_IMAGE_PREFIXES = [
  "data:image/png",
  "data:image/jpeg",
  "data:image/jpg",
  "data:image/webp",
  "data:image/gif",
  "data:image/avif",
  "data:image/bmp",
] as const;

const URL_BEARING_NODE_KEYS = new Set([
  "imageSrc",
  "image",
  "preview",
  "sourceImage",
  "localImage",
  "thumbnailUrl",
  "persistentImageSrc",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isUnsafeObjectKey(key: string): boolean {
  return UNSAFE_OBJECT_KEYS.has(key);
}

/**
 * Validates that a candidate image URL uses a safe renderable/persisted scheme.
 * Explicitly blocks `javascript:`, `vbscript:`, `data:text/*`, and `data:image/svg+xml`
 * to prevent Stored XSS via imported `.canvas.json` / `.canvas.bundle.json` files.
 */
export function isSafeCanvasImageUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return false;
  }

  const lower = trimmed.toLowerCase();
  if (parseIdbMediaUri(trimmed)) {
    return true;
  }

  if (lower.startsWith("blob:http://") || lower.startsWith("blob:https://") || lower.startsWith("blob:null/")) {
    return true;
  }

  // Allow test/mock `blob:` URLs such as `blob:1` while blocking scriptable schemes
  if (lower.startsWith("blob:")) {
    return true;
  }

  if (lower.startsWith("data:")) {
    return SAFE_RASTER_DATA_IMAGE_PREFIXES.some((prefix) =>
      lower.startsWith(`${prefix};`) || lower.startsWith(`${prefix},`)
    );
  }

  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return true;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }

  return false;
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function isInlineCanvasImageSource(value: unknown) {
  if (typeof value !== "string") {
    return false;
  }

  const normalized = value.trim().toLowerCase();
  return normalized.startsWith("data:image/") || normalized.startsWith("blob:");
}

function readPersistedImageAssetUrl(value: unknown) {
  const imageAsset = readCanvasImageAssetRef(value);
  if (!imageAsset) {
    return null;
  }

  if (imageAsset.mediaAssetId) {
    return buildIdbMediaUri(imageAsset.mediaAssetId, "original");
  }

  const candidate = readString(imageAsset.imageUrl);
  return candidate && isSafeCanvasImageUrl(candidate) ? candidate : null;
}

function sanitizeImageAssetObject(value: unknown): unknown {
  const imageAsset = readCanvasImageAssetRef(value);
  if (!imageAsset) {
    return isRecord(value) ? null : value;
  }

  if (!imageAsset.mediaAssetId) {
    if (!isSafeCanvasImageUrl(imageAsset.imageUrl)) {
      return null;
    }
    return {
      ...imageAsset,
      ...(imageAsset.thumbnailUrl && !isSafeCanvasImageUrl(imageAsset.thumbnailUrl)
        ? { thumbnailUrl: null }
        : {}),
    };
  }

  return {
    ...imageAsset,
    imageUrl: buildIdbMediaUri(imageAsset.mediaAssetId, "original"),
    thumbnailUrl: imageAsset.thumbnailUrl
      ? buildIdbMediaUri(imageAsset.mediaAssetId, "thumb")
      : null,
  };
}

function replaceInlineImageWithAssetUrl(value: unknown, imageAsset: unknown) {
  const imageUrl = readPersistedImageAssetUrl(imageAsset);
  if (imageUrl && isInlineCanvasImageSource(value)) {
    return imageUrl;
  }
  if (typeof value === "string" && value.trim() && !isSafeCanvasImageUrl(value)) {
    return imageUrl ?? null;
  }
  return value;
}

/**
 * Strips only genuinely unarchived transient preview fields (`isPendingPersistentImageSrc`)
 * while preserving managed LocalBlobManager `blob:` URLs and `imageAsset`-backed images
 * across Undo/Redo, Copy/Paste, Draft autosave, and Project Save.
 */
export function stripTransientCanvasNodeData(
  value: unknown,
  options?: {
    isManagedBlobUrl?: (url: string) => boolean;
  }
): unknown {
  if (Array.isArray(value)) {
    return value
      .map((item) => stripTransientCanvasNodeData(item, options))
      .filter((item) => item !== undefined);
  }

  if (!isRecord(value)) {
    return value;
  }

  const output: Record<string, unknown> = {};
  const isPendingPreview = value.isPendingPersistentImageSrc === true;
  const siblingAsset = readCanvasImageAssetRef(value.imageAsset);
  const hasBackedAsset = Boolean(
    siblingAsset?.mediaAssetId || parseIdbMediaUri(siblingAsset?.imageUrl)
  );

  for (const [key, childValue] of Object.entries(value)) {
    if (isUnsafeObjectKey(key) || key === "isPendingPersistentImageSrc") {
      continue;
    }

    if (key === "imageSrc" || key === "image" || key === "preview") {
      const persistentImageSrc =
        typeof value.persistentImageSrc === "string" &&
        isSafeCanvasImageUrl(value.persistentImageSrc)
          ? value.persistentImageSrc
          : null;

      if (persistentImageSrc) {
        output[key] = persistentImageSrc;
        continue;
      }

      if (typeof childValue === "string") {
        if (!isSafeCanvasImageUrl(childValue)) {
          continue;
        }

        if (childValue.trim().toLowerCase().startsWith("blob:")) {
          const isManaged = options?.isManagedBlobUrl?.(childValue) ?? false;
          if (isPendingPreview && !isManaged && !hasBackedAsset) {
            continue;
          }
        }
      }
    } else if (
      URL_BEARING_NODE_KEYS.has(key) &&
      typeof childValue === "string" &&
      childValue.trim() &&
      !isSafeCanvasImageUrl(childValue)
    ) {
      continue;
    }

    output[key] = stripTransientCanvasNodeData(childValue, options);
  }

  return output;
}

export function sanitizeCanvasNodeDataForPersistence(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeCanvasNodeDataForPersistence(item));
  }

  if (!isRecord(value)) {
    return value;
  }

  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (isUnsafeObjectKey(key)) {
      continue;
    }

    if (
      key === "imageAsset" ||
      key === "sourceImageAsset" ||
      key === "localImageAsset" ||
      key === "frozenOutputAsset"
    ) {
      next[key] = sanitizeImageAssetObject(item);
      continue;
    }

    if (key === "sourceImageAssets" && Array.isArray(item)) {
      next[key] = item.map((assetItem) => sanitizeImageAssetObject(assetItem));
      continue;
    }

    if (
      URL_BEARING_NODE_KEYS.has(key) &&
      typeof item === "string" &&
      item.trim() &&
      !isSafeCanvasImageUrl(item)
    ) {
      continue;
    }

    if (key === "sourceImages" && Array.isArray(item)) {
      next[key] = item.filter(
        (entry) => typeof entry !== "string" || isSafeCanvasImageUrl(entry)
      );
      continue;
    }

    next[key] = sanitizeCanvasNodeDataForPersistence(item);
  }

  const primaryAsset = next.imageAsset;
  for (const key of ["imageSrc", "image", "preview"]) {
    if (key in next) {
      next[key] = replaceInlineImageWithAssetUrl(next[key], primaryAsset);
    }
  }

  if ("sourceImage" in next) {
    next.sourceImage = replaceInlineImageWithAssetUrl(
      next.sourceImage,
      next.sourceImageAsset
    );
  }

  if ("localImage" in next) {
    next.localImage = replaceInlineImageWithAssetUrl(
      next.localImage,
      next.localImageAsset
    );
  }

  if (next.frozenOutputKind === "image" && "frozenOutput" in next) {
    next.frozenOutput = replaceInlineImageWithAssetUrl(
      next.frozenOutput,
      next.frozenOutputAsset
    );
  }

  if (Array.isArray(next.sourceImages) && Array.isArray(next.sourceImageAssets)) {
    next.sourceImages = next.sourceImages.map((item, index) =>
      replaceInlineImageWithAssetUrl(
        item,
        (next.sourceImageAssets as unknown[])[index]
      )
    );
  }

  return next;
}
