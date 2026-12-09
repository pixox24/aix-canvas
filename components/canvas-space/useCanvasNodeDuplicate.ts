"use client";

import { useCallback } from "react";
import { useReactFlow } from "@xyflow/react";
import { toast } from "sonner";
import { useEditorActions } from "@/components/canvas-space/EditorContext";
import {
  duplicateCanvasSubgraph,
  evaluateCanvasNodeDuplicateLimits,
} from "@/lib/canvas-space/node-duplication";

export function useCanvasNodeDuplicate(nodeId: string) {
  const { getNodes, setNodes, setEdges } = useReactFlow();
  const { takeSnapshot, setPropertiesNodeId } = useEditorActions();

  return useCallback(() => {
    const currentNodes = getNodes();
    const sourceNode = currentNodes.find((node) => node.id === nodeId);
    if (!sourceNode) {
      return null;
    }

    const limitResult = evaluateCanvasNodeDuplicateLimits({
      currentNodeCount: currentNodes.length,
      duplicateNodeCount: 1,
    });
    if (!limitResult.allowed) {
      toast.error(limitResult.message);
      return null;
    }

    const timestamp = Date.now();
    const result = duplicateCanvasSubgraph({
      nodes: [sourceNode],
      edges: [],
      idFactory: (node) => `${node.id}-copy-${timestamp}`,
      edgeIdFactory: (edge) => `${edge.id}-copy-${timestamp}`,
    });
    const duplicatedNode = result.nodes[0];
    if (!duplicatedNode) {
      return null;
    }

    const selectDuplicatedNode = () => {
      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const shouldSelect = node.id === duplicatedNode.id;
          return node.selected === shouldSelect
            ? node
            : { ...node, selected: shouldSelect };
        })
      );
    };

    takeSnapshot();
    setNodes((currentNodes) => [
      ...currentNodes.map((node) =>
        node.selected ? { ...node, selected: false } : node
      ),
      duplicatedNode,
    ]);

    if (result.edges.length > 0) {
      setEdges((currentEdges) => [...currentEdges, ...result.edges]);
    }

    setPropertiesNodeId(duplicatedNode.id);
    if (limitResult.warning) {
      toast.warning(limitResult.warning);
    }
    window.setTimeout(selectDuplicatedNode, 0);
    return duplicatedNode.id;
  }, [getNodes, nodeId, setEdges, setNodes, setPropertiesNodeId, takeSnapshot]);
}
