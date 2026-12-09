import {
  getCanvasPerformanceNow,
  recordCanvasPerformanceMeasure,
} from "@/lib/canvas-space/performance-debug";
import {
  IMAGE_TOOLS_MAX_DECODED_PIXELS,
  IMAGE_TOOLS_MAX_OUTPUT_SIDE,
  IMAGE_TOOLS_MIN_CUSTOM_MAX_SIDE,
} from "@/lib/canvas-space/image-tools-limits";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";

export { IMAGE_TOOLS_MAX_DECODED_PIXELS, IMAGE_TOOLS_MAX_OUTPUT_SIDE };

export type ImageToolsOutputFormat = "auto" | "jpeg" | "png" | "webp";
export type ImageToolsCropAspect =
  | "none"
  | "custom"
  | "1:1"
  | "4:5"
  | "3:4"
  | "2:3"
  | "16:9"
  | "9:16";
export type ImageToolsRotation = 0 | 90 | 180 | 270;
export type ImageToolsMaxSide = number | "original";
export type ImageToolsNormalizedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export type ImageToolsCropHandle =
  | "top-left"
  | "top-center"
  | "top-right"
  | "right-center"
  | "bottom-right"
  | "bottom-center"
  | "bottom-left"
  | "left-center";

export type ImageToolsSettings = {
  maxSide: ImageToolsMaxSide;
  outputFormat: ImageToolsOutputFormat;
  quality: number;
  cropAspect: ImageToolsCropAspect;
  cropOffsetX: number;
  cropOffsetY: number;
  cropRect: ImageToolsNormalizedRect | null;
  customCropRatio: number | null;
  rotation: ImageToolsRotation;
  flipX: boolean;
  flipY: boolean;
};

export type ImageToolsProcessResult = {
  blob: Blob;
  width: number;
  height: number;
  bytes: number;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
  processingMode: "worker" | "main-thread";
};

type ImageToolsWorkerTarget = {
  Worker?: typeof Worker;
  OffscreenCanvas?: typeof OffscreenCanvas;
  createImageBitmap?: typeof createImageBitmap;
};

type ImageToolsProcessOptions = {
  signal?: AbortSignal;
  workerTimeoutMs?: number;
  forceMainThread?: boolean;
  expectedSourcePixels?: number;
};

const MIN_QUALITY = 60;
const MAX_QUALITY = 100;
const MIN_CROP_SIZE_PX = 24;
const IMAGE_TOOLS_WORKER_TIMEOUT_MS = 30_000;

const OUTPUT_FORMATS = new Set<ImageToolsOutputFormat>([
  "auto",
  "jpeg",
  "png",
  "webp",
]);
const CROP_ASPECTS = new Set<ImageToolsCropAspect>([
  "none",
  "custom",
  "1:1",
  "4:5",
  "3:4",
  "2:3",
  "16:9",
  "9:16",
]);
const CROP_ASPECT_RATIOS: Record<
  Exclude<ImageToolsCropAspect, "none" | "custom">,
  number
> = {
  "1:1": 1,
  "4:5": 4 / 5,
  "3:4": 3 / 4,
  "2:3": 2 / 3,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
};
const OUTPUT_MIME_TYPES: Record<
  Exclude<ImageToolsOutputFormat, "auto">,
  string
> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const AUTO_OUTPUT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const IMAGE_TOOLS_DEFAULTS: ImageToolsSettings = {
  maxSide: 2048,
  outputFormat: "auto",
  quality: 90,
  cropAspect: "none",
  cropOffsetX: 0,
  cropOffsetY: 0,
  cropRect: null,
  customCropRatio: null,
  rotation: 0,
  flipX: false,
  flipY: false,
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function readFiniteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readOptionalFiniteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeMaxSide(value: unknown): ImageToolsMaxSide {
  if (value === "original") {
    return "original";
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    return IMAGE_TOOLS_DEFAULTS.maxSide;
  }

  return Math.round(
    clamp(value, IMAGE_TOOLS_MIN_CUSTOM_MAX_SIDE, IMAGE_TOOLS_MAX_OUTPUT_SIDE),
  );
}

function normalizeOutputFormat(value: unknown): ImageToolsOutputFormat {
  return typeof value === "string" &&
    OUTPUT_FORMATS.has(value as ImageToolsOutputFormat)
    ? (value as ImageToolsOutputFormat)
    : IMAGE_TOOLS_DEFAULTS.outputFormat;
}

function normalizeCropAspect(value: unknown): ImageToolsCropAspect {
  return typeof value === "string" &&
    CROP_ASPECTS.has(value as ImageToolsCropAspect)
    ? (value as ImageToolsCropAspect)
    : IMAGE_TOOLS_DEFAULTS.cropAspect;
}

function normalizeCustomCropRatio(value: unknown) {
  const ratio = readOptionalFiniteNumber(value);
  return ratio && ratio > 0 ? ratio : null;
}

function normalizeImageToolsCropRect(
  value: unknown,
): ImageToolsNormalizedRect | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  const x = readOptionalFiniteNumber(record.x);
  const y = readOptionalFiniteNumber(record.y);
  const width = readOptionalFiniteNumber(record.width);
  const height = readOptionalFiniteNumber(record.height);

  if (x === null || y === null || width === null || height === null) {
    return null;
  }

  const clampedX = clamp(x, 0, 1);
  const clampedY = clamp(y, 0, 1);
  const clampedWidth = clamp(width, 0, 1 - clampedX);
  const clampedHeight = clamp(height, 0, 1 - clampedY);

  if (clampedWidth <= 0 || clampedHeight <= 0) {
    return null;
  }

  return {
    x: clampedX,
    y: clampedY,
    width: clampedWidth,
    height: clampedHeight,
  };
}

