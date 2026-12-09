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
  getPromptGeneratorRunDisabledReason,
  resolvePromptGeneratorCurrentPrompt,
  type PromptGeneratorPromptSource,
} from "@/components/canvas-space/nodes/prompt-generator/usePromptGeneratorResolvedInputs";

export async function executePromptGeneratorCurrentRun({
  nodeId,
  localPrompt,
  selectedModelId,
  hasModel,
  isRunning,
  isFrozen,
  runPromptGenerate,
  onGenerated,
  updateNodeData,
  getEdges,
  getNodes,
  onError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  localPrompt: string;
  selectedModelId: string;
  hasModel?: boolean;
  isRunning: boolean;
  isFrozen: boolean;
  runPromptGenerate: (input: {
    prompt: string;
    modelKey?: string;
  }) => Promise<string | null>;
  onGenerated: (result: string) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  getEdges: () => Edge[];
  getNodes: () => Node[];
  onError?: (message: string) => void;
}) {
  const hasRunnableModel = hasModel ?? selectedModelId.trim().length > 0;
  const edges = getActiveCanvasEdges(getEdges());
  const existingInputs = collectExistingConnectedInputs({
    targetNodeId: nodeId,
    nodes: getNodes(),
    edges,
  });
  const hasCurrentUpstreamText = existingInputs.sourceEdges.length > 0;
  const currentPrompt = resolvePromptGeneratorCurrentPrompt({
    hasUpstreamText: hasCurrentUpstreamText,
    connectedTextInputs: existingInputs.textInputs,
    localPrompt,
  });
  const runDisabledReason = getPromptGeneratorRunDisabledReason({
    isRunning,
    prompt: currentPrompt,
    promptSource: hasCurrentUpstreamText ? "upstream" : "local",
    hasModel: hasRunnableModel,
  });

  if (runDisabledReason) {
    onError(runDisabledReason);
    return null;
  }

  if (!currentPrompt.trim()) {
    return null;
  }

  const result = await runPromptGenerate({
    prompt: currentPrompt,
    modelKey: selectedModelId,
  });
  if (!result) {
    return null;
  }

  onGenerated(result);

  if (isFrozen) {
    updateNodeData(nodeId, {
      frozenOutput: result,
      frozenOutputKind: "text",
    });
  }

  return result;
}

export async function executePromptGeneratorRunToHere({
  nodeId,
  localPrompt,
  selectedModelId,
  hasModel,
  isRunning,
  isFrozen,
  runPromptGenerate,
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
  localPrompt: string;
  selectedModelId: string;
  hasModel?: boolean;
  isRunning: boolean;
  isFrozen: boolean;
  runPromptGenerate: (input: {
    prompt: string;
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
  const hasRunnableModel = hasModel ?? selectedModelId.trim().length > 0;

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
    const currentPrompt = resolvePromptGeneratorCurrentPrompt({
      hasUpstreamText: hasCurrentUpstreamText,
      connectedTextInputs: connectedInputs.textInputs,
      localPrompt,
    });
    const runDisabledReason = getPromptGeneratorRunDisabledReason({
      isRunning,
      prompt: currentPrompt,
      promptSource: hasCurrentUpstreamText ? "upstream" : "local",
      hasModel: hasRunnableModel,
    });

    if (runDisabledReason) {
      onError(runDisabledReason);
      return null;
    }

    if (!currentPrompt.trim()) {
      return null;
    }

    const result = await runPromptGenerate({
      prompt: currentPrompt,
      modelKey: selectedModelId,
    });
    if (!result) {
      return null;
    }

    onGenerated(result);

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

export function usePromptGeneratorRunner({
  nodeId,
  localPrompt,
  resolvedPrompt,
  promptSource,
  selectedModelId,
  hasModel,
  isRunning,
  isFrozen,
  runPromptGenerate,
  onGenerated,
  updateNodeData,
  getEdges,
  getNodes,
  setEdges,
}: {
  nodeId: string;
  localPrompt: string;
  resolvedPrompt: string;
  promptSource: PromptGeneratorPromptSource;
  selectedModelId: string;
  hasModel: boolean;
  isRunning: boolean;
  isFrozen: boolean;
  runPromptGenerate: (input: {
    prompt: string;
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
      getPromptGeneratorRunDisabledReason({
        isRunning,
        prompt: resolvedPrompt,
        promptSource,
        hasModel,
      }),
    [hasModel, isRunning, promptSource, resolvedPrompt]
  );

  const handleGenerate = useCallback(
    async (overridePrompt?: string) => {
      const finalPrompt = overridePrompt ?? localPrompt;
      if (!finalPrompt.trim()) return null;
      if (!hasModel) {
        toast.error("No compatible prompt generation model is available.");
        return null;
      }

      const result = await runPromptGenerate({
        prompt: finalPrompt,
        modelKey: selectedModelId,
      });
      if (!result) return null;

      onGenerated(result);
      return result;
    },
    [hasModel, localPrompt, onGenerated, runPromptGenerate, selectedModelId]
  );

  const handleRunCurrentNode = useCallback(async () => {
    return await executePromptGeneratorCurrentRun({
      nodeId,
      localPrompt,
      isRunning,
      isFrozen,
      selectedModelId,
      hasModel,
      runPromptGenerate,
      onGenerated,
      updateNodeData,
      getEdges,
      getNodes,
    });
  }, [
    getEdges,
    getNodes,
    hasModel,
    isFrozen,
    isRunning,
    localPrompt,
    nodeId,
    onGenerated,
    runPromptGenerate,
    selectedModelId,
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
      return await executePromptGeneratorRunToHere({
        nodeId,
        localPrompt,
        selectedModelId,
        hasModel,
        isRunning,
        isFrozen,
        runPromptGenerate,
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
      getEdges,
      getNodes,
      hasModel,
      isFrozen,
      isRunning,
      localPrompt,
      nodeId,
      onGenerated,
      runPromptGenerate,
      selectedModelId,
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
