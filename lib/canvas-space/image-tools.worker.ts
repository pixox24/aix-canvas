import {
  IMAGE_TOOLS_MAX_DECODED_PIXELS,
  IMAGE_TOOLS_MAX_OUTPUT_SIDE,
  IMAGE_TOOLS_MIN_CUSTOM_MAX_SIDE,
} from "@/lib/canvas-space/image-tools-limits";

type ImageToolsOutputFormat = "auto" | "jpeg" | "png" | "webp";
type ImageToolsCropAspect =
  | "none"
  | "custom"
  | "1:1"
  | "4:5"
  | "3:4"
  | "2:3"
  | "16:9"
  | "9:16";
type ImageToolsRotation = 0 | 90 | 180 | 270;
type ImageToolsMaxSide = number | "original";

type ImageToolsNormalizedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ImageToolsSettings = {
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

type ImageToolsWorkerRequest = {
  source: string;
  sourceMimeType?: string | null;
  settings?: Record<string, unknown> | null;
};

type ImageToolsWorkerGlobalScope = {
  onmessage:
    | ((event: MessageEvent<ImageToolsWorkerRequest>) => void | Promise<void>)
    | null;
  postMessage(message: unknown): void;
};

const OUTPUT_MIME_TYPES: Record<Exclude<ImageToolsOutputFormat, "auto">, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const AUTO_OUTPUT_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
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

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeMaxSide(value: unknown): ImageToolsMaxSide {
  if (value === "original") {
    return "original";
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 2048;
  }

  return Math.round(
    clamp(value, IMAGE_TOOLS_MIN_CUSTOM_MAX_SIDE, IMAGE_TOOLS_MAX_OUTPUT_SIDE)
  );
}

function normalizeRotation(value: unknown): ImageToolsRotation {
  const degrees = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return (((Math.round(degrees / 90) * 90) % 360) + 360) % 360 as ImageToolsRotation;
}

function readNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeRect(value: unknown): ImageToolsNormalizedRect | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  const x = typeof record.x === "number" && Number.isFinite(record.x) ? record.x : null;
  const y = typeof record.y === "number" && Number.isFinite(record.y) ? record.y : null;
  const width =
    typeof record.width === "number" && Number.isFinite(record.width)
      ? record.width
      : null;
  const height =
    typeof record.height === "number" && Number.isFinite(record.height)
      ? record.height
      : null;

  if (x === null || y === null || width === null || height === null) {
    return null;
  }

  const clampedX = clamp(x, 0, 1);
  const clampedY = clamp(y, 0, 1);
  const clampedWidth = clamp(width, 0, 1 - clampedX);
  const clampedHeight = clamp(height, 0, 1 - clampedY);

  return clampedWidth > 0 && clampedHeight > 0
    ? { x: clampedX, y: clampedY, width: clampedWidth, height: clampedHeight }
    : null;
}

function normalizeSettings(raw: unknown): ImageToolsSettings {
  const data = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const outputFormat =
    typeof data.outputFormat === "string" &&
    ["auto", "jpeg", "png", "webp"].includes(data.outputFormat)
      ? (data.outputFormat as ImageToolsOutputFormat)
      : "auto";
  const cropAspect =
    typeof data.cropAspect === "string" &&
    ["none", "custom", "1:1", "4:5", "3:4", "2:3", "16:9", "9:16"].includes(
      data.cropAspect
    )
      ? (data.cropAspect as ImageToolsCropAspect)
      : "none";
  const cropRect = normalizeRect(data.cropRect);
  const customCropRatio =
    typeof data.customCropRatio === "number" &&
    Number.isFinite(data.customCropRatio) &&
    data.customCropRatio > 0
      ? data.customCropRatio
      : null;

  return {
    maxSide: normalizeMaxSide(data.maxSide),
    outputFormat,
    quality: Math.round(clamp(readNumber(data.quality, 90), 60, 100)),
    cropAspect:
      cropAspect === "custom" && customCropRatio === null && cropRect === null
        ? "none"
        : cropAspect,
    cropOffsetX: clamp(readNumber(data.cropOffsetX, 0), -1, 1),
    cropOffsetY: clamp(readNumber(data.cropOffsetY, 0), -1, 1),
    cropRect: cropAspect === "none" ? null : cropRect,
    customCropRatio,
    rotation: normalizeRotation(data.rotation),
    flipX: data.flipX === true,
    flipY: data.flipY === true,
  };
}

