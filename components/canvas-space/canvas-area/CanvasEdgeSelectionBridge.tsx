"use client";

import type React from "react";
import { useCallback, useEffect } from "react";
import { useReactFlow, useStore } from "@xyflow/react";
import {
  doesCanvasEdgeIntersectBounds,
  type CanvasUserSelectionRect,
} from "./canvas-geometry-helpers";

export function CanvasEdgeSelectionBridge({
  rootRef,
  isPointerTool,
}: {
  rootRef: React.RefObject<HTMLDivElement>;
  isPointerTool: boolean;
}) {
  const userSelectionActive = useStore((state) =>
    Boolean(state.userSelectionActive),
  );
  const userSelectionRect = useStore(
    (state) => state.userSelectionRect as CanvasUserSelectionRect,
  );
  const { setEdges } = useReactFlow();

  const selectEdgesIntersectingUserSelection = useCallback(
    (selectionBounds: DOMRect) => {
      const rootElement = rootRef.current;
      if (!rootElement) {
        return;
      }

      const selectedEdgeIds = new Set<string>();

      for (const edgeElement of rootElement.querySelectorAll(
        ".react-flow__edge[data-id]",
      )) {
        if (doesCanvasEdgeIntersectBounds(edgeElement, selectionBounds)) {
          const edgeId = edgeElement.getAttribute("data-id");
          if (edgeId) {
            selectedEdgeIds.add(edgeId);
          }
        }
      }

      setEdges((currentEdges) => {
        let didChange = false;
        const nextEdges = currentEdges.map((edge) => {
          const nextSelected = selectedEdgeIds.has(edge.id);
          if (edge.selected === nextSelected) {
            return edge;
          }

          didChange = true;
          return { ...edge, selected: nextSelected };
        });

        return didChange ? nextEdges : currentEdges;
      });
    },
    [rootRef, setEdges],
  );

  useEffect(() => {
    if (
      !isPointerTool ||
      !userSelectionActive ||
      !userSelectionRect ||
      userSelectionRect.width <= 0 ||
      userSelectionRect.height <= 0
    ) {
      return;
    }

    const rootElement = rootRef.current;
    if (!rootElement) {
      return;
    }

    const canvasRect = rootElement.getBoundingClientRect();
    selectEdgesIntersectingUserSelection(
      new DOMRect(
        canvasRect.left + userSelectionRect.x,
        canvasRect.top + userSelectionRect.y,
        userSelectionRect.width,
        userSelectionRect.height,
      ),
    );
  }, [
    isPointerTool,
    rootRef,
    selectEdgesIntersectingUserSelection,
    userSelectionActive,
    userSelectionRect,
  ]);

  return null;
}
