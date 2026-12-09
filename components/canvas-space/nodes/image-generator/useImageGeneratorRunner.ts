import { useCallback, useMemo } from "react";
import type { Edge, Node } from "@xyflow/react";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import type { CanvasNodeRunContext } from "@/components/canvas-space/runtime/node-runners";
import {
  createCanvasNodeRunContext,
  runCanvasNode,
} from "@/components/canvas-space/runtime/node-runners";
import type {
  CanvasImageRunInput,
  CanvasRunResult,
} from "@/components/canvas-space/runtime/types";
import type { FrontendModelConfig } from "@/lib/model-config";
import type { CanvasRatioId } from "@/lib/canvas-space/canvas-ratios";
import { getCanvasRatioAspect } from "@/lib/canvas-space/canvas-ratios";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
  CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
  buildCanvasImageFitNodeSize,
} from "@/lib/canvas-space/node-resize";
import {
  buildAutoCanvasImageOutputEdgeData,
  buildStackedCanvasImageOutputPositions,
  getIncompleteCanvasImageOutputCleanup,
  mergeCanvasImageOutputEdgesForRun,
} from "@/lib/canvas-space/image-output-nodes";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";
import {
  buildCanvasFreezePatch,
  collectExistingConnectedInputs,
  collectRunToHereConnectedInputs,
} from "@/lib/canvas-space/run-modes";
import type { ImageGeneratorPromptSource } from "@/components/canvas-space/nodes/image-generator/useImageGeneratorResolvedInputs";

type CanvasFlowNode = Node<Record<string, unknown>>;
type CanvasFlowEdge = Edge<Record<string, unknown>>;

type GeneratedImage = {
  imageUrl: string;
  imageAsset: CanvasImageAssetRef | null;
};

