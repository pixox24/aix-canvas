"use client";

import { useCallback } from "react";
import { useStore, type Edge } from "@xyflow/react";
import { isCanvasEdgeFrozen } from "@/lib/canvas-space/edge-state";

const EMPTY_EDGES: Edge[] = [];

function areTargetedEdgesEqual(
  left: readonly Edge[],
  right: readonly Edge[]
): boolean {
  if (left === right) return true;
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    const a = left[index]!;
    const b = right[index]!;
    if (
      a.id !== b.id ||
      a.source !== b.source ||
      a.target !== b.target ||
      (a.sourceHandle ?? null) !== (b.sourceHandle ?? null) ||
      (a.targetHandle ?? null) !== (b.targetHandle ?? null) ||
      isCanvasEdgeFrozen(a) !== isCanvasEdgeFrozen(b)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * O(1) handle connection subscription via ReactFlow's `connectionLookup`.
 * Prevents 150+ handle components from subscribing to the global `edges` array.
 */
export function useCanvasHandleConnected(
  nodeId: string | null,
  role: "source" | "target",
  handleId: string
): boolean {
  const selector = useCallback(
    (state: {
      connectionLookup: Map<string, Map<string, { edgeId: string }>>;
    }) => {
      if (!nodeId) {
        return false;
      }
      const connections = state.connectionLookup.get(
        `${nodeId}-${role}-${handleId}`
      );
      return Boolean(connections && connections.size > 0);
    },
    [handleId, nodeId, role]
  );

  return useStore(selector);
}

/**
 * Subscribes only to active (non-frozen) edges incident to `nodeId` (optionally scoped
 * by direction and handle ID) using O(degree) `connectionLookup` + `edgeLookup`.
 * Unrelated edge updates (`isRunning`, `selected`, or edges between other nodes) cause 0 re-renders.
 */
export function useCanvasNodeActiveEdges(
  nodeId: string,
  options?: {
    direction?: "incoming" | "outgoing" | "both";
    targetHandle?: string;
    sourceHandle?: string;
  }
): Edge[] {
  const direction = options?.direction ?? "both";
  const targetHandle = options?.targetHandle;
  const sourceHandle = options?.sourceHandle;

  const selector = useCallback(
    (state: {
      connectionLookup: Map<string, Map<string, { edgeId: string }>>;
      edgeLookup: Map<string, Edge>;
    }): Edge[] => {
      if (!nodeId) {
        return EMPTY_EDGES;
      }

      const lookupKey =
        direction === "incoming"
          ? targetHandle
            ? `${nodeId}-target-${targetHandle}`
            : `${nodeId}-target`
          : direction === "outgoing"
            ? sourceHandle
              ? `${nodeId}-source-${sourceHandle}`
              : `${nodeId}-source`
            : nodeId;

      const connections = state.connectionLookup.get(lookupKey);
      if (!connections || connections.size === 0) {
        return EMPTY_EDGES;
      }

      const matched: Edge[] = [];
      const seenEdgeIds = new Set<string>();

      for (const connection of connections.values()) {
        if (seenEdgeIds.has(connection.edgeId)) {
          continue;
        }
        seenEdgeIds.add(connection.edgeId);

        const edge = state.edgeLookup.get(connection.edgeId);
        if (!edge || isCanvasEdgeFrozen(edge)) {
          continue;
        }

        if (direction === "incoming" && edge.target !== nodeId) {
          continue;
        }
        if (direction === "outgoing" && edge.source !== nodeId) {
          continue;
        }
        if (targetHandle && edge.targetHandle !== targetHandle) {
          continue;
        }
        if (sourceHandle && edge.sourceHandle !== sourceHandle) {
          continue;
        }

        matched.push(edge);
      }

      return matched.length > 0 ? matched : EMPTY_EDGES;
    },
    [direction, nodeId, sourceHandle, targetHandle]
  );

  return useStore(selector, areTargetedEdgesEqual);
}

/**
 * Alias used by `ImageFrameNode` to observe incident active edges in O(degree) time.
 */
export const useEdgesForCanvasNode = useCanvasNodeActiveEdges;