function getImageToolsAspectRatioValue({
  aspect,
  customCropRatio,
}: {
  aspect: ImageToolsCropAspect;
  customCropRatio?: number | null;
}) {
  if (aspect === "none") {
    return null;
  }

  if (aspect === "custom") {
    return customCropRatio && customCropRatio > 0 ? customCropRatio : null;
  }

  return CROP_ASPECT_RATIOS[aspect];
}

export function normalizeImageToolsRotation(
  value: unknown,
): ImageToolsRotation {
  const degrees = readFiniteNumber(value, IMAGE_TOOLS_DEFAULTS.rotation);
  const normalized = (((Math.round(degrees / 90) * 90) % 360) + 360) % 360;

  return normalized as ImageToolsRotation;
}

export function normalizeImageToolsSettings(
  data: Record<string, unknown>,
): ImageToolsSettings {
  const cropAspect = normalizeCropAspect(data.cropAspect);
  const customCropRatio = normalizeCustomCropRatio(data.customCropRatio);
  const cropRect = normalizeImageToolsCropRect(data.cropRect);

  if (
    cropAspect === "custom" &&
    customCropRatio === null &&
    cropRect === null
  ) {
    return {
      maxSide: normalizeMaxSide(data.maxSide),
      outputFormat: normalizeOutputFormat(data.outputFormat),
      quality: Math.round(
        clamp(
          readFiniteNumber(data.quality, IMAGE_TOOLS_DEFAULTS.quality),
          MIN_QUALITY,
          MAX_QUALITY,
        ),
      ),
      cropAspect: "none",
      cropOffsetX: clamp(
        readFiniteNumber(data.cropOffsetX, IMAGE_TOOLS_DEFAULTS.cropOffsetX),
        -1,
        1,
      ),
      cropOffsetY: clamp(
        readFiniteNumber(data.cropOffsetY, IMAGE_TOOLS_DEFAULTS.cropOffsetY),
        -1,
        1,
      ),
      cropRect: null,
      customCropRatio: null,
      rotation: normalizeImageToolsRotation(data.rotation),
      flipX: data.flipX === true,
      flipY: data.flipY === true,
    };
  }

  return {
    maxSide: normalizeMaxSide(data.maxSide),
    outputFormat: normalizeOutputFormat(data.outputFormat),
    quality: Math.round(
      clamp(
        readFiniteNumber(data.quality, IMAGE_TOOLS_DEFAULTS.quality),
        MIN_QUALITY,
        MAX_QUALITY,
      ),
    ),
    cropAspect,
    cropOffsetX: clamp(
      readFiniteNumber(data.cropOffsetX, IMAGE_TOOLS_DEFAULTS.cropOffsetX),
      -1,
      1,
    ),
    cropOffsetY: clamp(
      readFiniteNumber(data.cropOffsetY, IMAGE_TOOLS_DEFAULTS.cropOffsetY),
      -1,
      1,
    ),
    cropRect: cropAspect === "none" ? null : cropRect,
    customCropRatio,
    rotation: normalizeImageToolsRotation(data.rotation),
    flipX: data.flipX === true,
    flipY: data.flipY === true,
  };
}

export function calculateImageToolsOutputSize({
  width,
  height,
  maxSide,
}: {
  width: number;
  height: number;
  maxSide: ImageToolsMaxSide;
}) {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));

  if (maxSide === "original") {
    return { width: safeWidth, height: safeHeight };
  }

  const normalizedMaxSide = normalizeMaxSide(maxSide);
  if (normalizedMaxSide === "original") {
    return { width: safeWidth, height: safeHeight };
  }

  const largestSide = Math.max(safeWidth, safeHeight);
  if (largestSide <= normalizedMaxSide) {
    return { width: safeWidth, height: safeHeight };
  }

  const scale = normalizedMaxSide / largestSide;

  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

