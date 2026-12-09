"use client";

import { getBezierPath, type ConnectionLineComponentProps, Position } from "@xyflow/react";

const oppositePosition: Record<Position, Position> = {
  [Position.Left]: Position.Right,
  [Position.Right]: Position.Left,
  [Position.Top]: Position.Bottom,
  [Position.Bottom]: Position.Top,
};

export default function ConnectionLine({
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const [edgePath] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: oppositePosition[fromPosition],
  });

  const isInvalid = connectionStatus === "invalid";

  return (
    <g>
      <path
        fill="none"
        stroke={isInvalid ? "#ef4444" : "var(--canvas-accent)"}
        strokeWidth={3}
        className="connection-drag-animation"
        d={edgePath}
      />
      <circle
        cx={toX}
        cy={toY}
        r={4}
        fill={isInvalid ? "#ef4444" : "var(--canvas-accent)"}
        stroke="transparent"
        strokeWidth={0}
      />
    </g>
  );
}
