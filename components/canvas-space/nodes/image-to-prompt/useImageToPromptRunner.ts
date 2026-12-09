"use client";

import { useCallback, useMemo } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import type { CanvasAIModelOption } from "@/lib/canvas-space/ai-model-options";
import {
  createCanvasNodeRunContext,
  runCanvasNode,
} from "@/components/canvas-space/runtime/node-runners";
import type { CanvasNodeRunContext } from "@/components/canvas-space/runtime/node-runners";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";
import {
  collectExistingConnectedInputs,
  collectRunToHereConnectedInputs,
  resolveOrderedCanvasImageInputs,
} from "@/lib/canvas-space/run-modes";
import {
  getImageToPromptRunBlockReason,
  type ImageToPromptInstructionMode,
} from "@/lib/canvas-space/image-to-prompt-instruction";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";

type ImageToPromptRunImageInput = {
  image: string;
  imageAsset?: CanvasImageAssetRef | null;
};

export function resolveImageToPromptCurrentImage({
  connectedImageInputs,
  localSourceImage,
}: {
  connectedImageInputs: readonly string[];
  localSourceImage: string | null;
}) {
  return connectedImageInputs[0] ?? localSourceImage ?? null;
}

function resolveImageToPromptCurrentImageInput({
  connectedImageInputs,
  localSourceImage,
}: {
  connectedImageInputs: readonly ImageToPromptRunImageInput[];
  localSourceImage: string | null;
}): ImageToPromptRunImageInput | null {
  return connectedImageInputs[0] ?? (localSourceImage ? { image: localSourceImage } : null);
}

function buildImageToPromptRunInput({
  finalImage,
  currentImageInput,
  instructionPrompt,
  modelKey,
}: {
  finalImage: string;
  currentImageInput: ImageToPromptRunImageInput | null;
  instructionPrompt: string;
  modelKey: string;
}) {
  return {
    image: finalImage,
    ...(currentImageInput?.image === finalImage && currentImageInput.imageAsset
      ? { imageAsset: currentImageInput.imageAsset }
      : {}),
    instructionPrompt,
    modelKey,
  };
}

export function getImageToPromptBodyRunDisabledReason({
  isRunning,
  hasRunnableImageSource,
  hasModel,
}: {
  isRunning: boolean;
  hasRunnableImageSource: boolean;
  hasModel: boolean;
}) {
  if (isRunning) return "Already running";

  return getImageToPromptRunBlockReason({
    image: hasRunnableImageSource ? "__upstream_or_display_image__" : null,
    hasModel,
  });
}

