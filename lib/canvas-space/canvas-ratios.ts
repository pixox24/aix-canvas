export type CanvasRatioId =
  | "1:1"
  | "16:9"
  | "9:16"
  | "2:3"
  | "3:4"
  | "1:2"
  | "2:1"
  | "4:5"
  | "3:2"
  | "4:3";

export const DEFAULT_CANVAS_RATIO: CanvasRatioId = "1:1";

export const CANVAS_RATIO_DIMENSIONS: Record<
  CanvasRatioId,
  { width: number; height: number }
> = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1344, height: 768 },
  "9:16": { width: 768, height: 1344 },
  "2:3": { width: 832, height: 1216 },
  "3:4": { width: 896, height: 1152 },
  "1:2": { width: 640, height: 1280 },
  "2:1": { width: 1280, height: 640 },
  "4:5": { width: 896, height: 1088 },
  "3:2": { width: 1216, height: 832 },
  "4:3": { width: 1152, height: 896 },
};

export const CANVAS_RATIO_OPTIONS = Object.keys(
  CANVAS_RATIO_DIMENSIONS
) as CanvasRatioId[];

export function isCanvasRatioId(value: unknown): value is CanvasRatioId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(CANVAS_RATIO_DIMENSIONS, value)
  );
}

export function normalizeCanvasRatio(value: unknown): CanvasRatioId {
  return isCanvasRatioId(value) ? value : DEFAULT_CANVAS_RATIO;
}

export function getCanvasRatioDimensions(value: unknown) {
  return CANVAS_RATIO_DIMENSIONS[normalizeCanvasRatio(value)];
}

export function getCanvasRatioAspect(value: unknown) {
  const dimensions = getCanvasRatioDimensions(value);
  return dimensions.width / dimensions.height;
}
