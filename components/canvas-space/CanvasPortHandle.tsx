"use client";

import {
  Handle,
  Position,
  type HandleProps,
  useNodeId,
} from "@xyflow/react";
import { type CSSProperties } from "react";
import { useCanvasHandleConnected } from "@/components/canvas-space/useCanvasTargetedEdges";
import type {
  CanvasPortKind,
  CanvasPortRole,
} from "@/lib/canvas-space/connection-rules";
import { cn } from "@/lib/utils";

export const CANVAS_PORT_BORDER_CENTER_OFFSET = -1;

export type CanvasPortHandleProps = {
  id: string;
  kind: CanvasPortKind;
  role: CanvasPortRole;
  position: Position;
  top?: string | number;
  className?: string;
  style?: CSSProperties;
};

function getDefaultTransform(position: Position, role: CanvasPortRole) {
  if (position === Position.Left) {
    return "translate(-50%, -50%)";
  }

  if (position === Position.Right) {
    return "translate(50%, -50%)";
  }

  return role === "target" ? "translate(-50%, -50%)" : undefined;
}

export function CanvasPortHandle({
  id,
  kind,
  role,
  position,
  top = "50%",
  className,
  style,
}: CanvasPortHandleProps) {
  const nodeId = useNodeId();
  const isConnected = useCanvasHandleConnected(nodeId, role, id);
  const handleStyle: CSSProperties = {
    top,
    left: position === Position.Left ? 1 : undefined,
    right: position === Position.Right ? 1 : undefined,
    transform: getDefaultTransform(position, role),
    ...style,
  };

  return (
    <Handle
      type={role as HandleProps["type"]}
      position={position}
      id={id}
      data-canvas-port=""
      data-canvas-port-kind={kind}
      data-canvas-port-role={role}
      data-canvas-port-id={id}
      data-canvas-port-connected={isConnected ? "" : undefined}
      className={cn("canvas-port-handle", className)}
      style={handleStyle}
    >
      <span className="pointer-events-none" data-canvas-port-visual="">
        <span className="pointer-events-none" data-canvas-port-dot="" />
      </span>
    </Handle>
  );
}

export default CanvasPortHandle;
