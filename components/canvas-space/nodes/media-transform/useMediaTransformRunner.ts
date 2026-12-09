"use client";

import { useCallback, useMemo } from "react";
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
} from "@/lib/canvas-space/run-modes";
import { resolveMediaTransformCurrentImage } from "@/components/canvas-space/nodes/media-transform/useMediaTransformResolvedImage";

type MediaTransformResult = {
  imageUrl: string;
  imageAsset: CanvasImageAssetRef | null;
};

export function getMediaTransformRunDisabledReason({
  isRunning,
  hasSourceImage,
  hasModel,
  preflightMessage = null,
  missingSourceMessage,
  missingModelMessage,
}: {
  isRunning: boolean;
  hasSourceImage: boolean;
  hasModel: boolean;
  preflightMessage?: string | null;
  missingSourceMessage: string;
  missingModelMessage: string;
}) {
  if (isRunning) return "Already running";
  if (!hasSourceImage) return missingSourceMessage;
  if (!hasModel) return missingModelMessage;
  if (preflightMessage) return preflightMessage;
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

export function executeMediaTransformSyncResult({
  nodeId,
  imageUrl,
  imageAsset,
  outputLabel,
  fallbackSourceNodeType,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
  updateNodeData,
}: {
  nodeId: string;
  imageUrl: string;
  imageAsset: CanvasImageAssetRef | null;
  outputLabel: string;
  fallbackSourceNodeType: string;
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
    sourceNodeType: sourceNode?.type ?? fallbackSourceNodeType,
    sourcePosition: sourceNode?.position ?? { x: 0, y: 0 },
    imageUrl,
    imageAsset,
    label: outputLabel,
    timestamp: Date.now(),
  });

  setNodes((nodes) => [...nodes, output.node]);
  setEdges((edges) => [...edges, output.edge]);
}

export async function executeMediaTransformCurrentRun({
  localImage,
  connectedImageInput,
  selectedModel,
  isRunning,
  preflightMessage = null,
  runTransform,
  missingSourceMessage,
  missingModelMessage,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  localImage: string | null;
  connectedImageInput: string | null;
  selectedModel: unknown | null;
  isRunning: boolean;
  preflightMessage?: string | null;
  runTransform: (source: string | null) => Promise<MediaTransformResult | null>;
  missingSourceMessage: string;
  missingModelMessage: string;
  onError?: (message: string) => void;
}) {
  const currentImage = resolveMediaTransformCurrentImage({
    connectedImageInput,
    localImage,
  });
  const runDisabledReason = getMediaTransformRunDisabledReason({
    isRunning,
    hasSourceImage: Boolean(currentImage),
    hasModel: Boolean(selectedModel),
    preflightMessage,
    missingSourceMessage,
    missingModelMessage,
  });

  if (runDisabledReason) {
    onError(runDisabledReason);
    return null;
  }

  return await runTransform(currentImage);
}

