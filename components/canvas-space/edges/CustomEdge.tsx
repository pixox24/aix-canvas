"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeProps,
  Position,
  getBezierPath,
  useReactFlow,
} from "@xyflow/react";
import { Pause, Play, Scissors } from "lucide-react";
import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { useEditorActions } from "@/components/canvas-space/EditorContext";
import {
  getCanvasEndpointDisconnectTooltip,
  getCanvasEdgesForEndpoint,
  isCanvasEdgeFrozen,
  type CanvasEndpointRef,
} from "@/lib/canvas-space/edge-state";
import { getCanvasNodeHandleKind } from "@/lib/canvas-space/connection-rules";
import { getCanvasPortColorVar } from "@/lib/canvas-space/port-colors";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function getEdgeData(data: unknown) {
  return isRecord(data) ? data : {};
}

function getCanvasEndpointScissorsTransform(
  x: number,
  y: number,
  position: Position
) {
  const centeredAt = (xValue: string, yValue: string) =>
    `translate(-50%, -50%) translate(${xValue}, ${yValue})`;

  if (position === Position.Left) {
    return centeredAt(
      `calc(${x}px - var(--canvas-edge-control-radius) - var(--canvas-control-gap))`,
      `${y}px`
    );
  }

  if (position === Position.Right) {
    return centeredAt(
      `calc(${x}px + var(--canvas-edge-control-radius) + var(--canvas-control-gap))`,
      `${y}px`
    );
  }

  if (position === Position.Top) {
    return centeredAt(
      `${x}px`,
      `calc(${y}px - var(--canvas-edge-control-radius) - var(--canvas-control-gap))`
    );
  }

  return centeredAt(
    `${x}px`,
    `calc(${y}px + var(--canvas-edge-control-radius) + var(--canvas-control-gap))`
  );
}

function EdgeTooltip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 z-[100] mb-2 flex -translate-x-1/2 -translate-y-1 items-center whitespace-nowrap rounded-md border border-white/10 bg-zinc-950/95 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 opacity-0 backdrop-blur transition duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100"
    >
      {label}
    </span>
  );
}

function CustomEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected = false,
  source,
  target,
  sourceHandleId,
  targetHandleId,
}: EdgeProps) {
  const { getEdges, getNodes, setEdges } = useReactFlow();
  const { takeSnapshot } = useEditorActions();
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const [isHovered, setIsHovered] = useState(false);
  const [isDisconnectHovered, setIsDisconnectHovered] = useState(false);
  const edgeData = getEdgeData(data);
  const isFrozen = isCanvasEdgeFrozen({ data });
  const isRunning = !isFrozen && edgeData.isRunning === true;
  const isDisconnectPreviewed =
    isDisconnectHovered || edgeData.isDisconnectPreviewed === true;

  const sourceEndpoint: CanvasEndpointRef = {
    nodeId: source,
    handleId: sourceHandleId,
    role: "source",
  };
  const targetEndpoint: CanvasEndpointRef = {
    nodeId: target,
    handleId: targetHandleId,
    role: "target",
  };
  const sourceDisconnectCount = getCanvasEdgesForEndpoint(
    getEdges(),
    sourceEndpoint
  ).length;
  const targetDisconnectCount = getCanvasEdgesForEndpoint(
    getEdges(),
    targetEndpoint
  ).length;
  const sourceNode = getNodes().find((node) => node.id === source);
  const targetNode = getNodes().find((node) => node.id === target);
  const sourceKind = getCanvasNodeHandleKind(
    sourceNode?.type,
    "source",
    sourceHandleId
  );
  const targetKind = getCanvasNodeHandleKind(
    targetNode?.type,
    "target",
    targetHandleId
  );
  const typeStrokeColor = getCanvasPortColorVar(sourceKind ?? targetKind);

  const toggleFrozen = (evt: React.MouseEvent) => {
    evt.stopPropagation();
    takeSnapshot();
    setEdges((edges) =>
      edges.map((edge) =>
        edge.id === id
          ? {
              ...edge,
              data: {
                ...getEdgeData(edge.data),
                isFrozen: !isFrozen,
                isRunning: false,
              },
            }
          : edge
      )
    );
  };

  const setEndpointDisconnectPreview = (
    _endpoint: CanvasEndpointRef,
    active: boolean
  ) => {
    setIsDisconnectHovered(active);
  };

  const disconnectEndpoint = (
    evt: React.MouseEvent,
    endpoint: CanvasEndpointRef
  ) => {
    evt.stopPropagation();

    const affectedIds = new Set(
      getCanvasEdgesForEndpoint(getEdges(), endpoint).map((edge) => edge.id)
    );
    if (affectedIds.size === 0) {
      return;
    }

    takeSnapshot();
    setEdges((edges) => edges.filter((edge) => !affectedIds.has(edge.id)));
  };

  const isActive = selected || isHovered || isRunning || isDisconnectPreviewed;
  const activeStrokeColor = typeStrokeColor;
  const idleStrokeColor = typeStrokeColor;
  const runningBaseStrokeColor = typeStrokeColor;
  const strokeColor = isRunning
    ? runningBaseStrokeColor
    : selected || isDisconnectPreviewed || isHovered
      ? activeStrokeColor
      : isFrozen
        ? "#71717a"
        : idleStrokeColor;
  const strokeOpacity = isRunning
    ? 0.45
    : isFrozen && !isActive
      ? 0.45
      : isActive
        ? 1
        : 0.4;

  const endpointButtonClass =
    "group pointer-events-auto relative z-[90] flex h-[var(--canvas-edge-control-size)] w-[var(--canvas-edge-control-size)] items-center justify-center rounded-full text-zinc-300 transition-opacity duration-200";
  const edgeControlClass =
    "pointer-events-auto flex h-[var(--canvas-edge-control-size)] w-[var(--canvas-edge-control-size)] items-center justify-center rounded-full border-2 border-[var(--canvas-control-border)] bg-[var(--canvas-control-bg)] text-zinc-400 transition-colors hover:border-[var(--canvas-edge-control-hover-border)] hover:bg-[var(--canvas-control-hover-bg)] hover:text-white focus-visible:border-[var(--canvas-edge-control-hover-border)] focus-visible:outline-none";

  return (
    <>
      {/* Base edge */}
      <BaseEdge 
        path={edgePath} 
        markerEnd={markerEnd} 
        interactionWidth={0}
        style={{
          ...style,
          strokeWidth: selected ? 5 : isActive ? 4 : 2,
          stroke: strokeColor,
          strokeDasharray:
            isFrozen && !isDisconnectPreviewed && !isHovered
              ? "6 7"
              : style?.strokeDasharray,
          transition: "stroke-width 0.2s, stroke 0.2s, stroke-opacity 0.2s",
          strokeOpacity,
        }} 
      />
      {selected && (
        <path
          d={edgePath}
          fill="none"
          stroke={typeStrokeColor}
          strokeOpacity={0.22}
          strokeWidth={10}
          className="pointer-events-none"
        />
      )}
      
      {/* Animated glowing dashed line - fast for running workflows */}
      {isRunning && (
        <path
          d={edgePath}
          fill="none"
          stroke={typeStrokeColor}
          strokeWidth={3}
          className="flow-animation pointer-events-none z-10"
        />
      )}

      {/* Invisible thicker path for easier hovering */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeOpacity={0}
        strokeWidth={20}
        pointerEvents="stroke"
        className="cursor-pointer"
        aria-selected={selected}
        data-canvas-edge-hit-area=""
        data-canvas-edge-selected={selected ? "true" : undefined}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: isHovered || selected ? 'all' : 'none',
          }}
          className={cn(
            "group z-[80] transition-opacity duration-200",
            isHovered || selected ? 'opacity-100' : 'opacity-0'
          )}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <button
            type="button"
            className={edgeControlClass}
            onClick={toggleFrozen}
            aria-label={isFrozen ? "启用" : "停用"}
          >
            {isFrozen ? <Play size={12} /> : <Pause size={12} />}
          </button>
          <EdgeTooltip label={isFrozen ? "启用" : "停用"} />
        </div>

        <div
          style={{
            position: "absolute",
            transform: getCanvasEndpointScissorsTransform(
              sourceX,
              sourceY,
              sourcePosition
            ),
            pointerEvents: isHovered || selected ? "all" : "none",
          }}
          className={cn(
            endpointButtonClass,
            isHovered || selected ? "opacity-100" : "opacity-0"
          )}
          onMouseEnter={() => {
            setIsHovered(true);
            setEndpointDisconnectPreview(sourceEndpoint, true);
          }}
          onMouseLeave={() => {
            setIsHovered(false);
            setEndpointDisconnectPreview(sourceEndpoint, false);
          }}
        >
          <button
            type="button"
            className={edgeControlClass}
            onClick={(evt) => disconnectEndpoint(evt, sourceEndpoint)}
            aria-label={getCanvasEndpointDisconnectTooltip(sourceDisconnectCount)}
          >
            <Scissors size={12} />
          </button>
          <EdgeTooltip
            label={getCanvasEndpointDisconnectTooltip(sourceDisconnectCount)}
          />
        </div>

        <div
          style={{
            position: "absolute",
            transform: getCanvasEndpointScissorsTransform(
              targetX,
              targetY,
              targetPosition
            ),
            pointerEvents: isHovered || selected ? "all" : "none",
          }}
          className={cn(
            endpointButtonClass,
            isHovered || selected ? "opacity-100" : "opacity-0"
          )}
          onMouseEnter={() => {
            setIsHovered(true);
            setEndpointDisconnectPreview(targetEndpoint, true);
          }}
          onMouseLeave={() => {
            setIsHovered(false);
            setEndpointDisconnectPreview(targetEndpoint, false);
          }}
        >
          <button
            type="button"
            className={edgeControlClass}
            onClick={(evt) => disconnectEndpoint(evt, targetEndpoint)}
            aria-label={getCanvasEndpointDisconnectTooltip(targetDisconnectCount)}
          >
            <Scissors size={12} />
          </button>
          <EdgeTooltip
            label={getCanvasEndpointDisconnectTooltip(targetDisconnectCount)}
          />
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export default React.memo(CustomEdge);
