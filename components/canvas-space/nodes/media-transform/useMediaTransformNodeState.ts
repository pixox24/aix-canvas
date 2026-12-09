"use client";

import { useEffect, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import type { FrontendModelConfig } from "@/lib/model-config";

export type MediaTransformBaseNodeData = {
  modelId?: string;
  localImage?: string | null;
  sourceImage?: string | null;
};

export function resolveInitialMediaTransformLocalImage(
  nodeData: MediaTransformBaseNodeData
) {
  return nodeData.localImage ?? nodeData.sourceImage ?? null;
}

export function buildMediaTransformClearLocalImagePatch() {
  return {
    localImage: null,
    localImageMimeType: null,
    localImageBytes: null,
    sourceImage: null,
    sourceImages: [] as string[],
    imageSrc: null,
    preview: null,
    image: null,
    imageAsset: null,
    errorMessage: null,
  };
}

export function buildMediaTransformUploadedLocalImagePatch(
  dataUrl: string,
  file: Pick<File, "type" | "size">
) {
  return {
    localImage: dataUrl,
    localImageMimeType: file.type,
    localImageBytes: file.size,
    sourceImage: dataUrl,
    sourceImages: [dataUrl],
    imageSrc: dataUrl,
    preview: null,
    image: null,
    imageAsset: null,
    errorMessage: null,
  };
}

export function useMediaTransformNodeState({
  id,
  nodeData,
  models,
  defaultModelId,
  cancelActiveRun,
}: {
  id: string;
  nodeData: MediaTransformBaseNodeData;
  models: readonly FrontendModelConfig[];
  defaultModelId: string;
  cancelActiveRun: () => void;
  setNodes?: (updater: (nodes: Node[]) => Node[]) => void;
  setEdges?: (updater: (edges: Edge[]) => Edge[]) => void;
}) {
  const [selectedModelId, setSelectedModelId] = useState(
    nodeData.modelId || defaultModelId
  );
  const [localImage, setLocalImage] = useState<string | null>(
    resolveInitialMediaTransformLocalImage(nodeData)
  );

  const selectedModel =
    models.find((model) => model.id === selectedModelId) ?? models[0] ?? null;

  useEffect(() => {
    if (nodeData.modelId && nodeData.modelId !== selectedModelId) {
      setSelectedModelId(nodeData.modelId);
    }
  }, [nodeData.modelId, selectedModelId]);

  useEffect(() => {
    if (!selectedModelId && defaultModelId) {
      setSelectedModelId(defaultModelId);
    }
  }, [defaultModelId, selectedModelId]);

  useEffect(() => {
    const nextLocalImage = resolveInitialMediaTransformLocalImage(nodeData);
    if (nextLocalImage && nextLocalImage !== localImage) {
      setLocalImage(nextLocalImage);
    }
  }, [localImage, nodeData]);

  const handleDelete = useCanvasNodeDelete(id, {
    onBeforeDelete: cancelActiveRun,
  });

  return {
    selectedModelId,
    setSelectedModelId,
    selectedModel,
    localImage,
    setLocalImage,
    handleDelete,
  };
}
