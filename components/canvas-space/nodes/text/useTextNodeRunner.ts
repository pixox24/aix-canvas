"use client";

import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import type { Edge, Node } from "@xyflow/react";
import type { CanvasNodeRunContext } from "@/components/canvas-space/runtime/node-runners";
import {
  createCanvasNodeRunContext,
  runCanvasNode,
} from "@/components/canvas-space/runtime/node-runners";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";
import {
  collectExistingConnectedInputs,
  collectRunToHereConnectedInputs,
} from "@/lib/canvas-space/run-modes";
import {
  getTextNodeRunDisabledReason,
  resolveTextNodeCurrentText,
  type TextNodeTextSource,
} from "@/components/canvas-space/nodes/text/useTextNodeResolvedInputs";

export async function executeTextNodeCurrentRun({
  nodeId,
  localText,
  isRunning,
  isFrozen,
  updateNodeData,
  getEdges,
  getNodes,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  localText: string;
  isRunning: boolean;
  isFrozen: boolean;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  onError?: (message: string) => void;
}) {
  const edges = getActiveCanvasEdges(getEdges());
  const existingInputs = collectExistingConnectedInputs({
    targetNodeId: nodeId,
    nodes: getNodes(),
    edges,
  });
  const hasCurrentUpstreamText = existingInputs.sourceEdges.length > 0;
  const currentText = resolveTextNodeCurrentText({
    hasUpstreamText: hasCurrentUpstreamText,
    connectedTextInputs: existingInputs.textInputs,
    localText,
  });
  const runDisabledReason = getTextNodeRunDisabledReason({
    isRunning,
    text: currentText,
    textSource: hasCurrentUpstreamText ? "upstream" : "local",
  });

  if (runDisabledReason) {
    onError(runDisabledReason);
    return null;
  }

  if (isFrozen) {
    updateNodeData(nodeId, {
      frozenOutput: currentText,
      frozenOutputKind: "text",
    });
  }

  return currentText;
}

export async function executeTextNodeRunToHere({
  nodeId,
  localText,
  isRunning,
  isFrozen,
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
  localText: string;
  isRunning: boolean;
  isFrozen: boolean;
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

    const hasCurrentUpstreamText = connectedInputs.sourceEdges.length > 0;
    const currentText = resolveTextNodeCurrentText({
      hasUpstreamText: hasCurrentUpstreamText,
      connectedTextInputs: connectedInputs.textInputs,
      localText,
    });
    const runDisabledReason = getTextNodeRunDisabledReason({
      isRunning,
      text: currentText,
      textSource: hasCurrentUpstreamText ? "upstream" : "local",
    });

    if (runDisabledReason) {
      onError(runDisabledReason);
      return null;
    }

    if (isFrozen) {
      updateNodeData(nodeId, {
        frozenOutput: currentText,
        frozenOutputKind: "text",
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 600));
    return currentText;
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

export function useTextNodeRunner({
  nodeId,
  localText,
  resolvedText,
  textSource,
  isRunning,
  isFrozen,
  updateNodeData,
  getEdges,
  getNodes,
  setEdges,
}: {
  nodeId: string;
  localText: string;
  resolvedText: string;
  textSource: TextNodeTextSource;
  isRunning: boolean;
  isFrozen: boolean;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
}) {
  const disabledReason = useMemo(
    () =>
      getTextNodeRunDisabledReason({
        isRunning,
        text: resolvedText,
        textSource,
      }),
    [isRunning, resolvedText, textSource]
  );

  const handleRunCurrentNode = useCallback(async () => {
    return await executeTextNodeCurrentRun({
      nodeId,
      localText,
      isRunning,
      isFrozen,
      updateNodeData,
      getEdges,
      getNodes,
    });
  }, [
    getEdges,
    getNodes,
    isFrozen,
    isRunning,
    localText,
    nodeId,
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
      return await executeTextNodeRunToHere({
        nodeId,
        localText,
        isRunning,
        isFrozen,
        updateNodeData,
        getEdges,
        getNodes,
        setEdges,
        runSourceNode: (sourceNodeId) =>
          runCanvasNode(sourceNodeId, executionContext),
      });
    },
    [
      getEdges,
      getNodes,
      isRunning,
      isFrozen,
      localText,
      nodeId,
      setEdges,
      updateNodeData,
    ]
  );

  return {
    canRun: disabledReason === null,
    disabledReason,
    handleRunCurrentNode,
    handleRunToHere,
  };
}