function outputSize(width: number, height: number, maxSide: ImageToolsMaxSide) {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));

  if (maxSide === "original") {
    return { width: safeWidth, height: safeHeight };
  }

  const largestSide = Math.max(safeWidth, safeHeight);
  if (largestSide <= maxSide) {
    return { width: safeWidth, height: safeHeight };
  }

  const scale = maxSide / largestSide;
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

function centeredRect(
  imageWidth: number,
  imageHeight: number,
  aspect: ImageToolsCropAspect,
  customCropRatio: number | null
): ImageToolsNormalizedRect {
  const ratio =
    aspect === "custom"
      ? customCropRatio && customCropRatio > 0
        ? customCropRatio
        : null
      : CROP_ASPECT_RATIOS[aspect as Exclude<ImageToolsCropAspect, "none" | "custom">] ??
        null;

  if (!ratio) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const sourceRatio = imageWidth / imageHeight;
  const cropWidthPx = sourceRatio > ratio ? imageHeight * ratio : imageWidth;
  const cropHeightPx = sourceRatio > ratio ? imageHeight : imageWidth / ratio;

  return {
    x: (imageWidth - cropWidthPx) / 2 / imageWidth,
    y: (imageHeight - cropHeightPx) / 2 / imageHeight,
    width: cropWidthPx / imageWidth,
    height: cropHeightPx / imageHeight,
  };
}

function legacyCropRect(
  imageWidth: number,
  imageHeight: number,
  aspect: ImageToolsCropAspect,
  offsetX: number,
  offsetY: number
): ImageToolsNormalizedRect {
  const ratio =
    CROP_ASPECT_RATIOS[aspect as Exclude<ImageToolsCropAspect, "none" | "custom">] ??
    null;

  if (!ratio) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const sourceRatio = imageWidth / imageHeight;
  const cropWidth =
    sourceRatio > ratio ? Math.round(imageHeight * ratio) : imageWidth;
  const cropHeight =
    sourceRatio > ratio ? imageHeight : Math.round(imageWidth / ratio);
  const availableX = Math.max(0, imageWidth - cropWidth);
  const availableY = Math.max(0, imageHeight - cropHeight);
  const x = Math.round(
    clamp(availableX / 2 + (availableX / 2) * clamp(offsetX, -1, 1), 0, availableX)
  );
  const y = Math.round(
    clamp(availableY / 2 + (availableY / 2) * clamp(offsetY, -1, 1), 0, availableY)
  );

  return {
    x: x / imageWidth,
    y: y / imageHeight,
    width: cropWidth / imageWidth,
    height: cropHeight / imageHeight,
  };
}