function formatMegapixels(pixels: number) {
  return `${Math.round(pixels / 1_000_000)} MP`;
}

function formatEstimatedMemory(bytes: number) {
  const mib = bytes / (1024 * 1024);
  return `${Math.max(1, Math.round(mib))} MB`;
}

export function buildImageToolsProcessingLimitHint({
  sourceWidth,
  sourceHeight,
  outputWidth,
  outputHeight,
}: {
  sourceWidth: number | null | undefined;
  sourceHeight: number | null | undefined;
  outputWidth: number | null | undefined;
  outputHeight: number | null | undefined;
}) {
  if (!sourceWidth || !sourceHeight || sourceWidth <= 0 || sourceHeight <= 0) {
    return null;
  }

  const safeSourceWidth = Math.max(1, Math.round(sourceWidth));
  const safeSourceHeight = Math.max(1, Math.round(sourceHeight));
  const safeOutputWidth = Math.max(1, Math.round(outputWidth ?? sourceWidth));
  const safeOutputHeight = Math.max(
    1,
    Math.round(outputHeight ?? sourceHeight),
  );
  const sourcePixels = safeSourceWidth * safeSourceHeight;
  const outputPixels = safeOutputWidth * safeOutputHeight;
  const peakBytesEstimate = Math.ceil((sourcePixels + outputPixels) * 4 * 1.35);

  return {
    sourcePixels,
    outputPixels,
    maxDecodedPixels: IMAGE_TOOLS_MAX_DECODED_PIXELS,
    maxOutputSide: IMAGE_TOOLS_MAX_OUTPUT_SIDE,
    peakBytesEstimate,
    summary:
      `Source ${formatMegapixels(sourcePixels)} / ${formatMegapixels(IMAGE_TOOLS_MAX_DECODED_PIXELS)} max` +
      ` · Output ${safeOutputWidth}x${safeOutputHeight}` +
      ` · Peak ~${formatEstimatedMemory(peakBytesEstimate)}`,
  };
}

export function calculateImageToolsCropRect({
  width,
  height,
  aspect,
  offsetX,
  offsetY,
}: {
  width: number;
  height: number;
  aspect: ImageToolsCropAspect;
  offsetX: number;
  offsetY: number;
}) {
  const sourceWidth = Math.max(1, Math.round(width));
  const sourceHeight = Math.max(1, Math.round(height));

  if (aspect === "none") {
    return {
      x: 0,
      y: 0,
      width: sourceWidth,
      height: sourceHeight,
    };
  }

  const ratio = aspect === "custom" ? null : CROP_ASPECT_RATIOS[aspect];
  if (!ratio) {
    return {
      x: 0,
      y: 0,
      width: sourceWidth,
      height: sourceHeight,
    };
  }

  const sourceRatio = sourceWidth / sourceHeight;
  const cropWidth =
    sourceRatio > ratio ? Math.round(sourceHeight * ratio) : sourceWidth;
  const cropHeight =
    sourceRatio > ratio ? sourceHeight : Math.round(sourceWidth / ratio);
  const availableX = Math.max(0, sourceWidth - cropWidth);
  const availableY = Math.max(0, sourceHeight - cropHeight);
  const x = Math.round(
    clamp(
      availableX / 2 + (availableX / 2) * clamp(offsetX, -1, 1),
      0,
      availableX,
    ),
  );
  const y = Math.round(
    clamp(
      availableY / 2 + (availableY / 2) * clamp(offsetY, -1, 1),
      0,
      availableY,
    ),
  );

  return {
    x,
    y,
    width: Math.min(cropWidth, sourceWidth - x),
    height: Math.min(cropHeight, sourceHeight - y),
  };
}

export function createCenteredImageToolsCropRect({
  imageWidth,
  imageHeight,
  aspect,
  customCropRatio,
}: {
  imageWidth: number;
  imageHeight: number;
  aspect: ImageToolsCropAspect;
  customCropRatio?: number | null;
}): ImageToolsNormalizedRect {
  const safeWidth = Math.max(1, Math.round(imageWidth));
  const safeHeight = Math.max(1, Math.round(imageHeight));
  const ratio = getImageToolsAspectRatioValue({
    aspect,
    customCropRatio,
  });

  if (!ratio) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const sourceRatio = safeWidth / safeHeight;
  const cropWidthPx = sourceRatio > ratio ? safeHeight * ratio : safeWidth;
  const cropHeightPx = sourceRatio > ratio ? safeHeight : safeWidth / ratio;
  const xPx = (safeWidth - cropWidthPx) / 2;
  const yPx = (safeHeight - cropHeightPx) / 2;

  return {
    x: xPx / safeWidth,
    y: yPx / safeHeight,
    width: cropWidthPx / safeWidth,
    height: cropHeightPx / safeHeight,
  };
}

