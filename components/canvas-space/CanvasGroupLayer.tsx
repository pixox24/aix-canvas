"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ViewportPortal, useReactFlow } from "@xyflow/react";
import { cn } from "@/lib/utils";
import {
  CANVAS_GROUP_COLORS,
  type CanvasGroup,
  type CanvasGroupBounds,
  type CanvasGroupColor,
  type NodeGroupMembership,
} from "@/lib/canvas-space/groups";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import type { CanvasResizeCorner } from "@/lib/canvas-space/node-resize";

type GroupInteractionMode =
  | "move"
  | "resize-top-left"
  | "resize-top-right"
  | "resize-bottom-left"
  | "resize-bottom-right";

type GroupLayerProps = {
  groups: CanvasGroup[];
  selectedGroupId: string | null;
  membership: NodeGroupMembership;
  onSelectGroup: (groupId: string) => void;
  onMoveGroup: (groupId: string, delta: { x: number; y: number }) => void;
  onResizeGroup: (groupId: string, nextBounds: CanvasGroupBounds) => void;
  onRenameGroup?: (groupId: string, nextName: string) => void;
  onMoveStart: (groupId: string, isDuplicateDrag: boolean) => void;
  onResizeStart: () => void;
  onInteractionEnd: () => void;
  groupInteractionsDisabled?: boolean;
};

const RESIZE_MODE_BY_CORNER: Record<CanvasResizeCorner, GroupInteractionMode> =
  {
    "top-left": "resize-top-left",
    "top-right": "resize-top-right",
    "bottom-left": "resize-bottom-left",
    "bottom-right": "resize-bottom-right",
  };

type PointerState = {
  groupId: string;
  mode: GroupInteractionMode;
  pointerId: number;
  startFlow: { x: number; y: number };
  lastFlow: { x: number; y: number };
  startBounds: CanvasGroupBounds;
  activeHandle: GroupInteractionMode;
  pendingMoveDelta: { x: number; y: number } | null;
  moveFrameId: number | null;
  pendingResizeBounds: CanvasGroupBounds | null;
  resizeFrameId: number | null;
};

const MIN_GROUP_WIDTH = 160;
const MIN_GROUP_HEIGHT = 120;

function clampGroupBounds(bounds: CanvasGroupBounds) {
  return {
    x: bounds.x,
    y: bounds.y,
    width: Math.max(MIN_GROUP_WIDTH, bounds.width),
    height: Math.max(MIN_GROUP_HEIGHT, bounds.height),
  };
}

function buildGroupStyle(color: CanvasGroupColor, selected: boolean) {
  const token = CANVAS_GROUP_COLORS[color];

  return {
    "--canvas-group-border": token.border,
    "--canvas-group-border-selected": token.borderSelected,
    "--canvas-group-fill": token.fill,
    "--canvas-group-glow": token.glow,
    "--canvas-group-rail": token.rail,
    "--canvas-resize-rail": token.rail,
    "--canvas-resize-group-color": token.rail,
    "--canvas-resize-rail-soft": token.border,
    "--canvas-resize-glow": token.glow,
  } as CSSProperties;
}

export default function CanvasGroupLayer(props: GroupLayerProps) {
  const { groups } = props;

  if (groups.length === 0) {
    return null;
  }

  return <CanvasGroupLayerContent {...props} />;
}

