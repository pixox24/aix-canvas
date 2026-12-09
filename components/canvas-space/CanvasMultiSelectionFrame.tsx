"use client";

import type { CSSProperties } from "react";
import { useViewport } from "@xyflow/react";
import type { CanvasGroupBounds } from "@/lib/canvas-space/groups";

type CanvasMultiSelectionFrameProps = {
  bounds: CanvasGroupBounds;
};

const MULTI_SELECTION_FRAME_PADDING = 16;
const MULTI_SELECTION_FRAME_RADIUS = 7;
const MULTI_SELECTION_FRAME_STROKE_INSET = 0.25;

function isFiniteSelectionFrameValue(value: number) {
  return Number.isFinite(value);
}

export default function CanvasMultiSelectionFrame({
  bounds,
}: CanvasMultiSelectionFrameProps) {
  const { x: viewportX, y: viewportY, zoom } = useViewport();
  const x = bounds.x * zoom + viewportX - MULTI_SELECTION_FRAME_PADDING;
  const y = bounds.y * zoom + viewportY - MULTI_SELECTION_FRAME_PADDING;
  const width = bounds.width * zoom + MULTI_SELECTION_FRAME_PADDING * 2;
  const height = bounds.height * zoom + MULTI_SELECTION_FRAME_PADDING * 2;

  if (
    ![
      x,
      y,
      width,
      height,
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      viewportX,
      viewportY,
      zoom,
    ].every(isFiniteSelectionFrameValue) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  const outlineX = MULTI_SELECTION_FRAME_STROKE_INSET;
  const outlineY = MULTI_SELECTION_FRAME_STROKE_INSET;
  const outlineWidth = Math.max(0, width - MULTI_SELECTION_FRAME_STROKE_INSET * 2);
  const outlineHeight = Math.max(0, height - MULTI_SELECTION_FRAME_STROKE_INSET * 2);
  const cornerRadius = Math.min(
    MULTI_SELECTION_FRAME_RADIUS,
    outlineWidth / 2,
    outlineHeight / 2
  );
  const backdropRadius = Math.min(
    MULTI_SELECTION_FRAME_RADIUS,
    width / 2,
    height / 2
  );

  return (
    <svg
      aria-hidden="true"
      className="canvas-multi-selection-frame"
      style={
        {
          left: x,
          top: y,
          width,
          height,
          pointerEvents: "none",
        } satisfies CSSProperties
      }
      viewBox={`0 0 ${width} ${height}`}
    >
      <rect
        className="canvas-multi-selection-frame-backdrop"
        x={0}
        y={0}
        width={width}
        height={height}
        rx={backdropRadius}
        ry={backdropRadius}
      />
      <rect
        className="canvas-multi-selection-frame-outline"
        x={outlineX}
        y={outlineY}
        width={outlineWidth}
        height={outlineHeight}
        rx={cornerRadius}
        ry={cornerRadius}
      />
    </svg>
  );
}
