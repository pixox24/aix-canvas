"use client";

import { useCallback } from "react";
import { useStore, type Edge } from "@xyflow/react";
import { isCanvasEdgeFrozen } from "@/lib/canvas-space/edge-state";
import { getCanvasImageAssetRefKey } from "@/lib/canvas-space/image-assets";
import {
  resolveOrderedCanvasImageInputs,
  type CanvasEdgeLike,
  type CanvasNodeLike,
  type CanvasOrderedImageInputItem,
} from "@/lib/canvas-space/run-modes";

type OrderedImageInputs = {
  items: CanvasOrderedImageInputItem[];
  imageInputs: string[];
  imageInput: string | null;
  sourceEdges: CanvasEdgeLike[];
};

const EMPTY_ORDERED_IMAGE_INPUTS: OrderedImageInputs = {
  items: [],
  imageInputs: [],
  imageInput: null,
  sourceEdges: [],
};

function areCanvasEdgesEqual(
  left: readonly CanvasEdgeLike[],
  right: readonly CanvasEdgeLike[]
) {
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    const leftEdge = left[index]!;
    const rightEdge = right[index]!;

    if (
      leftEdge.id !== rightEdge.id ||
      leftEdge.source !== rightEdge.source ||
      leftEdge.target !== rightEdge.target ||
      leftEdge.sourceHandle !== rightEdge.sourceHandle ||
      leftEdge.targetHandle !== rightEdge.targetHandle
    ) {
      return false;
    }
  }

  return true;
}

function areOrderedItemsEqual(
  left: readonly CanvasOrderedImageInputItem[],
  right: readonly CanvasOrderedImageInputItem[]
) {
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    const a = left[index]!;
    const b = right[index]!;
    if (
      a.imageSrc !== b.imageSrc ||
      a.sourceNodeId !== b.sourceNodeId ||
      a.sourceNodeType !== b.sourceNodeType ||
      a.sourceNodeLabel !== b.sourceNodeLabel ||
      a.sourceEdgeId !== b.sourceEdgeId ||
      a.sourceIndex !== b.sourceIndex ||
      a.stackIndex !== b.stackIndex ||
      a.stackCount !== b.stackCount ||
      getCanvasImageAssetRefKey(a.imageAsset) !==
        getCanvasImageAssetRefKey(b.imageAsset)
    ) {
      return false;
    }
  }

  return true;
}

function areOrderedImageInputsEqual(
  left: OrderedImageInputs,
  right: OrderedImageInputs
) {
  if (left === right) return true;
  return (
    areCanvasEdgesEqual(left.sourceEdges, right.sourceEdges) &&
    areOrderedItemsEqual(left.items, right.items)
  );
}

/**
 * Resolves ordered upstream image inputs in O(degree) via `connectionLookup` + `edgeLookup`,
 * and compares the *resolved sorted items* rather than raw `position.x / position.y`.
 * Dragging upstream nodes causes 0 re-renders unless two upstream nodes actually swap sort order.
 */
export function useCanvasOrderedImageInputs(targetNodeId: string) {
  const selector = useCallback(
    (state: {
      connectionLookup: Map<string, Map<string, { edgeId: string }>>;
      edgeLookup: Map<string, Edge>;
      nodeLookup: Map<string, { internals: { userNode: CanvasNodeLike } }>;
    }): OrderedImageInputs => {
      const handleConnections = state.connectionLookup.get(
        `${targetNodeId}-target-img-in`
      );
      if (!handleConnections || handleConnections.size === 0) {
        return EMPTY_ORDERED_IMAGE_INPUTS;
      }

      const edges: CanvasEdgeLike[] = [];
      const nodes: CanvasNodeLike[] = [];
      const seenEdgeIds = new Set<string>();
      const seenNodeIds = new Set<string>();

      for (const conn of handleConnections.values()) {
        if (seenEdgeIds.has(conn.edgeId)) continue;
        seenEdgeIds.add(conn.edgeId);

        const edge = state.edgeLookup.get(conn.edgeId);
        if (
          !edge ||
          isCanvasEdgeFrozen(edge) ||
          edge.target !== targetNodeId ||
          edge.targetHandle !== "img-in"
        ) {
          continue;
        }

        edges.push(edge);
        if (!seenNodeIds.has(edge.source)) {
          const sourceNode =
            state.nodeLookup.get(edge.source)?.internals.userNode;
          if (sourceNode) {
            seenNodeIds.add(edge.source);
            nodes.push(sourceNode);
          }
        }
      }

      if (edges.length === 0) {
        return EMPTY_ORDERED_IMAGE_INPUTS;
      }

      return resolveOrderedCanvasImageInputs({
        targetNodeId,
        nodes,
        edges,
      });
    },
    [targetNodeId]
  );

  return useStore(selector, areOrderedImageInputsEqual);
}
