import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import type {
  ImageToolsCropAspect,
  ImageToolsCropHandle,
  ImageToolsMaxSide,
  ImageToolsNormalizedRect,
  ImageToolsOutputFormat,
  ImageToolsRotation,
  ImageToolsSettings,
} from "@/lib/canvas-space/image-tools";

export type ImageToolsNodeData = Partial<ImageToolsSettings> & {
  label?: string;
  localImage?: string | null;
  localImageMimeType?: string | null;
  localImageBytes?: number | null;
  image?: string | null;
  preview?: string | null;
  imageSrc?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  outputMimeType?: string | null;
  originalWidth?: number | null;
  originalHeight?: number | null;
  outputWidth?: number | null;
  outputHeight?: number | null;
  outputBytes?: number | null;
  isPendingPersistentImageSrc?: boolean | null;
  isOutputStale?: boolean;
  errorMessage?: string | null;
  isFrozen?: boolean;
  frozenOutput?: string | null;
  frozenOutputKind?: "image" | null;
  frozenOutputAsset?: CanvasImageAssetRef | null;
};

export type ImageToolsDimensions = {
  width: number;
  height: number;
};

export type ImageToolsDisplayBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type ImageToolsPointerPosition = {
  normalizedX: number;
  normalizedY: number;
  pixelX: number;
  pixelY: number;
};

export type ImageToolsCropDragState =
  | {
      kind: "move";
      startRect: ImageToolsNormalizedRect;
      startPointer: { x: number; y: number };
    }
  | {
      kind: "resize";
      handle: ImageToolsCropHandle;
      startRect: ImageToolsNormalizedRect;
      pointerOffset: { x: number; y: number };
    };

export const MAX_SIDE_PRESETS = [1024, 1536, 2048] as const;

export const CROP_OPTIONS: ImageToolsCropAspect[] = [
  "none",
  "1:1",
  "4:5",
  "3:4",
  "2:3",
  "16:9",
  "9:16",
  "custom",
];

export const FORMAT_OPTIONS: ImageToolsOutputFormat[] = [
  "auto",
  "jpeg",
  "png",
  "webp",
];

export const CROP_HANDLES: Array<{
  handle: ImageToolsCropHandle;
  className: string;
  cursorClassName: string;
}> = [
  {
    handle: "top-left",
    className: "-left-1.5 -top-1.5",
    cursorClassName: "cursor-nwse-resize",
  },
  {
    handle: "top-center",
    className: "left-1/2 -top-1.5 -translate-x-1/2",
    cursorClassName: "cursor-ns-resize",
  },
  {
    handle: "top-right",
    className: "-right-1.5 -top-1.5",
    cursorClassName: "cursor-nesw-resize",
  },
  {
    handle: "right-center",
    className: "-right-1.5 top-1/2 -translate-y-1/2",
    cursorClassName: "cursor-ew-resize",
  },
  {
    handle: "bottom-right",
    className: "-bottom-1.5 -right-1.5",
    cursorClassName: "cursor-nwse-resize",
  },
  {
    handle: "bottom-center",
    className: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2",
    cursorClassName: "cursor-ns-resize",
  },
  {
    handle: "bottom-left",
    className: "-bottom-1.5 -left-1.5",
    cursorClassName: "cursor-nesw-resize",
  },
  {
    handle: "left-center",
    className: "-left-1.5 top-1/2 -translate-y-1/2",
    cursorClassName: "cursor-ew-resize",
  },
];

export const MISSING_SOURCE_MESSAGE =
  "Add or connect an image before running Image Tools.";
export const IMAGE_TOOLS_OBJECT_URL_REVOKE_DELAY_MS = 30_000;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function formatImageDimensionLabel(dimensions: ImageToolsDimensions | null) {
  if (!dimensions?.width || !dimensions?.height) {
    return null;
  }

  return `${Math.round(dimensions.width)} x ${Math.round(dimensions.height)}`;
}

export function formatBytesLabel(bytes: number | null | undefined) {
  if (!bytes || bytes <= 0) {
    return null;
  }

  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readDataUrlMimeType(source: string | null | undefined) {
  if (!source?.startsWith("data:")) {
    return null;
  }

  const endIndex = source.indexOf(";");
  if (endIndex <= 5) {
    return null;
  }

  return source.slice(5, endIndex);
}

export function readImageMimeType(source: string | null | undefined) {
  const dataUrlMimeType = readDataUrlMimeType(source);
  if (dataUrlMimeType) {
    return dataUrlMimeType;
  }

  if (!source) {
    return null;
  }

  const normalizedSource = source.toLowerCase();
  if (normalizedSource.includes(".png")) return "image/png";
  if (normalizedSource.includes(".webp")) return "image/webp";
  if (normalizedSource.includes(".gif")) return "image/gif";
  if (normalizedSource.includes(".jpeg") || normalizedSource.includes(".jpg")) {
    return "image/jpeg";
  }

  return null;
}

export function formatImageFormatLabel(mimeType: string | null | undefined) {
  if (!mimeType) {
    return null;
  }

  const normalizedMimeType = mimeType.toLowerCase();
  if (normalizedMimeType === "image/jpeg") return "JPEG";
  if (normalizedMimeType === "image/png") return "PNG";
  if (normalizedMimeType === "image/webp") return "WEBP";
  if (normalizedMimeType === "image/gif") return "GIF";

  const [, subtype] = normalizedMimeType.split("/");
  return subtype ? subtype.toUpperCase() : null;
}

export function estimateDataUrlBytes(source: string | null | undefined) {
  if (!source?.startsWith("data:")) {
    return null;
  }

  const separatorIndex = source.indexOf(",");
  if (separatorIndex === -1) {
    return null;
  }

  const header = source.slice(0, separatorIndex);
  const payload = source.slice(separatorIndex + 1);

  if (header.includes(";base64")) {
    const paddingLength = payload.endsWith("==")
      ? 2
      : payload.endsWith("=")
        ? 1
        : 0;
    return Math.max(0, Math.floor((payload.length * 3) / 4) - paddingLength);
  }

  try {
    return new TextEncoder().encode(decodeURIComponent(payload)).length;
  } catch {
    return null;
  }
}

export function getMaxSideControlValue(maxSide: ImageToolsMaxSide) {
  if (maxSide === "original") {
    return "original";
  }

  return MAX_SIDE_PRESETS.includes(maxSide as (typeof MAX_SIDE_PRESETS)[number])
    ? String(maxSide)
    : "custom";
}

export function getNodeDataRecord(data: ImageToolsNodeData) {
  return data as Record<string, unknown>;
}

export function getCropOptionLabel(aspect: ImageToolsCropAspect) {
  switch (aspect) {
    case "none":
      return "None";
    case "custom":
      return "Custom";
    default:
      return aspect;
  }
}

export function getImageToolsTransformedDimensions(
  width: number,
  height: number,
  rotation: ImageToolsRotation
): ImageToolsDimensions {
  if (rotation === 90 || rotation === 270) {
    return { width: height, height: width };
  }

  return { width, height };
}

export function loadImageElement(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This image could not be loaded."));
    image.src = source;
  });
}

export function getImageToolsFileExtension(mimeType: string | null | undefined) {
  const normalized = mimeType?.split(";")[0]?.trim().toLowerCase();
  if (normalized === "image/jpeg" || normalized === "image/jpg") {
    return "jpg";
  }
  if (normalized === "image/webp") {
    return "webp";
  }
  return "png";
}

export function readImageToolsBlobAsDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("Failed to preserve the processed image."));
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Failed to preserve the processed image."));
    };
    reader.readAsDataURL(blob);
  });
}
