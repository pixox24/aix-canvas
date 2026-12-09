"use client";

import type React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Node } from "@xyflow/react";
import {
  mergeCanvasGroupBounds,
  measureCanvasNodesBounds,
  type CanvasGroupBounds,
} from "@/lib/canvas-space/groups";
import {
  areCanvasGroupBoundsEqual,
  escapeCanvasCssIdentifier,
} from "./canvas-geometry-helpers";

export function useCanvasMultiSelectionVisualBounds({
  canvasRootRef,
  selectedNodes,
  selectedNodeIds,
  selectionVisualVersion,
  viewportVersion,
  isCanvasNodeDraggingRef,
  screenToFlowPosition,
}: {
  canvasRootRef: React.RefObject<HTMLDivElement | null>;
  selectedNodes: Node[];
  selectedNodeIds: string[];
  selectionVisualVersion: number;
  viewportVersion: number;
  isCanvasNodeDraggingRef: React.MutableRefObject<boolean>;
  screenToFlowPosition: (
    point: { x: number; y: number },
    options?: { snapToGrid?: boolean },
  ) => { x: number; y: number };
}) {
  const [selectedNodeVisualBounds, setSelectedNodeVisualBounds] =
    useState<CanvasGroupBounds | null>(null);

  const selectedNodeModelBounds = useMemo(
    () => measureCanvasNodesBounds(selectedNodes),
    [selectedNodes],
  );

  const selectedNodeBounds = useMemo(
    () =>
      mergeCanvasGroupBounds(
        [selectedNodeModelBounds, selectedNodeVisualBounds].filter(
          (bounds): bounds is CanvasGroupBounds => Boolean(bounds),
        ),
      ),
    [selectedNodeModelBounds, selectedNodeVisualBounds],
  );

  const measureSelectedNodeVisualBounds = useCallback(() => {
    if (isCanvasNodeDraggingRef.current) {
      return;
    }

    if (selectedNodes.length < 2 || !selectedNodeModelBounds) {
      setSelectedNodeVisualBounds((currentBounds) =>
        currentBounds === null ? currentBounds : null,
      );
      return;
    }

    const rootElement = canvasRootRef.current;
    if (!rootElement) {
      setSelectedNodeVisualBounds((currentBounds) =>
        currentBounds === null ? currentBounds : null,
      );
      return;
    }

    const selectedNodeElements = new Set<Element>(
      rootElement.querySelectorAll(".react-flow__node.selected"),
    );

    for (const nodeId of selectedNodeIds) {
      const nodeElement = rootElement.querySelector(
        `.react-flow__node[data-id="${escapeCanvasCssIdentifier(nodeId)}"]`,
      );

      if (nodeElement) {
        selectedNodeElements.add(nodeElement);
      }
    }

    const visibleRects: DOMRect[] = [];
    for (const nodeElement of selectedNodeElements) {
      const nodeRects = [
        nodeElement,
        ...nodeElement.querySelectorAll(
          [
            "[data-canvas-node-outside-title]",
            "[data-canvas-port]",
            "[data-canvas-node-status-row]",
          ].join(", "),
        ),
      ];

      for (const element of nodeRects) {
        const rect = element.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          visibleRects.push(rect);
        }
      }
    }

    if (visibleRects.length === 0) {
      setSelectedNodeVisualBounds((currentBounds) =>
        currentBounds === null ? currentBounds : null,
      );
      return;
    }

    const screenLeft = Math.min(...visibleRects.map((rect) => rect.left));
    const screenTop = Math.min(...visibleRects.map((rect) => rect.top));
    const screenRight = Math.max(...visibleRects.map((rect) => rect.right));
    const screenBottom = Math.max(...visibleRects.map((rect) => rect.bottom));
    const topLeft = screenToFlowPosition(
      { x: screenLeft, y: screenTop },
      { snapToGrid: false },
    );
    const bottomRight = screenToFlowPosition(
      { x: screenRight, y: screenBottom },
      { snapToGrid: false },
    );
    const nextBounds = {
      x: Math.round(topLeft.x * 100) / 100,
      y: Math.round(topLeft.y * 100) / 100,
      width: Math.round((bottomRight.x - topLeft.x) * 100) / 100,
      height: Math.round((bottomRight.y - topLeft.y) * 100) / 100,
    } satisfies CanvasGroupBounds;

    setSelectedNodeVisualBounds((currentBounds) =>
      areCanvasGroupBoundsEqual(currentBounds, nextBounds)
        ? currentBounds
        : nextBounds,
    );
  }, [
    canvasRootRef,
    isCanvasNodeDraggingRef,
    screenToFlowPosition,
    selectedNodeIds,
    selectedNodeModelBounds,
    selectedNodes.length,
  ]);

  const measureSelectedNodeVisualBoundsRef = useRef(
    measureSelectedNodeVisualBounds,
  );
  measureSelectedNodeVisualBoundsRef.current = measureSelectedNodeVisualBounds;

  useLayoutEffect(() => {
    if (selectedNodes.length < 2 || isCanvasNodeDraggingRef.current) {
      return;
    }

    measureSelectedNodeVisualBounds();
    const animationFrameId = window.requestAnimationFrame(
      measureSelectedNodeVisualBounds,
    );

    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [
    isCanvasNodeDraggingRef,
    measureSelectedNodeVisualBounds,
    selectedNodes.length,
    selectionVisualVersion,
    viewportVersion,
  ]);

  useEffect(() => {
    if (selectedNodes.length < 2) {
      return;
    }

    const rootElement = canvasRootRef.current;
    if (!rootElement) {
      return;
    }

    let animationFrameId: number | null = null;
    const scheduleMeasure = () => {
      if (isCanvasNodeDraggingRef.current) {
        return;
      }
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }

      animationFrameId = window.requestAnimationFrame(() => {
        animationFrameId = null;
        measureSelectedNodeVisualBoundsRef.current();
      });
    };

    const observer = new MutationObserver((mutations) => {
      const selectedClassChanged = mutations.some((mutation) => {
        if (
          mutation.type !== "attributes" ||
          mutation.attributeName !== "class"
        ) {
          return false;
        }

        return mutation.target instanceof Element
          ? mutation.target.classList.contains("react-flow__node")
          : false;
      });

      if (selectedClassChanged) {
        scheduleMeasure();
      }
    });

    observer.observe(rootElement, {
      attributeFilter: ["class"],
      attributes: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, [canvasRootRef, isCanvasNodeDraggingRef, selectedNodes.length]);

  return { selectedNodeBounds };
}
