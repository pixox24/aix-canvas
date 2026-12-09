import type { CSSProperties } from "react";

export type CanvasResizeCornerVariant = "group" | "node";

export type CanvasResizeCornerScreenMetrics = {
  hitSize: number;
  arcSize: number;
  arcStroke: number;
  gap: number;
};

export type CanvasResizeCornerStyle = CSSProperties & {
  [key: `--${string}`]: string;
};

export const CANVAS_RESIZE_CORNER_ARC_PATH =
  "M3 26 C15.7 26 26 15.7 26 3";
const CANVAS_RESIZE_CORNER_ARC_INSET_RATIO = 1 / 3;

const GROUP_METRICS = {
  low: { hitSize: 72, arcSize: 24, arcStroke: 3, gap: 2 },
  normal: { hitSize: 78, arcSize: 28, arcStroke: 4, gap: 2 },
  high: { hitSize: 84, arcSize: 30, arcStroke: 5, gap: 2 },
} satisfies Record<string, CanvasResizeCornerScreenMetrics>;

const NODE_METRICS = {
  low: { hitSize: 52, arcSize: 18, arcStroke: 2.5, gap: 2 },
  normal: { hitSize: 58, arcSize: 22, arcStroke: 3, gap: 2 },
  high: { hitSize: 64, arcSize: 24, arcStroke: 3.5, gap: 2 },
} satisfies Record<string, CanvasResizeCornerScreenMetrics>;

function readZoomBand(zoom: number) {
  if (zoom < 0.5) return "low";
  if (zoom > 1.5) return "high";
  return "normal";
}

export function getCanvasResizeCornerScreenMetrics(
  variant: CanvasResizeCornerVariant,
  zoom: number
): CanvasResizeCornerScreenMetrics {
  const band = readZoomBand(zoom);
  return variant === "group" ? GROUP_METRICS[band] : NODE_METRICS[band];
}

export function getCanvasResizeCornerStyle(
  variant: CanvasResizeCornerVariant,
  zoom: number
): CanvasResizeCornerStyle {
  const safeZoom = Math.max(zoom, 0.01);
  const metrics = getCanvasResizeCornerScreenMetrics(variant, safeZoom);
  const toFlowPx = (value: number) => `${value / safeZoom}px`;
  const offsetBase =
    metrics.gap +
    metrics.hitSize / 2 +
    metrics.arcSize / 2 -
    metrics.arcSize * CANVAS_RESIZE_CORNER_ARC_INSET_RATIO;

  return {
    "--canvas-resize-corner-hit-size": toFlowPx(metrics.hitSize),
    "--canvas-resize-corner-arc-size": toFlowPx(metrics.arcSize),
    "--canvas-resize-corner-arc-stroke": toFlowPx(metrics.arcStroke),
    "--canvas-resize-corner-offset": `calc(${toFlowPx(offsetBase)} + var(--canvas-resize-anchor-border-width))`,
  };
}
