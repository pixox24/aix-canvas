"use client";

import { useCallback } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import {
  createCanvasNodeRunContext,
  runCanvasNode,
} from "@/components/canvas-space/runtime/node-runners";
import type { CanvasNodeRunContext } from "@/components/canvas-space/runtime/node-runners";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  buildImageFrameOutputNodeForCanvasImage,
  getOutgoingCanvasImageEdges,
} from "@/lib/canvas-space/image-output-nodes";
import {
  collectExistingConnectedInputs,
  collectRunToHereConnectedInputs,
  resolveOrderedCanvasImageInputs,
} from "@/lib/canvas-space/run-modes";
import type { FrontendModelConfig } from "@/lib/model-config";

type GeneratedImageResult = {
  imageUrl: string;
  imageAsset: CanvasImageAssetRef | null;
};

const IMAGE_EDIT_MISSING_PROMPT_MESSAGE =
  "Add a prompt or connect an upstream text output.";
const IMAGE_EDIT_UPSTREAM_PROMPT_EMPTY_MESSAGE = "Upstream text is empty";
const IMAGE_EDIT_MISSING_SOURCE_MESSAGE =
  "Add an image or connect an upstream image output.";
const IMAGE_EDIT_MISSING_MODEL_MESSAGE = "No image model selected";
const IMAGE_EDIT_NO_RESULT_MESSAGE = "生成失败，请稍后重试。";

type ImageEditRunImageModel = (input: {
  capability: "image_edit";
  model: FrontendModelConfig;
  prompt: string;
  ratio: string;
  fieldValues: Record<string, string>;
  sourceImage: string;
  sourceImages: string[];
}) => Promise<{ imageUrl: string; imageAsset?: CanvasImageAssetRef | null } | null>;

export function resolveImageEditCurrentPrompt({
  hasUpstreamText,
  connectedTextInputs,
  localPrompt,
}: {
  hasUpstreamText: boolean;
  connectedTextInputs: readonly string[];
  localPrompt: string;
}) {
  if (connectedTextInputs.length > 0) {
    return connectedTextInputs.join("\n\n");
  }

  return hasUpstreamText ? "" : localPrompt;
}

export function getImageEditRunDisabledReason({
  isRunning,
  prompt,
  hasUpstreamText = false,
  hasSourceImage,
  model,
}: {
  isRunning: boolean;
  prompt: string;
  hasUpstreamText?: boolean;
  hasSourceImage: boolean;
  model: FrontendModelConfig | null;
}) {
  if (isRunning) return "Already running";
  if (!model) return IMAGE_EDIT_MISSING_MODEL_MESSAGE;
  if (!prompt.trim()) {
    return hasUpstreamText
      ? IMAGE_EDIT_UPSTREAM_PROMPT_EMPTY_MESSAGE
      : IMAGE_EDIT_MISSING_PROMPT_MESSAGE;
  }
  if (!hasSourceImage) {
    return IMAGE_EDIT_MISSING_SOURCE_MESSAGE;
  }
  return null;
}

const NON_IMAGE_DISPLAY_DOWNSTREAM_TYPES = new Set([
  "imageEdit",
  "imageTools",
  "imageUpscale",
  "backgroundRemoval",
  "imageToPrompt",
  "imageGenerator",
  "promptGenerator",
  "text",
]);

export function executeImageEditSyncResult({
  nodeId,
  imageUrl,
  imageAsset,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
  updateNodeData,
}: {
  nodeId: string;
  imageUrl: string;
  imageAsset: CanvasImageAssetRef | null;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
}) {
  const outgoingImageEdges = getOutgoingCanvasImageEdges(
    getActiveCanvasEdges(getEdges()),
    nodeId
  );

  if (outgoingImageEdges.length > 0) {
    const nodesById = new Map(getNodes().map((node) => [node.id, node]));
    for (const outEdge of outgoingImageEdges) {
      const targetNode = nodesById.get(outEdge.target);
      if (
        targetNode?.type &&
        NON_IMAGE_DISPLAY_DOWNSTREAM_TYPES.has(targetNode.type)
      ) {
        continue;
      }
      updateNodeData(outEdge.target, {
        imageSrc: imageUrl,
        image: imageUrl,
        preview: imageUrl,
        imageAsset,
      });
    }
    return;
  }

  const sourceNode = getNodes().find((node) => node.id === nodeId);
  const output = buildImageFrameOutputNodeForCanvasImage({
    sourceNodeId: nodeId,
    sourceNodeType: sourceNode?.type ?? "imageEdit",
    sourcePosition: sourceNode?.position ?? { x: 0, y: 0 },
    imageUrl,
    imageAsset,
    label: "Edited Image",
    timestamp: Date.now(),
  });

  setNodes((nodes) => [...nodes, output.node]);
  setEdges((edges) => [...edges, output.edge]);
}

