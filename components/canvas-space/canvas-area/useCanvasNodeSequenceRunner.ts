"use client";

import { useCallback, useRef, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import {
  createCanvasNodeRunContext,
  runCanvasNode,
} from "@/components/canvas-space/runtime/node-runners";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";
import type { CanvasDependencyLike } from "@/lib/canvas-space/groups";
import { getFrozenCanvasNodeOutput } from "@/lib/canvas-space/run-modes";

export const DEFAULT_DAG_LAYER_CONCURRENCY = 3;

export type CanvasBatchRunProgress = {
  isRunning: boolean;
  total: number;
  completed: number;
  failed: number;
  skipped: number;
  runningNodeIds: string[];
  currentLayer: number;
  totalLayers: number;
};

export const IDLE_CANVAS_BATCH_RUN_PROGRESS: CanvasBatchRunProgress = {
  isRunning: false,
  total: 0,
  completed: 0,
  failed: 0,
  skipped: 0,
  runningNodeIds: [],
  currentLayer: 0,
  totalLayers: 0,
};

function flushReactCommitTurn(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Partitions nodes into topological execution layers (Kahn's algorithm by levels).
 * Nodes within the same layer have zero dependencies on one another and can run concurrently.
 * Falls back to a single-node-per-layer sequence if a cycle is detected.
 */
export function groupCanvasNodesIntoExecutionLayers<T extends { id: string }>({
  nodes,
  edges,
}: {
  nodes: T[];
  edges: CanvasDependencyLike[];
}): T[][] {
  const uniqueNodes: T[] = [];
  const nodeById = new Map<string, T>();

  for (const node of nodes) {
    if (nodeById.has(node.id)) {
      continue;
    }
    nodeById.set(node.id, node);
    uniqueNodes.push(node);
  }

  if (uniqueNodes.length === 0) {
    return [];
  }

  const internalEdges = edges.filter(
    (edge) =>
      edge.source !== edge.target &&
      nodeById.has(edge.source) &&
      nodeById.has(edge.target)
  );

  if (internalEdges.length === 0) {
    return [uniqueNodes];
  }

  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, Set<string>>();

  for (const node of uniqueNodes) {
    inDegree.set(node.id, 0);
    outgoing.set(node.id, new Set());
  }

  for (const edge of internalEdges) {
    const targets = outgoing.get(edge.source);
    if (targets && !targets.has(edge.target)) {
      targets.add(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
    }
  }

  const layers: T[][] = [];
  let frontier = uniqueNodes.filter((node) => (inDegree.get(node.id) ?? 0) === 0);
  let placedCount = 0;

  while (frontier.length > 0) {
    layers.push(frontier);
    placedCount += frontier.length;

    const nextFrontierIds = new Set<string>();
    for (const node of frontier) {
      for (const targetId of outgoing.get(node.id) ?? []) {
        const nextDegree = (inDegree.get(targetId) ?? 0) - 1;
        inDegree.set(targetId, nextDegree);
        if (nextDegree === 0) {
          nextFrontierIds.add(targetId);
        }
      }
    }

    frontier = uniqueNodes.filter((node) => nextFrontierIds.has(node.id));
  }

  // Fallback if a cycle prevented full topological partitioning
  if (placedCount !== uniqueNodes.length) {
    return uniqueNodes.map((node) => [node]);
  }

  return layers;
}

async function runWithConcurrencyLimit<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  const concurrency = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;

  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (item !== undefined) {
        await worker(item);
      }
    }
  });

  await Promise.all(workers);
}

function isNonRunnableAnnotationNode(node: Node) {
  return node.type === "stickyNote";
}

