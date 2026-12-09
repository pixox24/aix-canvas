"use client";

import { useMemo, useRef } from "react";
import { useNodesData, type Edge } from "@xyflow/react";
import { useCanvasOrderedImageInputs } from "@/components/canvas-space/useCanvasOrderedImageInputs";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";

function areStringArraysEqual(
  left: readonly string[],
  right: readonly string[]
) {
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }

  return true;
}

function useStableStringArray(values: readonly string[]) {
  const stableRef = useRef<string[]>([]);

  if (!areStringArraysEqual(stableRef.current, values)) {
    stableRef.current = [...values];
  }

  return stableRef.current;
}

export function useImageEditResolvedInputs({
  nodeId,
  canvasEdges,
  prompt,
  localSourceImages,
}: {
  nodeId: string;
  canvasEdges: readonly Edge[];
  prompt: string;
  localSourceImages: readonly string[];
}) {
  const activeCanvasEdges = useMemo(
    () => getActiveCanvasEdges(canvasEdges),
    [canvasEdges]
  );
  const textConnections = activeCanvasEdges.filter(
    (edge) => edge.target === nodeId && edge.targetHandle === "text-in"
  );
  const hasUpstreamText = textConnections.length > 0;
  const textNodesData = useNodesData(
    textConnections.map((edge) => edge.source)
  );
  const upstreamPromptPreview = useMemo(() => {
    if (!textNodesData || textNodesData.length === 0) {
      return "";
    }

    return textNodesData
      .map((node) => {
        return (
          node?.data?.text ||
          (node as any)?.text ||
          (node?.data as any)?.prompt
        );
      })
      .filter(Boolean)
      .join("\n\n");
  }, [textNodesData]);
  const promptValue = hasUpstreamText ? upstreamPromptPreview : prompt;

  const orderedConnectedImageInputs = useCanvasOrderedImageInputs(nodeId);
  const connectedSourceImages = useStableStringArray(
    orderedConnectedImageInputs.imageInputs
  );
  const hasConnectedSourceImages = connectedSourceImages.length > 0;
  const activeSourceImages = hasConnectedSourceImages
    ? connectedSourceImages
    : localSourceImages;
  const activeSourceImage = activeSourceImages[0] ?? null;

  return {
    activeCanvasEdges,
    textConnections,
    hasUpstreamText,
    upstreamPromptPreview,
    promptValue,
    connectedImageInputItems: orderedConnectedImageInputs.items,
    connectedSourceImages,
    hasConnectedSourceImages,
    activeSourceImages,
    activeSourceImage,
  };
}
