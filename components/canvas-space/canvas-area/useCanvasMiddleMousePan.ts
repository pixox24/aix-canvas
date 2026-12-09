"use client";

import type React from "react";
import { useCallback, useEffect, useRef } from "react";
import type { Viewport } from "@xyflow/react";
import type { SelectionMiddleMousePanState } from "./canvas-geometry-helpers";

export function useCanvasMiddleMousePan({
  getViewport,
  setViewport,
  onPanEnd,
}: {
  getViewport: () => Viewport;
  setViewport: (viewport: Viewport) => Promise<boolean> | void;
  onPanEnd: () => void;
}) {
  const selectionMiddleMousePanRef =
    useRef<SelectionMiddleMousePanState | null>(null);

  const handleSelectionMiddleMousePanMove = useCallback(
    (event: MouseEvent) => {
      const panState = selectionMiddleMousePanRef.current;
      if (!panState) {
        return;
      }

      event.preventDefault();
      void setViewport({
        x: panState.startViewport.x + event.clientX - panState.startClientX,
        y: panState.startViewport.y + event.clientY - panState.startClientY,
        zoom: panState.startViewport.zoom,
      });
    },
    [setViewport],
  );

  const stopSelectionMiddleMousePan = useCallback(() => {
    if (!selectionMiddleMousePanRef.current) {
      return;
    }

    selectionMiddleMousePanRef.current = null;
    onPanEnd();
    window.removeEventListener("mousemove", handleSelectionMiddleMousePanMove);
    window.removeEventListener("mouseup", stopSelectionMiddleMousePan);
    window.removeEventListener("blur", stopSelectionMiddleMousePan);
  }, [handleSelectionMiddleMousePanMove, onPanEnd]);

  const handleSelectionMiddleMousePanStart = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 1) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (!target?.closest(".react-flow__nodesselection")) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      selectionMiddleMousePanRef.current = {
        startClientX: event.clientX,
        startClientY: event.clientY,
        startViewport: getViewport(),
      };

      window.addEventListener("mousemove", handleSelectionMiddleMousePanMove);
      window.addEventListener("mouseup", stopSelectionMiddleMousePan);
      window.addEventListener("blur", stopSelectionMiddleMousePan);
    },
    [
      getViewport,
      handleSelectionMiddleMousePanMove,
      stopSelectionMiddleMousePan,
    ],
  );

  useEffect(() => {
    return () => {
      selectionMiddleMousePanRef.current = null;
      window.removeEventListener(
        "mousemove",
        handleSelectionMiddleMousePanMove,
      );
      window.removeEventListener("mouseup", stopSelectionMiddleMousePan);
      window.removeEventListener("blur", stopSelectionMiddleMousePan);
    };
  }, [handleSelectionMiddleMousePanMove, stopSelectionMiddleMousePan]);

  return {
    handleSelectionMiddleMousePanStart,
  };
}