export async function executeImageEditCurrentRun({
  nodeId,
  prompt,
  activeSourceImages,
  selectedModel,
  selectedRatioId,
  fieldValues,
  isFrozen,
  isRunning,
  wasCancelled,
  runImageModel,
  updateNodeData,
  setGeneratedImage,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  prompt: string;
  activeSourceImages: readonly string[];
  selectedModel: FrontendModelConfig | null;
  selectedRatioId: string;
  fieldValues: Record<string, string>;
  isFrozen: boolean;
  isRunning: boolean;
  wasCancelled?: () => boolean;
  runImageModel: ImageEditRunImageModel;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  setGeneratedImage: (image: string | null) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  onError?: (message: string) => void;
}) {
  const edges = getActiveCanvasEdges(getEdges());
  const nodes = getNodes();
  const existingInputs = collectExistingConnectedInputs({
    targetNodeId: nodeId,
    nodes,
    edges,
  });
  const orderedImageInputs = resolveOrderedCanvasImageInputs({
    targetNodeId: nodeId,
    nodes,
    edges,
  });
  const hasCurrentUpstreamText = existingInputs.sourceEdges.some(
    (edge) => edge.targetHandle === "text-in"
  );
  const currentPrompt = resolveImageEditCurrentPrompt({
    hasUpstreamText: hasCurrentUpstreamText,
    connectedTextInputs: existingInputs.textInputs,
    localPrompt: prompt,
  });
  const currentSourceImages =
    orderedImageInputs.imageInputs.length > 0
      ? orderedImageInputs.imageInputs
      : [...activeSourceImages];
  const currentSourceImage = currentSourceImages[0] ?? null;
  const runDisabledReason = getImageEditRunDisabledReason({
    isRunning,
    prompt: currentPrompt,
    hasUpstreamText: hasCurrentUpstreamText,
    hasSourceImage: Boolean(currentSourceImage),
    model: selectedModel,
  });

  if (runDisabledReason) {
    onError(runDisabledReason);
    return null;
  }

  if (!selectedModel || !currentSourceImage || !currentPrompt.trim()) {
    return null;
  }

  try {
    updateNodeData(nodeId, { errorMessage: null });
    const result = await runImageModel({
      capability: "image_edit",
      model: selectedModel,
      prompt: currentPrompt,
      ratio: selectedRatioId,
      fieldValues,
      sourceImage: currentSourceImage,
      sourceImages: [...currentSourceImages],
    });
    if (!result) {
      if (wasCancelled?.()) {
        return null;
      }
      updateNodeData(nodeId, { errorMessage: IMAGE_EDIT_NO_RESULT_MESSAGE });
      onError(IMAGE_EDIT_NO_RESULT_MESSAGE);
      return null;
    }

    const resultImageAsset = result.imageAsset ?? null;
    setGeneratedImage(result.imageUrl);
    updateNodeData(nodeId, {
      image: result.imageUrl,
      preview: result.imageUrl,
      imageSrc: result.imageUrl,
      imageAsset: resultImageAsset,
      errorMessage: null,
    });

    if (isFrozen) {
      updateNodeData(nodeId, {
        frozenOutput: result.imageUrl,
        frozenOutputKind: "image",
      });
    }

    executeImageEditSyncResult({
      nodeId,
      imageUrl: result.imageUrl,
      imageAsset: resultImageAsset,
      getEdges,
      getNodes,
      setEdges,
      setNodes,
      updateNodeData,
    });

    return result.imageUrl;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Image edit failed";
    updateNodeData(nodeId, { errorMessage: message });
    onError(message);
    return null;
  }
}

