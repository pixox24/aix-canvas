"use client";

import { useCallback } from "react";
import { useReactFlow } from "@xyflow/react";
import { useEditorActions } from "@/components/canvas-space/EditorContext";

export function useCanvasNodeDelete(
  nodeId: string,
  options?: {
    onBeforeDelete?: () => void;
  }
) {
  const { setNodes, setEdges } = useReactFlow();
  const { takeSnapshot, getPropertiesNodeId, setPropertiesNodeId } =
    useEditorActions();
  const onBeforeDelete = options?.onBeforeDelete;

  return useCallback(() => {
    onBeforeDelete?.();
    takeSnapshot();

    if (getPropertiesNodeId() === nodeId) {
      setPropertiesNodeId(null);
    }

    setNodes((nodes) => nodes.filter((node) => node.id !== nodeId));
    setEdges((edges) =>
      edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId)
    );
  }, [
    getPropertiesNodeId,
    nodeId,
    onBeforeDelete,
    setEdges,
    setNodes,
    setPropertiesNodeId,
    takeSnapshot,
  ]);
}