function denormalizeImageToolsCropRect({
  rect,
  imageWidth,
  imageHeight,
}: {
  rect: ImageToolsNormalizedRect;
  imageWidth: number;
  imageHeight: number;
}) {
  const safeWidth = Math.max(1, Math.round(imageWidth));
  const safeHeight = Math.max(1, Math.round(imageHeight));
  const x = Math.round(rect.x * safeWidth);
  const y = Math.round(rect.y * safeHeight);
  const width = Math.max(1, Math.round(rect.width * safeWidth));
  const height = Math.max(1, Math.round(rect.height * safeHeight));

  return {
    x: clamp(x, 0, safeWidth - 1),
    y: clamp(y, 0, safeHeight - 1),
    width: clamp(width, 1, safeWidth - clamp(x, 0, safeWidth - 1)),
    height: clamp(height, 1, safeHeight - clamp(y, 0, safeHeight - 1)),
  };
}

function normalizeImageToolsCropRectFromPixels({
  x,
  y,
  width,
  height,
  imageWidth,
  imageHeight,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  imageWidth: number;
  imageHeight: number;
}): ImageToolsNormalizedRect {
  const safeWidth = Math.max(1, Math.round(imageWidth));
  const safeHeight = Math.max(1, Math.round(imageHeight));

  return {
    x: clamp(x / safeWidth, 0, 1),
    y: clamp(y / safeHeight, 0, 1),
    width: clamp(width / safeWidth, 0, 1),
    height: clamp(height / safeHeight, 0, 1),
  };
}