export async function executeImageToPromptCurrentRun({
  nodeId,
  localSourceImage,
  displayImage,
  instructionMode,
  customPrompt,
  activeInstruction,
  selectedModel,
  isRunning,
  isFrozen,
  runImageToPrompt,
  onGenerated,
  updateNodeData,
  getEdges,
  getNodes,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  localSourceImage: string | null;
  displayImage: string | null;
  instructionMode: ImageToPromptInstructionMode;
  customPrompt: string;
  activeInstruction: string;
  selectedModel: CanvasAIModelOption | null;
  isRunning: boolean;
  isFrozen: boolean;
  runImageToPrompt: (input: {
    image: string;
    imageAsset?: CanvasImageAssetRef | null;
    instructionPrompt: string;
    modelKey?: string;
  }) => Promise<string | null>;
  onGenerated: (result: string) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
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
  const connectedImageInputs =
    orderedImageInputs.items.length > 0
      ? orderedImageInputs.items.map((item) => ({
          image: item.imageSrc,
          imageAsset: item.imageAsset,
        }))
      : existingInputs.imageInputs.map((image) => ({ image }));
  const currentImageInput = resolveImageToPromptCurrentImageInput({
    connectedImageInputs,
    localSourceImage,
  });
  const runDisabledReason = getImageToPromptRunBlockReason({
    image: currentImageInput?.image ?? null,
    hasModel: Boolean(selectedModel),
  });

  if (runDisabledReason) {
    onError(runDisabledReason);
    return null;
  }

  const finalImage = currentImageInput?.image ?? displayImage;
  if (!selectedModel || typeof finalImage !== "string") {
    return null;
  }

  const result = await runImageToPrompt(
    buildImageToPromptRunInput({
      finalImage,
      currentImageInput,
      instructionPrompt: activeInstruction,
      modelKey: selectedModel.modelKey,
    })
  );

  if (!result) {
    return null;
  }

  onGenerated(result);
  updateNodeData(nodeId, {
    text: result,
    instructionMode,
    customPrompt,
    modelKey: selectedModel.modelKey,
  });

  if (isFrozen) {
    updateNodeData(nodeId, {
      frozenOutput: result,
      frozenOutputKind: "text",
    });
  }

  return result;
}

export async function executeImageToPromptRunToHere({
  nodeId,
  localSourceImage,
  displayImage,
  instructionMode,
  customPrompt,
  activeInstruction,
  selectedModel,
  isRunning,
  isFrozen,
  runImageToPrompt,
  onGenerated,
  updateNodeData,
  getEdges,
  getNodes,
  setEdges,
  runSourceNode,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  localSourceImage: string | null;
  displayImage: string | null;
  instructionMode: ImageToPromptInstructionMode;
  customPrompt: string;
  activeInstruction: string;
  selectedModel: CanvasAIModelOption | null;
  isRunning: boolean;
  isFrozen: boolean;
  runImageToPrompt: (input: {
    image: string;
    imageAsset?: CanvasImageAssetRef | null;
    instructionPrompt: string;
    modelKey?: string;
  }) => Promise<string | null>;
  onGenerated: (result: string) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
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

    const currentImageInput = resolveImageToPromptCurrentImageInput({
      connectedImageInputs: connectedInputs.imageInputs.map((image) => ({ image })),
      localSourceImage,
    });
    const runDisabledReason = getImageToPromptRunBlockReason({
      image: currentImageInput?.image ?? null,
      hasModel: Boolean(selectedModel),
    });

    if (runDisabledReason) {
      onError(runDisabledReason);
      return null;
    }

    const finalImage = currentImageInput?.image ?? displayImage;
    if (!selectedModel || typeof finalImage !== "string") {
      return null;
    }

    const result = await runImageToPrompt(
      buildImageToPromptRunInput({
        finalImage,
        currentImageInput,
        instructionPrompt: activeInstruction,
        modelKey: selectedModel.modelKey,
      })
    );

    if (!result) {
      return null;
    }

    onGenerated(result);
    updateNodeData(nodeId, {
      text: result,
      instructionMode,
      customPrompt,
      modelKey: selectedModel.modelKey,
    });

    if (isFrozen) {
      updateNodeData(nodeId, {
        frozenOutput: result,
        frozenOutputKind: "text",
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 600));
    return result;
  } catch (error) {
    onError(
      error instanceof Error ? error.message : "Pipeline execution failed"
    );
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

export function useImageToPromptRunner({
  nodeId,
  localSourceImage,
  displayImage,
  instructionMode,
  customPrompt,
  activeInstruction,
  selectedModel,
  hasRunnableImageSource,
  isRunning,
  isFrozen,
  runImageToPrompt,
  onGenerated,
  updateNodeData,
  getEdges,
  getNodes,
  setEdges,
}: {
  nodeId: string;
  localSourceImage: string | null;
  displayImage: string | null;
  instructionMode: ImageToPromptInstructionMode;
  customPrompt: string;
  activeInstruction: string;
  selectedModel: CanvasAIModelOption | null;
  hasRunnableImageSource: boolean;
  isRunning: boolean;
  isFrozen: boolean;
  runImageToPrompt: (input: {
    image: string;
    imageAsset?: CanvasImageAssetRef | null;
    instructionPrompt: string;
    modelKey?: string;
  }) => Promise<string | null>;
  onGenerated: (result: string) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
}) {
  const disabledReason = useMemo(
    () =>
      getImageToPromptBodyRunDisabledReason({
        isRunning,
        hasRunnableImageSource,
        hasModel: Boolean(selectedModel),
      }),
    [hasRunnableImageSource, isRunning, selectedModel]
  );

  const handleGenerate = useCallback(
    async (overrideImage?: string | null) => {
      const finalImage = overrideImage ?? displayImage;
      const blockReason = getImageToPromptRunBlockReason({
        image: finalImage,
        hasModel: Boolean(selectedModel),
      });

      if (blockReason) {
        toast.error(blockReason);
        return null;
      }

      if (!selectedModel || typeof finalImage !== "string") {
        return null;
      }

      const result = await runImageToPrompt({
        image: finalImage,
        instructionPrompt: activeInstruction,
        modelKey: selectedModel.modelKey,
      });

      if (!result) {
        return null;
      }

      onGenerated(result);
      updateNodeData(nodeId, {
        text: result,
        instructionMode,
        customPrompt,
        modelKey: selectedModel.modelKey,
      });
      return result;
    },
    [
      activeInstruction,
      customPrompt,
      displayImage,
      instructionMode,
      nodeId,
      onGenerated,
      runImageToPrompt,
      selectedModel,
      updateNodeData,
    ]
  );

  const handleRunCurrentNode = useCallback(async () => {
    return await executeImageToPromptCurrentRun({
      nodeId,
      localSourceImage,
      displayImage,
      instructionMode,
      customPrompt,
      activeInstruction,
      selectedModel,
      isRunning,
      isFrozen,
      runImageToPrompt,
      onGenerated,
      updateNodeData,
      getEdges,
      getNodes,
    });
  }, [
    activeInstruction,
    customPrompt,
    displayImage,
    getEdges,
    getNodes,
    instructionMode,
    isFrozen,
    isRunning,
    localSourceImage,
    nodeId,
    onGenerated,
    runImageToPrompt,
    selectedModel,
    updateNodeData,
  ]);

  const handleRunToHere = useCallback(
    async (
      context: CanvasNodeRunContext = createCanvasNodeRunContext(
        nodeId,
        "to-node"
      )
    ) => {
      const executionContext = context;
      return await executeImageToPromptRunToHere({
        nodeId,
        localSourceImage,
        displayImage,
        instructionMode,
        customPrompt,
        activeInstruction,
        selectedModel,
        isRunning,
        isFrozen,
        runImageToPrompt,
        onGenerated,
        updateNodeData,
        getEdges,
        getNodes,
        setEdges,
        runSourceNode: (sourceNodeId) =>
          runCanvasNode(sourceNodeId, executionContext),
      });
    },
    [
      activeInstruction,
      customPrompt,
      displayImage,
      getEdges,
      getNodes,
      instructionMode,
      isFrozen,
      isRunning,
      localSourceImage,
      nodeId,
      onGenerated,
      runImageToPrompt,
      selectedModel,
      setEdges,
      updateNodeData,
    ]
  );

  return {
    canRun: disabledReason === null,
    disabledReason,
    handleGenerate,
    handleRunCurrentNode,
    handleRunToHere,
  };
}
