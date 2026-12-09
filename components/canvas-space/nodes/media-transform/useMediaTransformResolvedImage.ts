"use client";

import { useMemo } from "react";
import { useCanvasOrderedImageInputs } from "@/components/canvas-space/useCanvasOrderedImageInputs";

export function resolveMediaTransformCurrentImage({
  connectedImageInput,
  localImage,
}: {
  connectedImageInput: string | null;
  localImage: string | null;
}) {
  return connectedImageInput ?? localImage ?? null;
}

export function useMediaTransformResolvedImage({
  nodeId,
  localImage,
}: {
  nodeId: string;
  localImage: string | null;
}) {
  const orderedConnectedImageInputs = useCanvasOrderedImageInputs(nodeId);
  const connectedImageInput = orderedConnectedImageInputs.imageInput;
  const activeSourceImage = useMemo(
    () =>
      resolveMediaTransformCurrentImage({
        connectedImageInput,
        localImage,
      }),
    [connectedImageInput, localImage]
  );

  return {
    orderedConnectedImageInputs,
    connectedImageInput,
    connectedImageInputs: orderedConnectedImageInputs.imageInputs,
    upstreamImage: connectedImageInput,
    activeSourceImage,
    hasConnectedImageInput: orderedConnectedImageInputs.imageInputs.length > 0,
    hasRunnableImageSource: Boolean(
      activeSourceImage || orderedConnectedImageInputs.imageInputs.length > 0
    ),
  };
}