export function resolveImageToolsCropRect({
  imageWidth,
  imageHeight,
  settings,
}: {
  imageWidth: number;
  imageHeight: number;
  settings: ImageToolsSettings;
}) {
  if (settings.cropAspect === "none") {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  if (settings.cropRect) {
    return settings.cropRect;
  }

  if (settings.cropAspect === "custom" && settings.customCropRatio) {
    return createCenteredImageToolsCropRect({
      imageWidth,
      imageHeight,
      aspect: "custom",
      customCropRatio: settings.customCropRatio,
    });
  }

  if (settings.cropOffsetX !== 0 || settings.cropOffsetY !== 0) {
    const legacyCrop = calculateImageToolsCropRect({
      width: imageWidth,
      height: imageHeight,
      aspect: settings.cropAspect,
      offsetX: settings.cropOffsetX,
      offsetY: settings.cropOffsetY,
    });

    return normalizeImageToolsCropRectFromPixels({
      ...legacyCrop,
      imageWidth,
      imageHeight,
    });
  }

  return createCenteredImageToolsCropRect({
    imageWidth,
    imageHeight,
    aspect: settings.cropAspect,
  });
}

export function moveImageToolsCropRect({
  rect,
  deltaX,
  deltaY,
}: {
  rect: ImageToolsNormalizedRect;
  deltaX: number;
  deltaY: number;
}) {
  return {
    x: clamp(rect.x + deltaX, 0, 1 - rect.width),
    y: clamp(rect.y + deltaY, 0, 1 - rect.height),
    width: rect.width,
    height: rect.height,
  };
}

function getImageToolsCornerResizeRect({
  rect,
  handle,
  imageWidth,
  imageHeight,
  pointerX,
  pointerY,
  pointerOffsetX = 0,
  pointerOffsetY = 0,
}: {
  rect: ImageToolsNormalizedRect;
  handle: Extract<
    ImageToolsCropHandle,
    "top-left" | "top-right" | "bottom-right" | "bottom-left"
  >;
  imageWidth: number;
  imageHeight: number;
  pointerX: number;
  pointerY: number;
  pointerOffsetX?: number;
  pointerOffsetY?: number;
}) {
  const pixelRect = denormalizeImageToolsCropRect({
    rect,
    imageWidth,
    imageHeight,
  });
  const left = pixelRect.x;
  const top = pixelRect.y;
  const right = left + pixelRect.width;
  const bottom = top + pixelRect.height;
  const adjustedPointerX = pointerX - pointerOffsetX;
  const adjustedPointerY = pointerY - pointerOffsetY;
  const nextLeft =
    handle === "top-left" || handle === "bottom-left"
      ? clamp(adjustedPointerX, 0, right - MIN_CROP_SIZE_PX)
      : left;
  const nextRight =
    handle === "top-right" || handle === "bottom-right"
      ? clamp(adjustedPointerX, left + MIN_CROP_SIZE_PX, imageWidth)
      : right;
  const nextTop =
    handle === "top-left" || handle === "top-right"
      ? clamp(adjustedPointerY, 0, bottom - MIN_CROP_SIZE_PX)
      : top;
  const nextBottom =
    handle === "bottom-left" || handle === "bottom-right"
      ? clamp(adjustedPointerY, top + MIN_CROP_SIZE_PX, imageHeight)
      : bottom;

  return normalizeImageToolsCropRectFromPixels({
    x: nextLeft,
    y: nextTop,
    width: nextRight - nextLeft,
    height: nextBottom - nextTop,
    imageWidth,
    imageHeight,
  });
}

function getImageToolsEdgeResizeRect({
  rect,
  handle,
  imageWidth,
  imageHeight,
  pointerX,
  pointerY,
  pointerOffsetX = 0,
  pointerOffsetY = 0,
}: {
  rect: ImageToolsNormalizedRect;
  handle: Extract<
    ImageToolsCropHandle,
    "top-center" | "right-center" | "bottom-center" | "left-center"
  >;
  imageWidth: number;
  imageHeight: number;
  pointerX: number;
  pointerY: number;
  pointerOffsetX?: number;
  pointerOffsetY?: number;
}) {
  const pixelRect = denormalizeImageToolsCropRect({
    rect,
    imageWidth,
    imageHeight,
  });
  const left = pixelRect.x;
  const top = pixelRect.y;
  const right = left + pixelRect.width;
  const bottom = top + pixelRect.height;
  const adjustedPointerX = pointerX - pointerOffsetX;
  const adjustedPointerY = pointerY - pointerOffsetY;

  if (handle === "top-center" || handle === "bottom-center") {
    const nextTop =
      handle === "top-center"
        ? clamp(adjustedPointerY, 0, bottom - MIN_CROP_SIZE_PX)
        : top;
    const nextBottom =
      handle === "bottom-center"
        ? clamp(adjustedPointerY, top + MIN_CROP_SIZE_PX, imageHeight)
        : bottom;

    return normalizeImageToolsCropRectFromPixels({
      x: left,
      y: nextTop,
      width: pixelRect.width,
      height: nextBottom - nextTop,
      imageWidth,
      imageHeight,
    });
  }

  const nextLeft =
    handle === "left-center"
      ? clamp(adjustedPointerX, 0, right - MIN_CROP_SIZE_PX)
      : left;
  const nextRight =
    handle === "right-center"
      ? clamp(adjustedPointerX, left + MIN_CROP_SIZE_PX, imageWidth)
      : right;

  return normalizeImageToolsCropRectFromPixels({
    x: nextLeft,
    y: top,
    width: nextRight - nextLeft,
    height: pixelRect.height,
    imageWidth,
    imageHeight,
  });
}

export function resizeImageToolsCropRect({
  rect,
  handle,
  imageWidth,
  imageHeight,
  pointerX,
  pointerY,
  pointerOffsetX = 0,
  pointerOffsetY = 0,
}: {
  rect: ImageToolsNormalizedRect;
  handle: ImageToolsCropHandle;
  imageWidth: number;
  imageHeight: number;
  pointerX: number;
  pointerY: number;
  pointerOffsetX?: number;
  pointerOffsetY?: number;
}) {
  if (
    handle === "top-left" ||
    handle === "top-right" ||
    handle === "bottom-right" ||
    handle === "bottom-left"
  ) {
    return getImageToolsCornerResizeRect({
      rect,
      handle,
      imageWidth,
      imageHeight,
      pointerX,
      pointerY,
      pointerOffsetX,
      pointerOffsetY,
    });
  }

  return getImageToolsEdgeResizeRect({
    rect,
    handle,
    imageWidth,
    imageHeight,
    pointerX,
    pointerY,
    pointerOffsetX,
    pointerOffsetY,
  });
}

export function calculateImageToolsCropRectRatio({
  rect,
  imageWidth,
  imageHeight,
}: {
  rect: ImageToolsNormalizedRect;
  imageWidth: number;
  imageHeight: number;
}) {
  const pixelWidth = Math.max(1, rect.width * Math.max(1, imageWidth));
  const pixelHeight = Math.max(1, rect.height * Math.max(1, imageHeight));

  return pixelWidth / pixelHeight;
}

export function buildImageToolsCropRectPatch({
  rect,
  customCropRatio,
}: {
  rect: ImageToolsNormalizedRect;
  customCropRatio?: number | null;
}) {
  return {
    cropAspect: "custom" as const,
    cropRect: rect,
    customCropRatio: customCropRatio ?? null,
    cropOffsetX: 0,
    cropOffsetY: 0,
    isOutputStale: true,
    errorMessage: null,
  };
}

export function buildImageToolsResetCropPatch() {
  return {
    cropAspect: "none" as const,
    cropRect: null,
    customCropRatio: null,
    cropOffsetX: 0,
    cropOffsetY: 0,
    isOutputStale: true,
    errorMessage: null,
  };
}

export function resolveImageToolsOutputMimeType({
  format,
  sourceMimeType,
}: {
  format: ImageToolsOutputFormat;
  sourceMimeType: string | null | undefined;
}) {
  if (format !== "auto") {
    return OUTPUT_MIME_TYPES[format];
  }

  const normalizedSourceMimeType = sourceMimeType
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();
  return normalizedSourceMimeType &&
    AUTO_OUTPUT_MIME_TYPES.has(normalizedSourceMimeType)
    ? normalizedSourceMimeType
    : "image/png";
}

export function buildImageToolsLocalImagePatch({
  dataUrl,
  mimeType,
  bytes,
}: {
  dataUrl: string;
  mimeType: string | null | undefined;
  bytes: number | null | undefined;
}) {
  return {
    localImage: dataUrl,
    localImageMimeType: mimeType ?? null,
    localImageBytes: bytes ?? null,
    image: null,
    preview: null,
    imageSrc: null,
    outputWidth: null,
    outputHeight: null,
    outputBytes: null,
    errorMessage: null,
    isOutputStale: true,
  };
}

export function buildImageToolsOutputPatch({
  imageUrl,
  imageAsset,
  isFrozen,
  originalWidth,
  originalHeight,
  outputWidth,
  outputHeight,
  outputBytes,
  outputMimeType,
  isPendingPersistentImageSrc,
}: {
  imageUrl: string;
  imageAsset?: CanvasImageAssetRef | null;
  isFrozen: boolean;
  originalWidth: number | null | undefined;
  originalHeight: number | null | undefined;
  outputWidth: number | null | undefined;
  outputHeight: number | null | undefined;
  outputBytes: number | null | undefined;
  outputMimeType: string | null | undefined;
  isPendingPersistentImageSrc: boolean;
}) {
  const pendingPersistentImageSrc = isPendingPersistentImageSrc ? true : null;

  return {
    image: imageUrl,
    preview: imageUrl,
    imageSrc: imageUrl,
    imageAsset: imageAsset ?? null,
    originalWidth: originalWidth ?? null,
    originalHeight: originalHeight ?? null,
    outputWidth: outputWidth ?? null,
    outputHeight: outputHeight ?? null,
    outputBytes: outputBytes ?? null,
    outputMimeType: outputMimeType ?? null,
    errorMessage: null,
    isOutputStale: false,
    isPendingPersistentImageSrc: pendingPersistentImageSrc,
    ...(isFrozen
      ? {
          frozenOutput: imageUrl,
          frozenOutputKind: "image" as const,
          frozenOutputAsset: imageAsset ?? null,
        }
      : {}),
  };
}

export function buildImageToolsResetPatch() {
  return {
    ...IMAGE_TOOLS_DEFAULTS,
    isOutputStale: true,
    errorMessage: null,
  };
}

function createImageToolsAbortError() {
  return new DOMException("Image Tools processing was aborted.", "AbortError");
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function isImageToolsWorkerTimeoutError(error: unknown) {
  return (
    error instanceof Error &&
    error.message === "Image Tools worker processing timed out."
  );
}

function throwIfImageToolsAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw createImageToolsAbortError();
  }
}

