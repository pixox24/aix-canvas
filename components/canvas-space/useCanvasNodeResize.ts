"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useReactFlow, useUpdateNodeInternals } from "@xyflow/react";
import { useEditorActions } from "@/components/canvas-space/EditorContext";
import {
  calculateCanvasNodeProportionalSize,
  clampCanvasNodeSize,
  type CanvasNodeSize,
  type CanvasResizeCorner,
} from "@/lib/canvas-space/node-resize";

type UseCanvasNodeResizeOptions = {
  id: string;
  size: {
    width?: number | null;
    height?: number | null;
  };
  defaultSize: CanvasNodeSize;
  minSize: CanvasNodeSize;
  maxSize?: CanvasNodeSize;
  aspectRatio?: number | null;
  proportionalResize?: (args: {
    currentSize: CanvasNodeSize;
    nextAspect: number;
    minSize: CanvasNodeSize;
    maxSize: CanvasNodeSize;
  }) => CanvasNodeSize;
  finalizeProportionalResize?: (args: {
    currentSize: CanvasNodeSize;
    nextAspect: number;
    minSize: CanvasNodeSize;
    maxSize: CanvasNodeSize;
  }) => CanvasNodeSize;
};

type ResizePointerState = {
  pointerId: number;
  corner: CanvasResizeCorner;
  startFlow: { x: number; y: number };
  startPosition: { x: number; y: number };
  startSize: CanvasNodeSize;
  lastSize: CanvasNodeSize;
};

type PendingResizeCommit = {
  position: { x: number; y: number };
  size: CanvasNodeSize;
};

function isHorizontalResizeCorner(corner: CanvasResizeCorner) {
  return corner === "top-left" || corner === "bottom-left";
}

function isVerticalResizeCorner(corner: CanvasResizeCorner) {
  return corner === "top-left" || corner === "top-right";
}