function resolveCropRect(
  imageWidth: number,
  imageHeight: number,
  settings: ImageToolsSettings
) {
  if (settings.cropAspect === "none") {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  if (settings.cropRect) {
    return settings.cropRect;
  }

  if (settings.cropAspect === "custom" && settings.customCropRatio) {
    return centeredRect(imageWidth, imageHeight, "custom", settings.customCropRatio);
  }

  if (settings.cropOffsetX !== 0 || settings.cropOffsetY !== 0) {
    return legacyCropRect(
      imageWidth,
      imageHeight,
      settings.cropAspect,
      settings.cropOffsetX,
      settings.cropOffsetY
    );
  }

  return centeredRect(imageWidth, imageHeight, settings.cropAspect, null);
}

function denormalize(
  rect: ImageToolsNormalizedRect,
  imageWidth: number,
  imageHeight: number
) {
  const x = Math.round(rect.x * imageWidth);
  const y = Math.round(rect.y * imageHeight);
  const width = Math.max(1, Math.round(rect.width * imageWidth));
  const height = Math.max(1, Math.round(rect.height * imageHeight));
  const safeX = clamp(x, 0, imageWidth - 1);
  const safeY = clamp(y, 0, imageHeight - 1);

  return {
    x: safeX,
    y: safeY,
    width: clamp(width, 1, imageWidth - safeX),
    height: clamp(height, 1, imageHeight - safeY),
  };
}

function mimeType(format: ImageToolsOutputFormat, sourceMimeType?: string | null) {
  if (format !== "auto") {
    return OUTPUT_MIME_TYPES[format];
  }

  const normalized =
    typeof sourceMimeType === "string"
      ? sourceMimeType.split(";")[0].trim().toLowerCase()
      : "";

  return AUTO_OUTPUT_MIME_TYPES.has(normalized) ? normalized : "image/png";
}

const workerSelf = self as unknown as ImageToolsWorkerGlobalScope;

workerSelf.onmessage = async (event: MessageEvent<ImageToolsWorkerRequest>) => {
  const startedAt = performance.now();

  try {
    const { source, sourceMimeType, settings: rawSettings } = event.data;
    const settings = normalizeSettings(rawSettings);
    const response = await fetch(source);

    if (!response.ok) {
      throw new Error("This image could not be loaded.");
    }

    const sourceBlob = await response.blob();
    const bitmap = await createImageBitmap(sourceBlob);
    let decodeCompletedAt = 0;
    let originalWidth = 0;
    let originalHeight = 0;
    let transformedCanvas: OffscreenCanvas;

    try {
      decodeCompletedAt = performance.now();
      originalWidth = bitmap.width;
      originalHeight = bitmap.height;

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
      transformedCanvas = new OffscreenCanvas(rotated.width, rotated.height);
      const transformedContext = transformedCanvas.getContext("2d");

      if (!transformedContext) {
        throw new Error("Failed to export the processed image.");
      }

      transformedContext.save();
      transformedContext.translate(
        transformedCanvas.width / 2,
        transformedCanvas.height / 2
      );
      transformedContext.rotate((settings.rotation * Math.PI) / 180);
      transformedContext.scale(settings.flipX ? -1 : 1, settings.flipY ? -1 : 1);
      transformedContext.drawImage(bitmap, -originalWidth / 2, -originalHeight / 2);
      transformedContext.restore();
    } finally {
      bitmap.close?.();
    }

    const resolvedRect = resolveCropRect(
      transformedCanvas.width,
      transformedCanvas.height,
      settings
    );
    const crop = denormalize(
      resolvedRect,
      transformedCanvas.width,
      transformedCanvas.height
    );
    const size = outputSize(crop.width, crop.height, settings.maxSide);
    const outputCanvas = new OffscreenCanvas(size.width, size.height);
    const outputContext = outputCanvas.getContext("2d");

    if (!outputContext) {
      throw new Error("Failed to export the processed image.");
    }

    outputContext.drawImage(
      transformedCanvas,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      outputCanvas.width,
      outputCanvas.height
    );
    const drawCompletedAt = performance.now();
    const resolvedMimeType = mimeType(settings.outputFormat, sourceMimeType);
    const encodeStartedAt = performance.now();
    const outputBlob = await outputCanvas.convertToBlob({
      type: resolvedMimeType,
      quality: settings.quality / 100,
    });

    if (!outputBlob || outputBlob.size <= 0) {
      throw new Error("Failed to export the processed image.");
    }

    const encodeCompletedAt = performance.now();
    workerSelf.postMessage({
      ok: true,
      result: {
        blob: outputBlob,
        width: outputCanvas.width,
        height: outputCanvas.height,
        bytes: outputBlob.size,
        mimeType: resolvedMimeType,
        originalWidth,
        originalHeight,
        timings: {
          totalMs: encodeCompletedAt - startedAt,
          decodeMs: decodeCompletedAt - startedAt,
          drawMs: drawCompletedAt - decodeCompletedAt,
          encodeMs: encodeCompletedAt - encodeStartedAt,
        },
      },
    });
  } catch (error) {
    workerSelf.postMessage({
      ok: false,
      errorMessage:
        error instanceof Error
          ? error.message
          : "Image Tools worker processing failed.",
    });
  }
};