export async function executeMediaTransformRunToHere({
  nodeId,
  localImage,
  selectedModel,
  isRunning,
  outputLabel,
  fallbackSourceNodeType,
  preflightMessage = null,
  runTransform,
  updateNodeData,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
  missingSourceMessage,
  missingModelMessage,
  runSourceNode,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  localImage: string | null;
  selectedModel: unknown | null;
  isRunning: boolean;
  outputLabel: string;
  fallbackSourceNodeType: string;
  preflightMessage?: string | null;
  runTransform: (source: string | null) => Promise<MediaTransformResult | null>;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  missingSourceMessage: string;
  missingModelMessage: string;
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

    const currentImage = resolveMediaTransformCurrentImage({
      connectedImageInput: connectedInputs.imageInput,
      localImage,
    });
    const runDisabledReason = getMediaTransformRunDisabledReason({
      isRunning,
      hasSourceImage: Boolean(currentImage),
      hasModel: Boolean(selectedModel),
      preflightMessage,
      missingSourceMessage,
      missingModelMessage,
    });

    if (runDisabledReason) {
      onError(runDisabledReason);
      return null;
    }

    const result = await runTransform(currentImage);
    if (!result) {
      return null;
    }

    executeMediaTransformSyncResult({
      nodeId,
      imageUrl: result.imageUrl,
      imageAsset: result.imageAsset,
      outputLabel,
      fallbackSourceNodeType,
      getEdges,
      getNodes,
      setEdges,
      setNodes,
      updateNodeData,
    });

    return result.imageUrl;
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

export function useMediaTransformRunner({
  nodeId,
  localImage,
  connectedImageInput,
  selectedModel,
  isRunning,
  outputLabel,
  fallbackSourceNodeType,
  preflightMessage = null,
  runTransform,
  updateNodeData,
  getEdges,
  getNodes,
  setEdges,
  setNodes,
  missingSourceMessage,
  missingModelMessage,
}: {
  nodeId: string;
  localImage: string | null;
  connectedImageInput: string | null;
  selectedModel: unknown | null;
  isRunning: boolean;
  outputLabel: string;
  fallbackSourceNodeType: string;
  preflightMessage?: string | null;
  runTransform: (source: string | null) => Promise<MediaTransformResult | null>;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  missingSourceMessage: string;
  missingModelMessage: string;
}) {
  const disabledReason = useMemo(
    () =>
      getMediaTransformRunDisabledReason({
        isRunning,
        hasSourceImage: Boolean(
          resolveMediaTransformCurrentImage({
            connectedImageInput,
            localImage,
          })
        ),
        hasModel: Boolean(selectedModel),
        preflightMessage,
        missingSourceMessage,
        missingModelMessage,
      }),
    [
      connectedImageInput,
      isRunning,
      localImage,
      missingModelMessage,
      missingSourceMessage,
      preflightMessage,
      selectedModel,
    ]
  );

  const syncResultToDownstream = useCallback(
    (imageUrl: string, imageAsset: CanvasImageAssetRef | null) => {
      executeMediaTransformSyncResult({
        nodeId,
        imageUrl,
        imageAsset,
        outputLabel,
        fallbackSourceNodeType,
        getEdges,
        getNodes,
        setEdges,
        setNodes,
        updateNodeData,
      });
    },
    [
      fallbackSourceNodeType,
      getEdges,
      getNodes,
      nodeId,
      outputLabel,
      setEdges,
      setNodes,
      updateNodeData,
    ]
  );

  const finishTransformRun = useCallback(
    (result: MediaTransformResult | null) => {
      if (!result) return null;

      syncResultToDownstream(result.imageUrl, result.imageAsset);
      return result.imageUrl;
    },
    [syncResultToDownstream]
  );

  const runCurrentNode = useCallback(async () => {
    const edges = getActiveCanvasEdges(getEdges());
    const existingInputs = collectExistingConnectedInputs({
      targetNodeId: nodeId,
      nodes: getNodes(),
      edges,
    });
    const result = await executeMediaTransformCurrentRun({
      localImage,
      connectedImageInput: existingInputs.imageInput ?? connectedImageInput,
      selectedModel,
      isRunning,
      preflightMessage,
      runTransform,
      missingSourceMessage,
      missingModelMessage,
    });
    return finishTransformRun(result);
  }, [
    connectedImageInput,
    finishTransformRun,
    getEdges,
    getNodes,
    isRunning,
    localImage,
    missingModelMessage,
    missingSourceMessage,
    nodeId,
    preflightMessage,
    runTransform,
    selectedModel,
  ]);

  const runToHere = useCallback(
    async (
      context: CanvasNodeRunContext = createCanvasNodeRunContext(
        nodeId,
        "to-node"
      )
    ) => {
      const executionContext = context;
      return await executeMediaTransformRunToHere({
        nodeId,
        localImage,
        selectedModel,
        isRunning,
        outputLabel,
        fallbackSourceNodeType,
        preflightMessage,
        runTransform,
        updateNodeData,
        getEdges,
        getNodes,
        setEdges,
        setNodes,
        missingSourceMessage,
        missingModelMessage,
        runSourceNode: (sourceNodeId) =>
          runCanvasNode(sourceNodeId, executionContext),
      });
    },
    [
      fallbackSourceNodeType,
      getEdges,
      getNodes,
      isRunning,
      localImage,
      missingModelMessage,
      missingSourceMessage,
      nodeId,
      outputLabel,
      preflightMessage,
      runTransform,
      selectedModel,
      setEdges,
      setNodes,
      updateNodeData,
    ]
  );

  return {
    canRun: disabledReason === null,
    disabledReason,
    syncResultToDownstream,
    handleRunCurrentNode: runCurrentNode,
    handleRunToHere: runToHere,
  };
}