export type ImageGeneratorRunnerInput = {
  id: string;
  model: FrontendModelConfig | null;
  configuredPrompt: string;
  resolvedPrompt: string;
  promptSource: ImageGeneratorPromptSource;
  ratio: CanvasRatioId;
  generationCount: number;
  fieldValues: Record<string, string>;
  isFrozen: boolean;
  getNodes: () => CanvasFlowNode[];
  setNodes: (updater: (nodes: CanvasFlowNode[]) => CanvasFlowNode[]) => void;
  getEdges: () => CanvasFlowEdge[];
  setEdges: (updater: (edges: CanvasFlowEdge[]) => CanvasFlowEdge[]) => void;
  updateNodeData: (nodeId: string, data: Record<string, unknown>) => void;
  runImageModel: (input: CanvasImageRunInput) => Promise<CanvasRunResult>;
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  finishRunPartial: (runId: string, message?: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
  isRunning: boolean;
  onPrimaryImageGenerated?: (
    imageUrl: string,
    imageAsset: CanvasImageAssetRef | null
  ) => void;
  onError?: (message: string) => void;
};

export function getImageGeneratorRunDisabledReason({
  isRunning,
  prompt,
  model,
  promptSource = "local",
}: {
  isRunning: boolean;
  prompt: string;
  model: FrontendModelConfig | null;
  promptSource?: ImageGeneratorPromptSource;
}) {
  if (isRunning) return "Already running";
  if (!model) return "No image model selected";
  if (!prompt.trim()) {
    return promptSource === "upstream"
      ? "Upstream text is empty"
      : "Add a prompt or connect upstream text";
  }
  return null;
}

export function buildImageGeneratorOutputPlaceholders({
  id,
  ratio,
  generationCount,
  nodes,
  timestamp,
}: {
  id: string;
  ratio: CanvasRatioId;
  generationCount: number;
  nodes: CanvasFlowNode[];
  timestamp: number;
}) {
  const aspect = getCanvasRatioAspect(ratio);
  const sourceNode = nodes.find((node) => node.id === id);
  const outputFitSize =
    buildCanvasImageFitNodeSize({
      aspect,
      minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
      maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
    }) ?? {
      width: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE.width,
      height: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE.height,
    };
  const outputPositions = buildStackedCanvasImageOutputPositions({
    anchorNode: {
      position: sourceNode?.position ?? { x: 0, y: 0 },
      width: sourceNode?.width,
      height: sourceNode?.height,
      measured: sourceNode?.measured,
    },
    anchorType: sourceNode?.type ?? "image",
    outputSizes: Array.from({ length: generationCount }, () => outputFitSize),
  });
  const newNodes = outputPositions.map((position, index) => ({
    id: `imageFrame-${timestamp}-${index}`,
    type: "imageFrame",
    position,
    data: {
      label: `Gen #${index + 1}`,
      imageSrc: null,
      aspect,
      ...outputFitSize,
      sizeMode: "auto",
    },
  }));
  const newEdges = newNodes.map((node) => ({
    id: `e-${id}-${node.id}`,
    source: id,
    target: node.id,
    sourceHandle: "img-out",
    targetHandle: "img-in",
    type: "custom",
    data: buildAutoCanvasImageOutputEdgeData(true),
  }));

  return {
    aspect,
    newNodes,
    newEdges,
  };
}

export async function executeImageGeneratorRun({
  id,
  model,
  prompt,
  promptSource,
  ratio,
  generationCount,
  fieldValues,
  isRunning,
  getNodes,
  setNodes,
  setEdges,
  updateNodeData,
  runImageModel,
  startRun,
  finishRun,
  finishRunPartial,
  failRun,
  isLatestRun,
  onPrimaryImageGenerated,
  onError,
}: Omit<
  ImageGeneratorRunnerInput,
  "configuredPrompt" | "resolvedPrompt" | "getEdges" | "isFrozen"
> & {
  prompt: string;
  promptSource: ImageGeneratorPromptSource;
}) {
  const reason = getImageGeneratorRunDisabledReason({
    isRunning,
    prompt,
    promptSource,
    model,
  });

  if (reason) {
    return null;
  }

  if (!model) {
    return null;
  }

  const run = startRun();
  const currentNodes = getNodes();
  const { newNodes, newEdges } = buildImageGeneratorOutputPlaceholders({
    id,
    ratio,
    generationCount,
    nodes: currentNodes,
    timestamp: Date.now(),
  });
  const newEdgeIds = new Set(newEdges.map((edge) => edge.id));
  const completedNodeIds = new Set<string>();
  const generatedImages: GeneratedImage[] = [];
  let insertedOutputs = false;
  let failureMessage: string | null = null;

  try {
    updateNodeData(id, { errorMessage: null });
    setNodes((nodes) => [...nodes, ...newNodes]);
    setEdges((edges) =>
      mergeCanvasImageOutputEdgesForRun({
        existingEdges: edges,
        nodes: currentNodes,
        sourceNodeId: id,
        newEdges,
      })
    );
    insertedOutputs = true;

    for (const [index, node] of newNodes.entries()) {
      try {
        const result = await runImageModel({
          nodeId: id,
          capability: "image_generate",
          model,
          prompt,
          ratio,
          fieldValues,
          signal: run.signal,
          runId: run.runId,
          clientRequestId: `canvas:${id}:${run.runId}:${index}`,
        });

        if (!isLatestRun(run.runId) || run.signal.aborted) {
          return generatedImages[0]?.imageUrl ?? null;
        }

        if (result.kind !== "image") {
          throw new Error("Image generation did not return an image.");
        }

        const imageAsset = result.imageAsset ?? null;
        const generated = {
          imageUrl: result.imageUrl,
          imageAsset,
        };
        generatedImages.push(generated);
        completedNodeIds.add(node.id);
        updateNodeData(node.id, {
          imageSrc: result.imageUrl,
          image: result.imageUrl,
          preview: result.imageUrl,
          imageAsset,
        });

        if (generatedImages.length === 1) {
          onPrimaryImageGenerated?.(result.imageUrl, imageAsset);
          updateNodeData(id, {
            image: result.imageUrl,
            imageAsset,
            errorMessage: null,
          });
        }
      } catch (error) {
        if (!isLatestRun(run.runId) || run.signal.aborted) {
          return generatedImages[0]?.imageUrl ?? null;
        }

        failureMessage =
          error instanceof Error ? error.message : "Image generation failed";
        break;
      }
    }

    const firstImage = generatedImages[0] ?? null;
    const hasFailures = generatedImages.length < newNodes.length;

    if (hasFailures) {
      const message = firstImage
        ? failureMessage
          ? `Some generations failed: ${failureMessage}`
          : "Some generations failed."
        : failureMessage ?? "Image generation failed.";

      updateNodeData(id, { errorMessage: message });

      if (firstImage) {
        finishRunPartial(run.runId, message);
        return firstImage.imageUrl;
      }

      failRun(run.runId, message);
      onError?.(message);
      return null;
    }

    finishRun(run.runId);
    return firstImage?.imageUrl ?? null;
  } finally {
    if (insertedOutputs) {
      const { incompleteNodeIds, incompleteEdgeIds } =
        getIncompleteCanvasImageOutputCleanup({
          newNodes,
          newEdges,
          completedNodeIds,
        });

      if (incompleteNodeIds.size > 0) {
        setNodes((nodes) =>
          nodes.filter((node) => !incompleteNodeIds.has(node.id))
        );
      }

      setEdges((edges) =>
        edges
          .filter((edge) => !incompleteEdgeIds.has(edge.id))
          .map((edge) =>
            newEdgeIds.has(edge.id)
              ? { ...edge, data: { ...edge.data, isRunning: false } }
              : edge
          )
      );
    }
  }
}

export async function executeImageGeneratorCurrentRun({
  id,
  model,
  configuredPrompt,
  ratio,
  generationCount,
  fieldValues,
  isFrozen,
  getNodes,
  getEdges,
  setNodes,
  setEdges,
  updateNodeData,
  runImageModel,
  startRun,
  finishRun,
  finishRunPartial,
  failRun,
  isLatestRun,
  isRunning,
  onPrimaryImageGenerated,
  onError,
}: ImageGeneratorRunnerInput) {
  const edges = getActiveCanvasEdges(getEdges()).filter(
    (edge) => edge.target === id && edge.targetHandle === "text-in"
  );
  const existingInputs = collectExistingConnectedInputs({
    targetNodeId: id,
    nodes: getNodes(),
    edges,
  });
  const hasCurrentUpstreamText = edges.length > 0;
  const prompt =
    existingInputs.textInputs.length > 0
      ? existingInputs.textInputs.join("\n\n")
      : hasCurrentUpstreamText
        ? ""
        : configuredPrompt;
  const promptSource: ImageGeneratorPromptSource = hasCurrentUpstreamText
    ? "upstream"
    : "local";
  const generated = await executeImageGeneratorRun({
    id,
    model,
    prompt,
    promptSource,
    ratio,
    generationCount,
    fieldValues,
    isRunning,
    getNodes,
    setNodes,
    setEdges,
    updateNodeData,
    runImageModel,
    startRun,
    finishRun,
    finishRunPartial,
    failRun,
    isLatestRun,
    onPrimaryImageGenerated,
    onError,
  });

  if (generated && isFrozen) {
    updateNodeData(
      id,
      buildCanvasFreezePatch({
        id,
        type: "image",
        data: {
          image: generated,
        },
      })
    );
  }

  return generated;
}

export async function executeImageGeneratorRunToHere({
  id,
  model,
  configuredPrompt,
  ratio,
  generationCount,
  fieldValues,
  isFrozen,
  getNodes,
  getEdges,
  setNodes,
  setEdges,
  updateNodeData,
  runImageModel,
  startRun,
  finishRun,
  finishRunPartial,
  failRun,
  isLatestRun,
  isRunning,
  onPrimaryImageGenerated,
  onError,
  runSourceNode,
}: ImageGeneratorRunnerInput & {
  runSourceNode: (sourceNodeId: string) => Promise<string | null | undefined>;
}) {
  const edges = getActiveCanvasEdges(getEdges()).filter(
    (edge) => edge.target === id && edge.targetHandle === "text-in"
  );
  const connectedInputs = await collectRunToHereConnectedInputs({
    targetNodeId: id,
    nodes: getNodes(),
    edges,
    runSourceNode: (sourceNodeId) => runSourceNode(sourceNodeId),
  });

  if (connectedInputs.missingSourceEdges.length > 0) {
    return null;
  }

  const prompt =
    connectedInputs.textInputs.length > 0
      ? connectedInputs.textInputs.join("\n\n")
      : configuredPrompt;

  if (connectedInputs.sourceEdges.length > 0) {
    const sourceEdgeIds = new Set(
      connectedInputs.sourceEdges.map((edge) => edge.id)
    );
    setEdges((currentEdges) =>
      currentEdges.map((edge) =>
        sourceEdgeIds.has(edge.id)
          ? { ...edge, data: { ...edge.data, isRunning: true } }
          : edge
      )
    );
  }

  try {
    const generated = await executeImageGeneratorRun({
      id,
      model,
      prompt,
      promptSource: connectedInputs.sourceEdges.length > 0 ? "upstream" : "local",
      ratio,
      generationCount,
      fieldValues,
      isRunning,
      getNodes,
      setNodes,
      setEdges,
      updateNodeData,
      runImageModel,
      startRun,
      finishRun,
      finishRunPartial,
      failRun,
      isLatestRun,
      onPrimaryImageGenerated,
      onError,
    });
    if (generated && isFrozen) {
      updateNodeData(
        id,
        buildCanvasFreezePatch({
          id,
          type: "image",
          data: {
            image: generated,
          },
        })
      );
    }
    return generated;
  } finally {
    if (connectedInputs.sourceEdges.length > 0) {
      const sourceEdgeIds = new Set(
        connectedInputs.sourceEdges.map((edge) => edge.id)
      );
      setEdges((currentEdges) =>
        currentEdges.map((edge) =>
          sourceEdgeIds.has(edge.id)
            ? { ...edge, data: { ...edge.data, isRunning: false } }
            : edge
        )
      );
    }
  }
}

export function useImageGeneratorRunner({
  id,
  model,
  configuredPrompt,
  resolvedPrompt,
  promptSource,
  ratio,
  generationCount,
  fieldValues,
  isFrozen,
  getNodes,
  setNodes,
  getEdges,
  setEdges,
  updateNodeData,
  runImageModel,
  startRun,
  finishRun,
  finishRunPartial,
  failRun,
  isLatestRun,
  isRunning,
  onPrimaryImageGenerated,
  onError,
}: ImageGeneratorRunnerInput) {
  const disabledReason = useMemo(
    () =>
      getImageGeneratorRunDisabledReason({
        isRunning,
          prompt: resolvedPrompt,
          promptSource,
          model,
        }),
    [isRunning, model, promptSource, resolvedPrompt]
  );

  const setSourceEdgesRunning = useCallback(
    (sourceEdges: readonly CanvasFlowEdge[], running: boolean) => {
      const sourceEdgeIds = new Set(sourceEdges.map((edge) => edge.id));
      setEdges((edges) =>
        edges.map((edge) =>
          sourceEdgeIds.has(edge.id)
            ? { ...edge, data: { ...edge.data, isRunning: running } }
            : edge
        )
      );
    },
    [setEdges]
  );

  const generate = useCallback(
    async (prompt: string): Promise<string | null> => {
      return executeImageGeneratorRun({
        id,
        model,
        prompt,
        promptSource,
        ratio,
        generationCount,
        fieldValues,
        isRunning,
        getNodes,
        setNodes,
        setEdges,
        updateNodeData,
        runImageModel,
        startRun,
        finishRun,
        finishRunPartial,
        failRun,
        isLatestRun,
        onPrimaryImageGenerated,
        onError,
      });
    },
    [
      fieldValues,
      failRun,
      finishRun,
      finishRunPartial,
      generationCount,
      getNodes,
      id,
      isLatestRun,
      isRunning,
      model,
      onError,
      onPrimaryImageGenerated,
      promptSource,
      ratio,
      runImageModel,
      setEdges,
      setNodes,
      startRun,
      updateNodeData,
    ]
  );

  const runCurrent = useCallback(async () => {
    return await executeImageGeneratorCurrentRun({
      id,
      model,
      configuredPrompt,
      resolvedPrompt,
      promptSource,
      ratio,
      generationCount,
      fieldValues,
      isFrozen,
      getNodes,
      setNodes,
      getEdges,
      setEdges,
      updateNodeData,
      runImageModel,
      startRun,
      finishRun,
      finishRunPartial,
      failRun,
      isLatestRun,
      isRunning,
      onPrimaryImageGenerated,
      onError,
    });
  }, [
    configuredPrompt,
    failRun,
    fieldValues,
    finishRun,
    finishRunPartial,
    generationCount,
    getEdges,
    getNodes,
    id,
    isFrozen,
    isLatestRun,
    isRunning,
    model,
    onError,
    onPrimaryImageGenerated,
    promptSource,
    ratio,
    resolvedPrompt,
    runImageModel,
    setEdges,
    setNodes,
    startRun,
    updateNodeData,
  ]);

  const runToHere = useCallback(
    async (context?: CanvasNodeRunContext) => {
      const executionContext =
        context ?? createCanvasNodeRunContext(id, "to-node");
      return await executeImageGeneratorRunToHere({
        id,
        model,
        configuredPrompt,
        resolvedPrompt,
        promptSource,
        ratio,
        generationCount,
        fieldValues,
        isFrozen,
        getNodes,
        setNodes,
        getEdges,
        setEdges,
        updateNodeData,
        runImageModel,
        startRun,
        finishRun,
        finishRunPartial,
        failRun,
        isLatestRun,
        isRunning,
        onPrimaryImageGenerated,
        onError,
        runSourceNode: (sourceNodeId) =>
          runCanvasNode(sourceNodeId, executionContext),
      });
    },
    [
      configuredPrompt,
      failRun,
      fieldValues,
      finishRun,
      finishRunPartial,
      generationCount,
      getEdges,
      getNodes,
      id,
      isFrozen,
      isLatestRun,
      isRunning,
      model,
      onError,
      onPrimaryImageGenerated,
      promptSource,
      ratio,
      resolvedPrompt,
      runImageModel,
      setEdges,
      setNodes,
      startRun,
      updateNodeData,
    ]
  );

  return {
    generate,
    runCurrent,
    runToHere,
    disabledReason,
    canRun: disabledReason === null,
  };
}
