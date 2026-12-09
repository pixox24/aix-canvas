"use client";

import { useCanvasOrderedImageInputs } from "@/components/canvas-space/useCanvasOrderedImageInputs";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import type { ImageToPromptInstructionMode } from "@/lib/canvas-space/image-to-prompt-instruction";

export type ImageToPromptNodeData = {
  label?: string;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
  text?: string | null;
  instructionMode?: ImageToPromptInstructionMode;
  customPrompt?: string;
  modelKey?: string;
  width?: number | null;
  height?: number | null;
  sizeMode?: unknown;
};

export function getInitialImageToPromptSourceImage(
  nodeData: ImageToPromptNodeData
) {
  if (
    typeof nodeData.sourceImage === "string" &&
    nodeData.sourceImage.trim().length > 0
  ) {
    return nodeData.sourceImage;
  }

  if (Array.isArray(nodeData.sourceImages)) {
    return (
      nodeData.sourceImages.find(
        (image): image is string =>
          typeof image === "string" && image.trim().length > 0
      ) ?? null
    );
  }

  return null;
}

export function resolveImageToPromptDisplayImage({
  connectedImageInput,
  localSourceImage,
}: {
  connectedImageInput: string | null;
  localSourceImage: string | null;
}) {
  return connectedImageInput ?? localSourceImage;
}

export function useImageToPromptResolvedInputs({
  nodeId,
  localSourceImage,
}: {
  nodeId: string;
  localSourceImage: string | null;
}) {
  const activeCanvasEdges = useCanvasNodeActiveEdges(nodeId, {
    direction: "incoming",
  });
  const imageConnections = useCanvasNodeActiveEdges(nodeId, {
    direction: "incoming",
    targetHandle: "img-in",
  });
  const orderedConnectedImageInputs = useCanvasOrderedImageInputs(nodeId);
  const connectedSourceImages = orderedConnectedImageInputs.imageInputs;
  const connectedSourceImage = orderedConnectedImageInputs.imageInput;
  const hasConnectedSourceImages = connectedSourceImages.length > 0;
  const displayImage = resolveImageToPromptDisplayImage({
    connectedImageInput: connectedSourceImage,
    localSourceImage,
  });

  return {
    activeCanvasEdges,
    imageConnections,
    connectedImageInputItems: orderedConnectedImageInputs.items,
    connectedSourceImages,
    connectedSourceImage,
    hasConnectedSourceImages,
    displayImage,
    hasRunnableImageSource: Boolean(displayImage || imageConnections.length > 0),
  };
}