function loadImageElement(source: string, signal?: AbortSignal) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createImageToolsAbortError());
      return;
    }

    const image = new Image();
    let settled = false;
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };
    const settle = (callback: () => void) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      callback();
    };
    const onAbort = () => {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
      settle(() => reject(createImageToolsAbortError()));
    };

    image.decoding = "async";
    image.onload = () => settle(() => resolve(image));
    image.onerror = () =>
      settle(() => reject(new Error("This image could not be loaded.")));
    image.crossOrigin = "anonymous";
    signal?.addEventListener("abort", onAbort, { once: true });
    image.src = source;
  });
}

function assertBrowserCanvasAvailable() {
  if (typeof document === "undefined") {
    throw new Error("Image Tools can only process images in the browser.");
  }
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function get2dContext(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Failed to export the processed image.");
  }
  return context;
}

export function exportCanvasToBlob({
  canvas,
  mimeType,
  quality,
}: {
  canvas: HTMLCanvasElement;
  mimeType: string;
  quality: number;
}) {
  return new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob !== "function") {
      reject(new Error("Failed to export the processed image."));
      return;
    }

    try {
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size <= 0) {
            reject(new Error("Failed to export the processed image."));
            return;
          }

          resolve(blob);
        },
        mimeType,
        quality,
      );
    } catch {
      reject(new Error("Failed to export the processed image."));
    }
  });
}

