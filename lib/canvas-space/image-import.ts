import type { Node } from "@xyflow/react";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  buildCanvasImageStackPatch,
  createCanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import {
  CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
  buildCanvasImageAssetNodeSize,
} from "@/lib/canvas-space/node-resize";
import {
  ALLOWED_IMAGE_INPUT_MIME_TYPES,
  MAX_IMAGE_INPUT_UPLOAD_BYTES,
  formatUploadSize,
} from "@/lib/upload-validation";

type CanvasPoint = {
  x: number;
  y: number;
};

type FileLike = {
  size: number;
  type: string;
};

type TransferItemLike = {
  kind: string;
  type: string;
};

export type ArchivedImportedImageSource = {
  imageUrl: string;
  thumbnailUrl?: string | null;
  imageAsset: CanvasImageAssetRef;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  bytes?: number | null;
};

const ALLOWED_IMAGE_MIME_TYPE_SET = new Set<string>(
  ALLOWED_IMAGE_INPUT_MIME_TYPES
);

function isSupportedCanvasImageMimeType(mimeType: string) {
  return ALLOWED_IMAGE_MIME_TYPE_SET.has(mimeType.trim().toLowerCase());
}

export function validateCanvasImageImportFile(file: FileLike):
  | { ok: true }
  | { ok: false; message: string } {
  const mimeType = file.type.trim().toLowerCase();

  if (!isSupportedCanvasImageMimeType(mimeType)) {
    return {
      ok: false,
      message: "Unsupported image type. Use JPG, PNG, WEBP, or GIF.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      message: "Image file is empty.",
    };
  }

  if (file.size > MAX_IMAGE_INPUT_UPLOAD_BYTES) {
    return {
      ok: false,
      message: `Image files must be ${formatUploadSize(
        MAX_IMAGE_INPUT_UPLOAD_BYTES
      )} or smaller.`,
    };
  }

  return { ok: true };
}

export function findFirstImageFile(files: Iterable<File>) {
  for (const file of files) {
    if (isSupportedCanvasImageMimeType(file.type)) {
      return file;
    }
  }

  return null;
}

export function findSupportedImageFiles(files: Iterable<File>) {
  return Array.from(files).filter((file) =>
    isSupportedCanvasImageMimeType(file.type)
  );
}

export function hasSupportedImageTransferItem(items: Iterable<TransferItemLike>) {
  for (const item of items) {
    if (item.kind === "file" && isSupportedCanvasImageMimeType(item.type)) {
      return true;
    }
  }

  return false;
}

export function buildImportedImageNode({
  id,
  imageDataUrl,
  persistentImageSrc = null,
  isPendingPersistentImageSrc = false,
  position,
  label = "Image Asset",
  aspect = null,
  width = null,
  height = null,
  mimeType = null,
  bytes = null,
  createdAt = null,
}: {
  id: string;
  imageDataUrl: string;
  persistentImageSrc?: string | null;
  isPendingPersistentImageSrc?: boolean;
  position: CanvasPoint;
  label?: string;
  aspect?: number | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  bytes?: number | null;
  createdAt?: string | null;
}): Node {
  const fitSize = buildCanvasImageAssetNodeSize({
    aspect,
    maxSize: CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
  });

  return {
    id,
    type: "imageAsset",
    position,
    data: {
      type: "imageAsset",
      label,
      ...buildCanvasImageStackPatch([
        createCanvasImageStackItem({
          id: `${id}-image-1`,
          imageSrc: imageDataUrl,
          label,
          persistentImageSrc,
          isPendingPersistentImageSrc,
          aspect,
          width,
          height,
          mimeType,
          bytes,
          createdAt,
        }),
      ]),
      ...(fitSize ? { ...fitSize, sizeMode: "auto" } : {}),
    },
  };
}

function readPositiveNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function buildArchivedImageMetadataPatch(archived: ArchivedImportedImageSource) {
  const width = readPositiveNumber(archived.width);
  const height = readPositiveNumber(archived.height);
  const aspect = width !== null && height !== null ? width / height : null;

  return {
    ...(aspect !== null ? { aspect } : {}),
    ...(width !== null ? { width: Math.round(width) } : {}),
    ...(height !== null ? { height: Math.round(height) } : {}),
    ...(archived.mimeType ? { mimeType: archived.mimeType } : {}),
    ...(readPositiveNumber(archived.bytes) !== null
      ? { bytes: Math.round(readPositiveNumber(archived.bytes)!) }
      : {}),
  };
}

export function commitImportedImagePersistentSource({
  data,
  previewUrl,
  imageDataUrl,
  keepPending = false,
}: {
  data: Record<string, unknown>;
  previewUrl: string;
  imageDataUrl: string;
  keepPending?: boolean;
}): Record<string, unknown> {
  const replacePreviewUrl = (value: unknown) =>
    value === previewUrl ? imageDataUrl : value;
  const didReplacePrimarySource =
    data.imageSrc === previewUrl ||
    data.image === previewUrl ||
    data.preview === previewUrl;

  return {
    ...data,
    imageSrc: replacePreviewUrl(data.imageSrc),
    image: replacePreviewUrl(data.image),
    preview: replacePreviewUrl(data.preview),
    images: Array.isArray(data.images)
      ? data.images.map((item) => {
          if (!item || typeof item !== "object") {
            return item;
          }

          const imageItem = item as Record<string, unknown>;
          if (imageItem.imageSrc !== previewUrl) {
            return imageItem;
          }

          return {
            ...imageItem,
            imageSrc: imageDataUrl,
            persistentImageSrc: keepPending ? imageDataUrl : null,
            isPendingPersistentImageSrc: keepPending ? true : null,
          };
        })
      : data.images,
    ...(didReplacePrimarySource
      ? {
          persistentImageSrc: keepPending ? imageDataUrl : null,
          isPendingPersistentImageSrc: keepPending ? true : null,
        }
      : {}),
  };
}

export function commitImportedImageArchivedSource({
  data,
  currentSourceUrl,
  archived,
}: {
  data: Record<string, unknown>;
  currentSourceUrl: string;
  archived: ArchivedImportedImageSource;
}): Record<string, unknown> {
  const metadataPatch = buildArchivedImageMetadataPatch(archived);
  const didReplacePrimarySource =
    data.imageSrc === currentSourceUrl ||
    data.image === currentSourceUrl ||
    data.preview === currentSourceUrl;
  const replaceSourceUrl = (value: unknown) =>
    value === currentSourceUrl ? archived.imageUrl : value;
  const primaryWidth = readPositiveNumber(archived.width);
  const primaryHeight = readPositiveNumber(archived.height);

  return {
    ...data,
    imageSrc: replaceSourceUrl(data.imageSrc),
    image: replaceSourceUrl(data.image),
    preview: replaceSourceUrl(data.preview),
    images: Array.isArray(data.images)
      ? data.images.map((item) => {
          if (!item || typeof item !== "object") {
            return item;
          }

          const imageItem = item as Record<string, unknown>;
          if (imageItem.imageSrc !== currentSourceUrl) {
            return imageItem;
          }

          return {
            ...imageItem,
            imageSrc: archived.imageUrl,
            imageAsset: archived.imageAsset,
            persistentImageSrc: null,
            isPendingPersistentImageSrc: null,
            ...metadataPatch,
          };
        })
      : data.images,
    ...(didReplacePrimarySource
      ? {
          imageAsset: archived.imageAsset,
          persistentImageSrc: null,
          isPendingPersistentImageSrc: null,
          ...(metadataPatch.aspect != null ? { aspect: metadataPatch.aspect } : {}),
          ...(primaryWidth !== null ? { imageWidth: Math.round(primaryWidth) } : {}),
          ...(primaryHeight !== null
            ? { imageHeight: Math.round(primaryHeight) }
            : {}),
        }
      : {}),
  };
}