export function useCanvasNodeResize({
  id,
  size,
  defaultSize,
  minSize,
  maxSize,
  aspectRatio,
  proportionalResize,
  finalizeProportionalResize,
}: UseCanvasNodeResizeOptions) {
  const { getNodes, setNodes, screenToFlowPosition } = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();
  const {
    takeSnapshot,
    lockCanvasGroupMembership,
    releaseCanvasGroupMembership,
  } = useEditorActions();
  const pointerStateRef = useRef<ResizePointerState | null>(null);
  const pendingResizeCommitRef = useRef<PendingResizeCommit | null>(null);
  const resizeFrameIdRef = useRef<number | null>(null);

  const currentSize = useMemo(
    () =>
      clampCanvasNodeSize(
        { width: size.width, height: size.height },
        { width: defaultSize.width, height: defaultSize.height },
        { width: minSize.width, height: minSize.height }
      ),
    [
      defaultSize.height,
      defaultSize.width,
      minSize.height,
      minSize.width,
      size.height,
      size.width,
    ]
  );

  const sizeStyle = useMemo<CSSProperties>(
    () => ({
      width: currentSize.width,
      height: currentSize.height,
    }),
    [currentSize.height, currentSize.width]
  );

  useEffect(() => {
    updateNodeInternals(id);
  }, [currentSize.height, currentSize.width, id, updateNodeInternals]);

  const commitResize = useCallback(
    (nextPosition: { x: number; y: number }, nextSize: CanvasNodeSize) => {
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id === id
            ? {
                ...node,
                position: nextPosition,
                data: {
                  ...(node.data as Record<string, unknown>),
                  width: nextSize.width,
                  height: nextSize.height,
                  sizeMode: "manual",
                },
              }
            : node
        )
      );
    },
    [id, setNodes]
  );

  const flushPendingResizeCommit = useCallback(() => {
    resizeFrameIdRef.current = null;
    const pendingCommit = pendingResizeCommitRef.current;
    pendingResizeCommitRef.current = null;

    if (!pendingCommit) {
      return;
    }

    commitResize(pendingCommit.position, pendingCommit.size);
  }, [commitResize]);

  const cancelPendingResizeFrame = useCallback(() => {
    if (resizeFrameIdRef.current !== null) {
      window.cancelAnimationFrame(resizeFrameIdRef.current);
      resizeFrameIdRef.current = null;
    }
  }, []);

  const queueResizeCommit = useCallback(
    (nextPosition: { x: number; y: number }, nextSize: CanvasNodeSize) => {
      pendingResizeCommitRef.current = {
        position: nextPosition,
        size: nextSize,
      };

      if (resizeFrameIdRef.current === null) {
        resizeFrameIdRef.current =
          window.requestAnimationFrame(flushPendingResizeCommit);
      }
    },
    [flushPendingResizeCommit]
  );

  const activeResizeListenersRef = useRef<{
    handlePointerMove: (event: globalThis.PointerEvent) => void;
    stopInteraction: (event: globalThis.PointerEvent) => void;
  } | null>(null);

  useEffect(() => {
    return () => {
      cancelPendingResizeFrame();
      pendingResizeCommitRef.current = null;
      pointerStateRef.current = null;
      const listeners = activeResizeListenersRef.current;
      if (listeners) {
        window.removeEventListener("pointermove", listeners.handlePointerMove);
        window.removeEventListener("pointerup", listeners.stopInteraction);
        window.removeEventListener("pointercancel", listeners.stopInteraction);
        activeResizeListenersRef.current = null;
      }
    };
  }, [cancelPendingResizeFrame]);

  const handlePointerMove = useCallback(
    (event: globalThis.PointerEvent) => {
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

      const rawSize = {
        width: isHorizontalResizeCorner(pointerState.corner)
          ? pointerState.startSize.width - delta.x
          : pointerState.startSize.width + delta.x,
        height: isVerticalResizeCorner(pointerState.corner)
          ? pointerState.startSize.height - delta.y
          : pointerState.startSize.height + delta.y,
      };
      const proportionalResizeFn =
        proportionalResize ?? calculateCanvasNodeProportionalSize;
      const nextSize =
        typeof aspectRatio === "number" &&
        Number.isFinite(aspectRatio) &&
        aspectRatio > 0
          ? proportionalResizeFn({
              currentSize: rawSize,
              nextAspect: aspectRatio,
              minSize,
              maxSize: maxSize ?? {
                width: Number.POSITIVE_INFINITY,
                height: Number.POSITIVE_INFINITY,
              },
            })
          : clampCanvasNodeSize(rawSize, pointerState.startSize, minSize);

      const nextPosition = { ...pointerState.startPosition };
      if (isHorizontalResizeCorner(pointerState.corner)) {
        nextPosition.x =
          pointerState.startPosition.x +
          (pointerState.startSize.width - nextSize.width);
      }
      if (isVerticalResizeCorner(pointerState.corner)) {
        nextPosition.y =
          pointerState.startPosition.y +
          (pointerState.startSize.height - nextSize.height);
      }

      pointerStateRef.current = {
        ...pointerState,
        lastSize: nextSize,
      };
      queueResizeCommit(nextPosition, nextSize);
    },
    [
      aspectRatio,
      maxSize,
      minSize,
      proportionalResize,
      queueResizeCommit,
      screenToFlowPosition,
    ]
  );

  const stopInteraction = useCallback(
    (event: globalThis.PointerEvent) => {
      const pointerState = pointerStateRef.current;
      if (!pointerState || pointerState.pointerId !== event.pointerId) {
        return;
      }

      cancelPendingResizeFrame();
      flushPendingResizeCommit();

      const proportionalFinalizeFn = finalizeProportionalResize;
      if (
        proportionalFinalizeFn &&
        typeof aspectRatio === "number" &&
        Number.isFinite(aspectRatio) &&
        aspectRatio > 0
      ) {
        const finalizedSize = proportionalFinalizeFn({
          currentSize: pointerState.lastSize,
          nextAspect: aspectRatio,
          minSize,
          maxSize: maxSize ?? {
            width: Number.POSITIVE_INFINITY,
            height: Number.POSITIVE_INFINITY,
          },
        });
        const finalizedPosition = { ...pointerState.startPosition };
        if (isHorizontalResizeCorner(pointerState.corner)) {
          finalizedPosition.x =
            pointerState.startPosition.x +
            (pointerState.startSize.width - finalizedSize.width);
        }
        if (isVerticalResizeCorner(pointerState.corner)) {
          finalizedPosition.y =
            pointerState.startPosition.y +
            (pointerState.startSize.height - finalizedSize.height);
        }

        commitResize(finalizedPosition, finalizedSize);
      }

      pointerStateRef.current = null;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopInteraction);
      window.removeEventListener("pointercancel", stopInteraction);
      activeResizeListenersRef.current = null;
      updateNodeInternals(id);
      releaseCanvasGroupMembership();
    },
    [
      aspectRatio,
      commitResize,
      finalizeProportionalResize,
      handlePointerMove,
      id,
      maxSize,
      minSize,
      cancelPendingResizeFrame,
      flushPendingResizeCommit,
      releaseCanvasGroupMembership,
      updateNodeInternals,
    ]
  );

  const onResizeStart = useCallback(
    (
      corner: CanvasResizeCorner,
      event: ReactPointerEvent<HTMLButtonElement>
    ) => {
      if (event.button !== 0) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const startNode = getNodes().find((node) => node.id === id);
      if (!startNode) {
        return;
      }

      const startFlow = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      pointerStateRef.current = {
        pointerId: event.pointerId,
        corner,
        startFlow,
        startPosition: startNode.position,
        startSize: currentSize,
        lastSize: currentSize,
      };

      takeSnapshot();
      lockCanvasGroupMembership();

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", stopInteraction);
      window.addEventListener("pointercancel", stopInteraction);
      activeResizeListenersRef.current = {
        handlePointerMove,
        stopInteraction,
      };
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    },
    [
      currentSize,
      getNodes,
      handlePointerMove,
      id,
      lockCanvasGroupMembership,
      screenToFlowPosition,
      stopInteraction,
      takeSnapshot,
    ]
  );

  return {
    onResizeStart,
    sizeStyle,
  };
}