function getImageToolsWorkerTarget(): ImageToolsWorkerTarget | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window;
}

export function canProcessImageToolsInWorker(
  target: ImageToolsWorkerTarget | null = getImageToolsWorkerTarget(),
) {
  if (!target?.Worker || !target.OffscreenCanvas || !target.createImageBitmap) {
    return false;
  }

  try {
    const canvas = new target.OffscreenCanvas(1, 1);
    return (
      typeof canvas.getContext === "function" &&
      !!canvas.getContext("2d") &&
      typeof canvas.convertToBlob === "function"
    );
  } catch {
    return false;
  }
}

function createImageToolsWorker() {
  return new Worker(new URL("./image-tools.worker.ts", import.meta.url), {
    name: "ooxoo-image-tools-worker",
  });
}

function processImageToolsSourceInWorker({
  source,
  sourceMimeType,
  settings,
  signal,
  workerTimeoutMs,
}: {
  source: string;
  sourceMimeType?: string | null;
  settings: ImageToolsSettings;
} & ImageToolsProcessOptions): Promise<
  ImageToolsProcessResult & {
    timings?: {
      totalMs: number;
      decodeMs: number;
      drawMs: number;
      encodeMs: number;
    };
  }
> {
  const target = getImageToolsWorkerTarget();
  if (!canProcessImageToolsInWorker(target)) {
    return Promise.reject(
      new Error("Image Tools worker processing is unavailable."),
    );
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createImageToolsAbortError());
      return;
    }

    const worker = createImageToolsWorker();
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
      worker.terminate();
    };
    const settle = (callback: () => void) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      callback();
    };
    const onAbort = () => {
      settle(() => reject(createImageToolsAbortError()));
    };

    timeout = setTimeout(() => {
      settle(() =>
        reject(new Error("Image Tools worker processing timed out.")),
      );
    }, workerTimeoutMs ?? IMAGE_TOOLS_WORKER_TIMEOUT_MS);
    signal?.addEventListener("abort", onAbort, { once: true });

    worker.onmessage = (event: MessageEvent) => {
      const payload = event.data as
        | {
            ok: true;
            result: ImageToolsProcessResult & {
              timings?: {
                totalMs: number;
                decodeMs: number;
                drawMs: number;
                encodeMs: number;
              };
            };
          }
        | { ok: false; errorMessage?: string };

      if (payload.ok) {
        settle(() => resolve(payload.result));
        return;
      }

      settle(() =>
        reject(
          new Error(
            payload.errorMessage ?? "Image Tools worker processing failed.",
          ),
        ),
      );
    };
    worker.onerror = () => {
      settle(() => reject(new Error("Image Tools worker processing failed.")));
    };
    worker.postMessage({
      source,
      sourceMimeType: sourceMimeType ?? null,
      settings,
    });
  });
}