function CanvasGroupLayerContent({
  groups,
  selectedGroupId,
  membership,
  onSelectGroup,
  onMoveGroup,
  onResizeGroup,
  onRenameGroup,
  onMoveStart,
  onResizeStart,
  onInteractionEnd,
  groupInteractionsDisabled = false,
}: GroupLayerProps) {
  const { screenToFlowPosition } = useReactFlow();
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [draftGroupName, setDraftGroupName] = useState("");
  const pointerStateRef = useRef<PointerState | null>(null);
  const activeListenersRef = useRef<{
    handlePointerMove: (event: globalThis.PointerEvent) => void;
    stopInteraction: (event: globalThis.PointerEvent) => void;
  } | null>(null);
  const groupMemberCounts = useMemo(() => {
    const counts = new Map<string, number>();

    for (const groupId of Object.values(membership)) {
      if (!groupId) continue;
      counts.set(groupId, (counts.get(groupId) ?? 0) + 1);
    }

    return counts;
  }, [membership]);

  const flushPendingMoveDelta = () => {
    const pointerState = pointerStateRef.current;
    if (!pointerState || pointerState.mode !== "move") {
      return;
    }

    pointerState.moveFrameId = null;
    const pendingMoveDelta = pointerState.pendingMoveDelta;
    pointerState.pendingMoveDelta = null;

    if (!pendingMoveDelta || (pendingMoveDelta.x === 0 && pendingMoveDelta.y === 0)) {
      return;
    }

    onMoveGroup(pointerState.groupId, pendingMoveDelta);
  };

  const cancelPendingMoveFrame = (pointerState: PointerState) => {
    if (pointerState.moveFrameId !== null) {
      window.cancelAnimationFrame(pointerState.moveFrameId);
      pointerState.moveFrameId = null;
    }
  };

  const flushPendingResizeBounds = () => {
    const pointerState = pointerStateRef.current;
    if (!pointerState || pointerState.mode === "move") {
      return;
    }

    pointerState.resizeFrameId = null;
    const pendingResizeBounds = pointerState.pendingResizeBounds;
    pointerState.pendingResizeBounds = null;

    if (!pendingResizeBounds) {
      return;
    }

    onResizeGroup(pointerState.groupId, pendingResizeBounds);
  };

  const cancelPendingResizeFrame = (pointerState: PointerState) => {
    if (pointerState.resizeFrameId !== null) {
      window.cancelAnimationFrame(pointerState.resizeFrameId);
      pointerState.resizeFrameId = null;
    }
  };

  const queueMoveDelta = (
    pointerState: PointerState,
    frameDelta: { x: number; y: number }
  ) => {
    if (frameDelta.x === 0 && frameDelta.y === 0) {
      return;
    }

    pointerState.pendingMoveDelta = pointerState.pendingMoveDelta
      ? {
          x: pointerState.pendingMoveDelta.x + frameDelta.x,
          y: pointerState.pendingMoveDelta.y + frameDelta.y,
        }
      : frameDelta;

    if (pointerState.moveFrameId === null) {
      pointerState.moveFrameId =
        window.requestAnimationFrame(flushPendingMoveDelta);
    }
  };

  const queueResizeBounds = (
    pointerState: PointerState,
    nextBounds: CanvasGroupBounds
  ) => {
    pointerState.pendingResizeBounds = nextBounds;

    if (pointerState.resizeFrameId === null) {
      pointerState.resizeFrameId =
        window.requestAnimationFrame(flushPendingResizeBounds);
    }
  };

  const handlePointerMove = (event: globalThis.PointerEvent) => {
    const pointerState = pointerStateRef.current;
    if (!pointerState || pointerState.pointerId !== event.pointerId) {
      return;
    }

    const flowPoint = screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    const delta = {
      x: flowPoint.x - pointerState.startFlow.x,
      y: flowPoint.y - pointerState.startFlow.y,
    };

    if (pointerState.mode === "move") {
      const frameDelta = {
        x: flowPoint.x - pointerState.lastFlow.x,
        y: flowPoint.y - pointerState.lastFlow.y,
      };
      pointerState.lastFlow = flowPoint;
      queueMoveDelta(pointerState, frameDelta);
      return;
    }

    const nextBounds = clampGroupBounds(
      (() => {
        const start = pointerState.startBounds;
        const handle = pointerState.activeHandle;

        if (handle === "resize-top-left") {
          const nextX = start.x + delta.x;
          const nextY = start.y + delta.y;
          return {
            x: nextX,
            y: nextY,
            width: start.width - delta.x,
            height: start.height - delta.y,
          };
        }

        if (handle === "resize-top-right") {
          const nextY = start.y + delta.y;
          return {
            x: start.x,
            y: nextY,
            width: start.width + delta.x,
            height: start.height - delta.y,
          };
        }

        if (handle === "resize-bottom-left") {
          const nextX = start.x + delta.x;
          return {
            x: nextX,
            y: start.y,
            width: start.width - delta.x,
            height: start.height + delta.y,
          };
        }

        return {
          x: start.x,
          y: start.y,
          width: start.width + delta.x,
          height: start.height + delta.y,
        };
      })()
    );

    if (pointerState.activeHandle === "resize-top-left") {
      nextBounds.x =
        pointerState.startBounds.x +
        pointerState.startBounds.width -
        nextBounds.width;
      nextBounds.y =
        pointerState.startBounds.y +
        pointerState.startBounds.height -
        nextBounds.height;
    }

    if (pointerState.activeHandle === "resize-top-right") {
      nextBounds.y =
        pointerState.startBounds.y +
        pointerState.startBounds.height -
        nextBounds.height;
    }

    if (pointerState.activeHandle === "resize-bottom-left") {
      nextBounds.x =
        pointerState.startBounds.x +
        pointerState.startBounds.width -
        nextBounds.width;
    }

    queueResizeBounds(pointerState, nextBounds);
  };

  const stopInteraction = (event: globalThis.PointerEvent) => {
    const pointerState = pointerStateRef.current;
    if (!pointerState || pointerState.pointerId !== event.pointerId) {
      return;
    }

    cancelPendingMoveFrame(pointerState);
    cancelPendingResizeFrame(pointerState);
    flushPendingMoveDelta();
    flushPendingResizeBounds();
    pointerStateRef.current = null;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", stopInteraction);
    window.removeEventListener("pointercancel", stopInteraction);
    activeListenersRef.current = null;
    onInteractionEnd();
  };

  const beginInteraction = (
    event: ReactPointerEvent<HTMLButtonElement | HTMLDivElement>,
    group: CanvasGroup,
    mode: GroupInteractionMode
  ) => {
    if (groupInteractionsDisabled || event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const flowPoint = screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    pointerStateRef.current = {
      groupId: group.id,
      mode,
      pointerId: event.pointerId,
      startFlow: flowPoint,
      lastFlow: flowPoint,
      startBounds: group.bounds,
      activeHandle: mode,
      pendingMoveDelta: null,
      moveFrameId: null,
      pendingResizeBounds: null,
      resizeFrameId: null,
    };

    onSelectGroup(group.id);
    if (mode === "move") {
      onMoveStart(group.id, event.altKey);
    } else {
      onResizeStart();
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopInteraction);
    window.addEventListener("pointercancel", stopInteraction);
    activeListenersRef.current = {
      handlePointerMove,
      stopInteraction,
    };

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  useEffect(() => {
    return () => {
      const pointerState = pointerStateRef.current;
      if (pointerState) {
        if (pointerState.moveFrameId !== null) {
          window.cancelAnimationFrame(pointerState.moveFrameId);
        }
        if (pointerState.resizeFrameId !== null) {
          window.cancelAnimationFrame(pointerState.resizeFrameId);
        }
        pointerStateRef.current = null;
      }
      const listeners = activeListenersRef.current;
      if (listeners) {
        window.removeEventListener("pointermove", listeners.handlePointerMove);
        window.removeEventListener("pointerup", listeners.stopInteraction);
        window.removeEventListener("pointercancel", listeners.stopInteraction);
        activeListenersRef.current = null;
      }
    };
  }, []);

  return (
    <ViewportPortal>
      <div className="canvas-group-layer pointer-events-none absolute inset-0">
        {groups.map((group, groupIndex) => {
          const selected = group.id === selectedGroupId;
          const memberCount = groupMemberCounts.get(group.id) ?? 0;
          const displayTitle = group.name?.trim() || `分组 ${groupIndex + 1}`;
          const isEditingThisGroup = editingGroupId === group.id;

          return (
            <div
              key={group.id}
              data-testid={`canvas-group-${group.id}`}
              data-selected={selected ? "true" : "false"}
              onPointerDown={(event) => beginInteraction(event, group, "move")}
              className={cn(
                "canvas-group-region absolute",
                groupInteractionsDisabled
                  ? "canvas-group-region-disabled pointer-events-none"
                  : "pointer-events-auto",
                selected && "canvas-group-region-selected"
              )}
              style={{
                left: group.bounds.x,
                top: group.bounds.y,
                width: group.bounds.width,
                height: group.bounds.height,
                ...buildGroupStyle(group.color, selected),
              }}
            >
              <div className="canvas-group-region-fill absolute inset-0 rounded-[inherit]" />

              <div
                onPointerDown={(event) => {
                  if (isEditingThisGroup) {
                    event.stopPropagation();
                  }
                }}
                onDoubleClick={(event) => {
                  if (groupInteractionsDisabled || !onRenameGroup) return;
                  event.stopPropagation();
                  setDraftGroupName(group.name ?? displayTitle);
                  setEditingGroupId(group.id);
                }}
                title="双击重命名分组"
                className="nodrag absolute -top-7 left-1 z-20 inline-flex max-w-[260px] items-center gap-1.5 rounded-md border border-white/[0.1] bg-zinc-950/88 px-2 py-0.5 text-xs font-medium text-zinc-200 shadow-sm backdrop-blur-md"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: CANVAS_GROUP_COLORS[group.color].borderSelected,
                  }}
                />
                {isEditingThisGroup ? (
                  <input
                    autoFocus
                    value={draftGroupName}
                    maxLength={60}
                    aria-label="分组名称"
                    onChange={(event) => setDraftGroupName(event.target.value)}
                    onBlur={() => {
                      onRenameGroup?.(group.id, draftGroupName);
                      setEditingGroupId(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        onRenameGroup?.(group.id, draftGroupName);
                        setEditingGroupId(null);
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        setEditingGroupId(null);
                      }
                    }}
                    className="nodrag nowheel w-32 bg-transparent text-xs text-white outline-none"
                  />
                ) : (
                  <span className="truncate">{displayTitle}</span>
                )}
                <span className="shrink-0 text-[10px] text-zinc-400">
                  · {memberCount}
                </span>
              </div>

              <CanvasResizeCorners
                variant="group"
                visible={selected}
                testIdPrefix={`canvas-group-${group.id}-resize`}
                onResizeStart={(corner, event) =>
                  beginInteraction(
                    event,
                    group,
                    RESIZE_MODE_BY_CORNER[corner]
                  )
                }
              />
              <div className="sr-only">
                {memberCount} nodes in group
              </div>
            </div>
          );
        })}
      </div>
    </ViewportPortal>
  );
}