export async function executeCanvasNodeSequence({
  targetNodes,
  edges,
  signal,
  maxConcurrency = DEFAULT_DAG_LAYER_CONCURRENCY,
  onProgress,
}: {
  targetNodes: Node[];
  edges: Edge[];
  signal?: AbortSignal;
  maxConcurrency?: number;
  onProgress?: (progress: CanvasBatchRunProgress) => void;
}): Promise<{
  completedCount: number;
  skippedCount: number;
  failedCount: number;
  layerCount: number;
  outputsByNodeId: Map<string, string>;
}> {
  const executableNodes = targetNodes.filter(
    (node) => !isNonRunnableAnnotationNode(node)
  );
  const activeEdges = getActiveCanvasEdges(edges);
  const layers = groupCanvasNodesIntoExecutionLayers({
    nodes: executableNodes,
    edges: activeEdges,
  });
  const totalNodes = executableNodes.length;
  const targetNodeIdSet = new Set(executableNodes.map((node) => node.id));
  const internalUpstreamMap = new Map<string, string[]>();

  for (const edge of activeEdges) {
    if (targetNodeIdSet.has(edge.source) && targetNodeIdSet.has(edge.target)) {
      const list = internalUpstreamMap.get(edge.target) ?? [];
      list.push(edge.source);
      internalUpstreamMap.set(edge.target, list);
    }
  }

  const outputsByNodeId = new Map<string, string>();
  const failedNodeIds = new Set<string>();
  const runningNodeIds = new Set<string>();
  const runContext = createCanvasNodeRunContext(undefined, "current", {
    outputsByNodeId,
    signal,
  });

  let completedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const emitProgress = (currentLayer: number, isRunning = true) => {
    onProgress?.({
      isRunning,
      total: totalNodes,
      completed: completedCount,
      failed: failedCount,
      skipped: skippedCount,
      runningNodeIds: Array.from(runningNodeIds),
      currentLayer,
      totalLayers: layers.length,
    });
  };

  emitProgress(layers.length > 0 ? 1 : 0, true);

  for (const [layerIndex, layerNodes] of layers.entries()) {
    if (signal?.aborted) {
      break;
    }

    if (layerIndex > 0) {
      // Allow React state & @xyflow/react store updates from the previous layer
      // to settle before launching dependent downstream nodes.
      await flushReactCommitTurn();
      if (signal?.aborted) {
        break;
      }
    }

    const activeLayerNumber = layerIndex + 1;
    const nodesToExecute: Node[] = [];

    for (const node of layerNodes) {
      const upstreamIds = internalUpstreamMap.get(node.id) ?? [];
      if (upstreamIds.some((sourceId) => failedNodeIds.has(sourceId))) {
        failedNodeIds.add(node.id);
        skippedCount += 1;
        continue;
      }

      if (totalNodes > 1 && node.data?.isFrozen) {
        const frozenOutput =
          getFrozenCanvasNodeOutput(
            {
              id: node.id,
              type: node.type,
              data: (node.data ?? {}) as Record<string, unknown>,
            },
            "img-in"
          ) ??
          getFrozenCanvasNodeOutput(
            {
              id: node.id,
              type: node.type,
              data: (node.data ?? {}) as Record<string, unknown>,
            },
            "text-in"
          );
        if (frozenOutput) {
          outputsByNodeId.set(node.id, frozenOutput);
          completedCount += 1;
          continue;
        }
      }

      nodesToExecute.push(node);
    }

    emitProgress(activeLayerNumber, true);

    await runWithConcurrencyLimit(
      nodesToExecute,
      maxConcurrency,
      async (node) => {
        if (signal?.aborted) {
          return;
        }

        runningNodeIds.add(node.id);
        emitProgress(activeLayerNumber, true);

        try {
          const output = await runCanvasNode(node.id, runContext);
          if (typeof output === "string" && output.trim()) {
            outputsByNodeId.set(node.id, output);
            completedCount += 1;
          } else if (
            node.type !== "imageFrame" &&
            node.type !== "imageAsset"
          ) {
            failedNodeIds.add(node.id);
            failedCount += 1;
          }
        } catch {
          failedNodeIds.add(node.id);
          failedCount += 1;
        } finally {
          runningNodeIds.delete(node.id);
          emitProgress(activeLayerNumber, true);
        }
      }
    );
  }

  emitProgress(layers.length, false);

  return {
    completedCount,
    skippedCount,
    failedCount,
    layerCount: layers.length,
    outputsByNodeId,
  };
}

export function useCanvasNodeSequenceRunner({
  getEdges,
  getNodes,
  selectedGroupId,
  selectedNodes,
  getGroupMemberNodes,
}: {
  getEdges: () => Edge[];
  getNodes: () => Node[];
  selectedGroupId: string | null;
  selectedNodes: Node[];
  getGroupMemberNodes: (groupId: string) => Node[];
}) {
  const [batchRunState, setBatchRunState] = useState<CanvasBatchRunProgress>(
    IDLE_CANVAS_BATCH_RUN_PROGRESS
  );
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopActiveRun = useCallback(() => {
    const controller = abortControllerRef.current;
    if (controller && !controller.signal.aborted) {
      controller.abort();
      toast.info("正在中止当前工作流任务...");
    }
  }, []);

  const runNodeSequence = useCallback(
    async (targetNodes: Node[]) => {
      const runnable = targetNodes.filter(
        (node) => !isNonRunnableAnnotationNode(node)
      );
      if (runnable.length === 0) {
        toast.info("没有可运行的节点。");
        return false;
      }

      if (abortControllerRef.current) {
        toast.info("已有工作流正在运行，请等待完成或先点击停止。");
        return false;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await executeCanvasNodeSequence({
          targetNodes: runnable,
          edges: getEdges(),
          signal: controller.signal,
          maxConcurrency: DEFAULT_DAG_LAYER_CONCURRENCY,
          onProgress: (progress) => setBatchRunState(progress),
        });

        if (controller.signal.aborted) {
          toast.info("已中止工作流运行。");
        } else if (result.failedCount > 0 || result.skippedCount > 0) {
          toast.warning(
            `工作流结束：完成 ${result.completedCount} 个，失败 ${result.failedCount} 个，跳过 ${result.skippedCount} 个。`
          );
        } else if (runnable.length > 1) {
          toast.success(
            `工作流运行完成（共 ${result.completedCount} 个节点，分 ${result.layerCount} 层并发调度）。`
          );
        }

        return true;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Canvas run failed";
        toast.error(message);
        console.error(message, error);
        return false;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setBatchRunState(IDLE_CANVAS_BATCH_RUN_PROGRESS);
      }
    },
    [getEdges]
  );

  const runSelection = useCallback(async () => {
    if (selectedGroupId) {
      const targetNodes = getGroupMemberNodes(selectedGroupId);
      return runNodeSequence(targetNodes);
    }

    if (selectedNodes.length > 0) {
      return runNodeSequence(selectedNodes);
    }

    return runNodeSequence(getNodes());
  }, [
    getGroupMemberNodes,
    getNodes,
    runNodeSequence,
    selectedGroupId,
    selectedNodes,
  ]);

  const runAllNodes = useCallback(async () => {
    return runNodeSequence(getNodes());
  }, [getNodes, runNodeSequence]);

  return {
    batchRunState,
    runNodeSequence,
    runSelection,
    runAllNodes,
    stopActiveRun,
  };
}