async function processImageToolsSourceOnMainThread({
  source,
  sourceMimeType,
  settings,
  signal,
}: {
  source: string;
  sourceMimeType?: string | null;
  settings: ImageToolsSettings;
} & ImageToolsProcessOptions): Promise<ImageToolsProcessResult> {
  assertBrowserCanvasAvailable();
  throwIfImageToolsAborted(signal);

  const imageToolsStartedAt = getCanvasPerformanceNow();
  const image = await loadImageElement(source, signal);
  throwIfImageToolsAborted(signal);
  const decodeCompletedAt = getCanvasPerformanceNow();
  const originalWidth = image.naturalWidth || image.width;
  const originalHeight = image.naturalHeight || image.height;

  if (!originalWidth || !originalHeight) {
    throw new Error("This image could not be loaded.");
  }

  if (originalWidth * originalHeight > IMAGE_TOOLS_MAX_DECODED_PIXELS) {
    throw new Error("This image is too large to process in the browser.");
  }

  const rotated =
    settings.rotation === 90 || settings.rotation === 270
      ? { width: originalHeight, height: originalWidth }
      : { width: originalWidth, height: originalHeight };

  const transformedCanvas = createCanvas(rotated.width, rotated.height);
  const transformedContext = get2dContext(transformedCanvas);
  transformedContext.save();
  transformedContext.translate(
    transformedCanvas.width / 2,
    transformedCanvas.height / 2,
  );
  transformedContext.rotate((settings.rotation * Math.PI) / 180);
  transformedContext.scale(settings.flipX ? -1 : 1, settings.flipY ? -1 : 1);
  transformedContext.drawImage(image, -originalWidth / 2, -originalHeight / 2);
  transformedContext.restore();
  throwIfImageToolsAborted(signal);

  const resolvedRect = resolveImageToolsCropRect({
    imageWidth: transformedCanvas.width,
    imageHeight: transformedCanvas.height,
    settings,
  });
  const crop = denormalizeImageToolsCropRect({
    rect: resolvedRect,
    imageWidth: transformedCanvas.width,
    imageHeight: transformedCanvas.height,
  });
  const outputSize = calculateImageToolsOutputSize({
    width: crop.width,
    height: crop.height,
    maxSide: settings.maxSide,
  });
  const outputCanvas = createCanvas(outputSize.width, outputSize.height);
  const outputContext = get2dContext(outputCanvas);
  outputContext.drawImage(
    transformedCanvas,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    outputCanvas.width,
    outputCanvas.height,
  );
  const drawCompletedAt = getCanvasPerformanceNow();
  throwIfImageToolsAborted(signal);

  const mimeType = resolveImageToolsOutputMimeType({
    format: settings.outputFormat,
    sourceMimeType,
  });
  const encodeStartedAt = getCanvasPerformanceNow();
  const outputBlob = await exportCanvasToBlob({
    canvas: outputCanvas,
    mimeType,
    quality: settings.quality / 100,
  });
  throwIfImageToolsAborted(signal);
  const encodeCompletedAt = getCanvasPerformanceNow();

  recordCanvasPerformanceMeasure({
    name: "image-tools-process",
    durationMs: encodeCompletedAt - imageToolsStartedAt,
    details: {
      decodeMs: decodeCompletedAt - imageToolsStartedAt,
      drawMs: drawCompletedAt - decodeCompletedAt,
      encodeMs: encodeCompletedAt - encodeStartedAt,
      sourcePixels: originalWidth * originalHeight,
      outputPixels: outputCanvas.width * outputCanvas.height,
      outputBytes: outputBlob.size,
      mimeType,
      processingMode: "main-thread",
    },
  });

  return {
    blob: outputBlob,
    width: outputCanvas.width,
    height: outputCanvas.height,
    bytes: outputBlob.size,
    mimeType,
    originalWidth,
    originalHeight,
    processingMode: "main-thread",
  };
}

export async function processImageToolsSource({
  source,
  sourceMimeType,
  settings: rawSettings,
  signal,
  workerTimeoutMs,
  forceMainThread,
  expectedSourcePixels,
}: {
  source: string;
  sourceMimeType?: string | null;
  settings?: Record<string, unknown>;
} & ImageToolsProcessOptions): Promise<ImageToolsProcessResult> {
  assertBrowserCanvasAvailable();
  throwIfImageToolsAborted(signal);

  const settings = normalizeImageToolsSettings(rawSettings ?? {});

  if (
    typeof expectedSourcePixels === "number" &&
    Number.isFinite(expectedSourcePixels) &&
    expectedSourcePixels > IMAGE_TOOLS_MAX_DECODED_PIXELS
  ) {
    throw new Error("This image is too large to process in the browser.");
  }

  if (!forceMainThread && canProcessImageToolsInWorker()) {
    try {
      const imageToolsStartedAt = getCanvasPerformanceNow();
      const result = await processImageToolsSourceInWorker({
        source,
        sourceMimeType,
        settings,
        signal,
        workerTimeoutMs,
      });
      const imageToolsCompletedAt = getCanvasPerformanceNow();

      recordCanvasPerformanceMeasure({
        name: "image-tools-process",
        durationMs:
          result.timings?.totalMs ??
          imageToolsCompletedAt - imageToolsStartedAt,
        details: {
          decodeMs: result.timings?.decodeMs ?? null,
          drawMs: result.timings?.drawMs ?? null,
          encodeMs: result.timings?.encodeMs ?? null,
          sourcePixels: result.originalWidth * result.originalHeight,
          outputPixels: result.width * result.height,
          outputBytes: result.blob.size,
          mimeType: result.mimeType,
          processingMode: "worker",
        },
      });

      return {
        blob: result.blob,
        width: result.width,
        height: result.height,
        bytes: result.blob.size,
        mimeType: result.mimeType,
        originalWidth: result.originalWidth,
        originalHeight: result.originalHeight,
        processingMode: "worker",
      };
    } catch (error) {
      if (isAbortError(error) || isImageToolsWorkerTimeoutError(error)) {
        throw error;
      }

      // Worker support and CORS behavior vary by browser; keep the existing
      // main-thread path as the compatibility fallback.
    }
  }

  return processImageToolsSourceOnMainThread({
    source,
    sourceMimeType,
    settings,
    signal,
  });
}
