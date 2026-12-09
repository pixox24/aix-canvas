"use client";

import { useCallback, useState } from "react";

export type CanvasImagePreviewMode = "view" | "annotate";

type OpenCanvasImagePreviewInput =
  | CanvasImagePreviewMode
  | {
      mode?: CanvasImagePreviewMode;
      index?: number;
    };

export function useCanvasImagePreviewState({
  initialMode = "view",
  initialIndex = 0,
}: {
  initialMode?: CanvasImagePreviewMode;
  initialIndex?: number;
} = {}) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewMode, setPreviewMode] =
    useState<CanvasImagePreviewMode>(initialMode);
  const [previewImageIndex, setPreviewImageIndex] = useState(initialIndex);

  const openPreview = useCallback(
    (input?: OpenCanvasImagePreviewInput) => {
      if (typeof input === "string") {
        setPreviewMode(input);
        setPreviewImageIndex(initialIndex);
        setIsPreviewOpen(true);
        return;
      }

      setPreviewMode(input?.mode ?? "view");
      setPreviewImageIndex(
        typeof input?.index === "number" ? input.index : initialIndex,
      );
      setIsPreviewOpen(true);
    },
    [initialIndex],
  );

  const closePreview = useCallback(() => {
    setIsPreviewOpen(false);
  }, []);

  return {
    isPreviewOpen,
    previewMode,
    previewImageIndex,
    openPreview,
    closePreview,
    setPreviewMode,
    setPreviewImageIndex,
  };
}
