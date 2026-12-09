"use client";

import type { CSSProperties } from "react";
import { useStore } from "@xyflow/react";

const USER_SELECTION_FRAME_RADIUS = 7;
const USER_SELECTION_FRAME_STROKE_INSET = 0.25;

function isFiniteSelectionFrameValue(value: number) {
  return Number.isFinite(value);
}

export default function CanvasUserSelectionFrame() {
  const userSelectionActive = useStore((state) => state.userSelectionActive);
  const userSelectionRect = useStore((state) => state.userSelectionRect);

  if (!userSelectionActive || !userSelectionRect) {
    return null;
  }

  const { x, y, width, height } = userSelectionRect;

  if (
    ![x, y, width, height].every(isFiniteSelectionFrameValue) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  const outlineX = USER_SELECTION_FRAME_STROKE_INSET;
  const outlineY = USER_SELECTION_FRAME_STROKE_INSET;
  const outlineWidth = Math.max(0, width - USER_SELECTION_FRAME_STROKE_INSET * 2);
  const outlineHeight = Math.max(0, height - USER_SELECTION_FRAME_STROKE_INSET * 2);
  const cornerRadius = Math.min(
    USER_SELECTION_FRAME_RADIUS,
    outlineWidth / 2,
    outlineHeight / 2
  );
  const backdropRadius = Math.min(
    USER_SELECTION_FRAME_RADIUS,
    width / 2,
    height / 2
  );

  return (
    <svg
      aria-hidden="true"
      className="canvas-user-selection-frame"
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
        className="canvas-user-selection-frame-backdrop"
        x={0}
        y={0}
        width={width}
        height={height}
        rx={backdropRadius}
        ry={backdropRadius}
      />
      <rect
        className="canvas-user-selection-frame-outline"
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