export async function executeImageEditRunToHere({
  nodeId,
  prompt,
  hasUpstreamText,
  activeSourceImages,
  selectedModel,
  selectedRatioId,
  fieldValues,
  isFrozen,
  isRunning,
  wasCancelled,
  runImageModel,
  updateNodeData,
  setGeneratedImage,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
  runSourceNode,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  prompt: string;
  hasUpstreamText: boolean;
  activeSourceImages: readonly string[];
  selectedModel: FrontendModelConfig | null;
  selectedRatioId: string;
  fieldValues: Record<string, string>;
  isFrozen: boolean;
  isRunning: boolean;
  wasCancelled?: () => boolean;
  runImageModel: ImageEditRunImageModel;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  setGeneratedImage: (image: string | null) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  runSourceNode: (sourceNodeId: string) => Promise<string | null | undefined>;
  onError?: (message: string) => void;
}) {
  let sourceEdges: { id: string }[] = [];
  let didMarkEdgesRunning = false;

  try {
    const edges = getActiveCanvasEdges(getEdges());
    const connectedInputs = await collectRunToHereConnectedInputs({
      targetNodeId: nodeId,
      nodes: getNodes(),
      edges,
      runSourceNode: (sourceNodeId) => runSourceNode(sourceNodeId),
    });
    sourceEdges = connectedInputs.sourceEdges;

    if (connectedInputs.missingSourceEdges.length > 0) {
      return null;
    }

    if (sourceEdges.length > 0) {
      setEdges((edgesSnapshot) =>
        edgesSnapshot.map((edge) =>
          sourceEdges.some((sourceEdge) => sourceEdge.id === edge.id)
            ? { ...edge, data: { ...edge.data, isRunning: true } }
            : edge
        )
      );
      didMarkEdgesRunning = true;
    }

    const currentPrompt = resolveImageEditCurrentPrompt({
      hasUpstreamText,
      connectedTextInputs: connectedInputs.textInputs,
      localPrompt: prompt,
    });
    const currentSourceImages =
      connectedInputs.imageInputs.length > 0
        ? connectedInputs.imageInputs
        : [...activeSourceImages];
    const currentSourceImage = currentSourceImages[0] ?? null;
    const runDisabledReason = getImageEditRunDisabledReason({
      isRunning,
      prompt: currentPrompt,
      hasUpstreamText,
      hasSourceImage: currentSourceImages.length > 0,
      model: selectedModel,
    });

    if (runDisabledReason) {
      onError(runDisabledReason);
      return null;
    }

    if (!selectedModel || !currentSourceImage || !currentPrompt.trim()) {
      return null;
    }

    updateNodeData(nodeId, { errorMessage: null });
    const result = await runImageModel({
      capability: "image_edit",
      model: selectedModel,
      prompt: currentPrompt,
      ratio: selectedRatioId,
      fieldValues,
      sourceImage: currentSourceImage,
      sourceImages: [...currentSourceImages],
    });
    if (!result) {
      if (wasCancelled?.()) {
        return null;
      }
      updateNodeData(nodeId, { errorMessage: IMAGE_EDIT_NO_RESULT_MESSAGE });
      onError(IMAGE_EDIT_NO_RESULT_MESSAGE);
      return null;
    }

    const resultImageAsset = result.imageAsset ?? null;
    setGeneratedImage(result.imageUrl);
    updateNodeData(nodeId, {
      image: result.imageUrl,
      preview: result.imageUrl,
      imageSrc: result.imageUrl,
      imageAsset: resultImageAsset,
      errorMessage: null,
    });

    if (isFrozen) {
      updateNodeData(nodeId, {
        frozenOutput: result.imageUrl,
        frozenOutputKind: "image",
      });
    }

    executeImageEditSyncResult({
      nodeId,
      imageUrl: result.imageUrl,
      imageAsset: resultImageAsset,
      getEdges,
      getNodes,
      setEdges,
      setNodes,
      updateNodeData,
    });

    return result.imageUrl;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Pipeline execution failed";
    onError(message);
    return null;
  } finally {
    if (didMarkEdgesRunning) {
      setEdges((edgesSnapshot) =>
        edgesSnapshot.map((edge) =>
          sourceEdges.some((sourceEdge) => sourceEdge.id === edge.id)
            ? { ...edge, data: { ...edge.data, isRunning: false } }
            : edge
        )
      );
    }
  }
}

export function useImageEditRunner({
  nodeId,
  prompt,
  hasUpstreamText,
  activeSourceImages,
  selectedModel,
  selectedRatioId,
  fieldValues,
  isFrozen,
  isRunning,
  wasCancelled,
  runImageModel,
  updateNodeData,
  setGeneratedImage,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
}: {
  nodeId: string;
  prompt: string;
  hasUpstreamText: boolean;
  activeSourceImages: readonly string[];
  selectedModel: FrontendModelConfig | null;
  selectedRatioId: string;
  fieldValues: Record<string, string>;
  isFrozen: boolean;
  isRunning: boolean;
  wasCancelled?: () => boolean;
  runImageModel: ImageEditRunImageModel;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  setGeneratedImage: (image: string | null) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
}) {
  const syncGeneratedImageToDownstream = useCallback(
    (imageUrl: string, imageAsset: CanvasImageAssetRef | null) => {
      executeImageEditSyncResult({
        nodeId,
        imageUrl,
        imageAsset,
        getEdges,
        getNodes,
        setEdges,
        setNodes,
        updateNodeData,
      });
    },
    [getEdges, getNodes, nodeId, setEdges, setNodes, updateNodeData]
  );

  const finishImageEditRun = useCallback(
    (result: GeneratedImageResult | null) => {
      if (!result) return null;

      if (isFrozen) {
        updateNodeData(nodeId, {
          frozenOutput: result.imageUrl,
          frozenOutputKind: "image",
        });
      }

      syncGeneratedImageToDownstream(result.imageUrl, result.imageAsset);
      return result.imageUrl;
    },
    [isFrozen, nodeId, syncGeneratedImageToDownstream, updateNodeData]
  );

  const handleGenerate = useCallback(
    async (
      overridePrompt?: string,
      overrideImages?: readonly string[] | null
    ): Promise<string | null> => {
      const finalPrompt = overridePrompt ?? prompt;
      const finalImages =
        overrideImages && overrideImages.length > 0
          ? [...overrideImages]
          : [...activeSourceImages];
      const finalImage = finalImages[0] ?? null;
      if (!finalPrompt.trim() || !finalImage) return null;
      if (!selectedModel) {
        toast.error(IMAGE_EDIT_MISSING_MODEL_MESSAGE);
        return null;
      }

      try {
        updateNodeData(nodeId, { errorMessage: null });
        const result = await runImageModel({
          capability: "image_edit",
          model: selectedModel,
          prompt: finalPrompt,
          ratio: selectedRatioId,
          fieldValues,
          sourceImage: finalImage,
          sourceImages: finalImages,
        });
        if (!result) {
          return null;
        }

        const resultImageAsset = result.imageAsset ?? null;
        setGeneratedImage(result.imageUrl);
        updateNodeData(nodeId, {
          image: result.imageUrl,
          preview: result.imageUrl,
          imageSrc: result.imageUrl,
          imageAsset: resultImageAsset,
          errorMessage: null,
        });

        return finishImageEditRun({
          imageUrl: result.imageUrl,
          imageAsset: resultImageAsset,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Image edit failed";
        updateNodeData(nodeId, { errorMessage: message });
        toast.error(message);
        return null;
      }
    },
    [
      activeSourceImages,
      fieldValues,
      finishImageEditRun,
      nodeId,
      prompt,
      runImageModel,
      selectedModel,
      selectedRatioId,
      setGeneratedImage,
      updateNodeData,
    ]
  );

  const handleRunCurrentNode = useCallback(async () => {
    return await executeImageEditCurrentRun({
      nodeId,
      prompt,
      activeSourceImages,
      selectedModel,
      selectedRatioId,
      fieldValues,
      isFrozen,
      isRunning,
      wasCancelled,
      runImageModel,
      updateNodeData,
      setGeneratedImage,
      getEdges,
      getNodes,
      setEdges,
      setNodes,
    });
  }, [
    activeSourceImages,
    fieldValues,
    getEdges,
    getNodes,
    isFrozen,
    isRunning,
    nodeId,
    prompt,
    runImageModel,
    selectedModel,
    selectedRatioId,
    setEdges,
    setGeneratedImage,
    setNodes,
    updateNodeData,
    wasCancelled,
  ]);

  const handleRunToHere = useCallback(
    async (
      context: CanvasNodeRunContext = createCanvasNodeRunContext(
        nodeId,
        "to-node"
      )
    ) => {
      const executionContext = context;
      return await executeImageEditRunToHere({
        nodeId,
        prompt,
        hasUpstreamText,
        activeSourceImages,
        selectedModel,
        selectedRatioId,
        fieldValues,
        isFrozen,
        isRunning,
        wasCancelled,
        runImageModel,
        updateNodeData,
        setGeneratedImage,
        getEdges,
        getNodes,
        setEdges,
        setNodes,
        runSourceNode: (sourceNodeId) =>
          runCanvasNode(sourceNodeId, executionContext),
      });
    },
    [
      activeSourceImages,
      fieldValues,
      getEdges,
      getNodes,
      hasUpstreamText,
      isFrozen,
      isRunning,
      nodeId,
      prompt,
      runImageModel,
      selectedModel,
      selectedRatioId,
      setEdges,
      setGeneratedImage,
      setNodes,
      updateNodeData,
      wasCancelled,
    ]
  );

  return {
    handleGenerate,
    syncGeneratedImageToDownstream,
    handleRunCurrentNode,
    handleRunToHere,
  };
}
