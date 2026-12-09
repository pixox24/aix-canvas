"use client";

import type React from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import {
  pinCanvasGroupMembership,
  type CanvasGroup,
  type NodeGroupMembership,
} from "@/lib/canvas-space/groups";
import {
  CANVAS_NODE_DUPLICATE_OFFSET,
  duplicateCanvasSubgraph,
  evaluateCanvasNodeDuplicateLimits,
} from "@/lib/canvas-space/node-duplication";
import { hydrateCanvasRuntimeNodesSizeHints } from "@/lib/canvas-space/node-size-hints";
import type {
  CanvasDuplicateDragOriginGhost,
  CanvasDuplicateDragState,
} from "./canvas-geometry-helpers";

type UseCanvasDuplicationOptions = {
  groups: CanvasGroup[];
  selectedGroup: CanvasGroup | null;
  selectedGroupId: string | null;
  selectedNodes: Node[];
  groupMembershipRef: React.MutableRefObject<NodeGroupMembership>;
  getNodes: () => Node[];
  getEdges: () => Edge[];
  getGroupMemberNodes: (groupId: string) => Node[];
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
  setGroups: React.Dispatch<React.SetStateAction<CanvasGroup[]>>;
  setSelectedGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setPropertiesNodeId: (nodeId: string | null) => void;
  takeSnapshot: () => void;
  lockCanvasGroupMembership: () => void;
};

export function useCanvasDuplication({
  groups,
  selectedGroup,
  selectedGroupId,
  selectedNodes,
  groupMembershipRef,
  getNodes,
  getEdges,
  getGroupMemberNodes,
  setNodes,
  setEdges,
  setGroups,
  setSelectedGroupId,
  setPropertiesNodeId,
  takeSnapshot,
  lockCanvasGroupMembership,
}: UseCanvasDuplicationOptions) {
  const duplicateDragRef = useRef<CanvasDuplicateDragState | null>(null);
  const [duplicateDragPreviewNodeIds, setDuplicateDragPreviewNodeIds] =
    useState<string[]>([]);
  const [duplicateDragOriginGhost, setDuplicateDragOriginGhost] =
    useState<CanvasDuplicateDragOriginGhost>(null);

  const duplicateDragPreviewNodeIdSet = useMemo(
    () => new Set(duplicateDragPreviewNodeIds),
    [duplicateDragPreviewNodeIds],
  );

  const evaluateDuplicateNodeCount = useCallback(
    (duplicateNodeCount: number) =>
      evaluateCanvasNodeDuplicateLimits({
        currentNodeCount: getNodes().length,
        duplicateNodeCount,
      }),
    [getNodes],
  );

  const beginCanvasDuplicateDrag = useCallback(
    ({
      targetNodes,
      targetGroup,
    }: {
      targetNodes: Node[];
      targetGroup?: CanvasGroup | null;
    }) => {
      if (duplicateDragRef.current) {
        return true;
      }

      if (targetNodes.length === 0) {
        return false;
      }

      const dedupedNodes = Array.from(
        new Map(targetNodes.map((node) => [node.id, node])).values(),
      );
      const originalNodes = dedupedNodes.map((node) => ({
        ...node,
        position: { x: node.position.x, y: node.position.y },
      }));
      const originalGroup = targetGroup
        ? {
            ...targetGroup,
            bounds: { ...targetGroup.bounds },
          }
        : null;
      const limitResult = evaluateDuplicateNodeCount(dedupedNodes.length);
      duplicateDragRef.current = {
        nodeIds: dedupedNodes.map((node) => node.id),
        originalNodePositions: Object.fromEntries(
          dedupedNodes.map((node) => [
            node.id,
            { x: node.position.x, y: node.position.y },
          ]),
        ),
        originalNodes,
        originalGroup,
        warning: limitResult.allowed ? limitResult.warning : null,
        blockedMessage: limitResult.allowed ? null : limitResult.message,
      };

      lockCanvasGroupMembership();

      if (!limitResult.allowed) {
        setDuplicateDragPreviewNodeIds([]);
        setDuplicateDragOriginGhost(null);
        return true;
      }

      takeSnapshot();
      setDuplicateDragPreviewNodeIds(dedupedNodes.map((node) => node.id));
      setDuplicateDragOriginGhost({
        nodes: originalNodes,
        group: originalGroup,
      });
      return true;
    },
    [evaluateDuplicateNodeCount, lockCanvasGroupMembership, takeSnapshot],
  );

  const finishCanvasDuplicateDrag = useCallback(() => {
    const dragState = duplicateDragRef.current;
    if (!dragState) {
      return false;
    }

    duplicateDragRef.current = null;
    setDuplicateDragPreviewNodeIds([]);
    setDuplicateDragOriginGhost(null);

    const firstNodeId = dragState.nodeIds[0];
    const originalFirstPosition = firstNodeId
      ? dragState.originalNodePositions[firstNodeId]
      : null;
    const movedFirstNode = firstNodeId
      ? (getNodes().find((node) => node.id === firstNodeId) ?? null)
      : null;
    const dragOffset =
      originalFirstPosition && movedFirstNode
        ? {
            x: movedFirstNode.position.x - originalFirstPosition.x,
            y: movedFirstNode.position.y - originalFirstPosition.y,
          }
        : { x: 0, y: 0 };
    const restoreNodes = (currentNodes: Node[], selectDuplicates: boolean) =>
      currentNodes.map((node) => {
        const originalPosition = dragState.originalNodePositions[node.id];
        if (!originalPosition) {
          return selectDuplicates && node.selected
            ? { ...node, selected: false }
            : node;
        }

        return {
          ...node,
          position: { ...originalPosition },
          selected: selectDuplicates ? false : node.selected,
        };
      });

    if (dragState.blockedMessage) {
      setNodes((currentNodes) => restoreNodes(currentNodes, false));
      const originalGroup = dragState.originalGroup;
      if (originalGroup) {
        setGroups((currentGroups) =>
          currentGroups.map((group) =>
            group.id === originalGroup.id
              ? {
                  ...originalGroup,
                  bounds: { ...originalGroup.bounds },
                }
              : group,
          ),
        );
        setSelectedGroupId(originalGroup.id);
      }
      toast.error(dragState.blockedMessage);
      return true;
    }

    const timestamp = Date.now();
    const targetNodeIds = new Set(dragState.nodeIds);
    const duplicated = duplicateCanvasSubgraph({
      nodes: dragState.originalNodes,
      edges: getEdges().filter(
        (edge) =>
          targetNodeIds.has(edge.source) && targetNodeIds.has(edge.target),
      ),
      idFactory: (node, index) => `${node.id}-copy-${timestamp}-${index}`,
      edgeIdFactory: (edge, index) => `${edge.id}-copy-${timestamp}-${index}`,
      offset: dragOffset,
    });
    const duplicatedNodes = hydrateCanvasRuntimeNodesSizeHints(
      duplicated.nodes,
    );

    if (duplicated.nodes.length === 0) {
      setNodes((currentNodes) => restoreNodes(currentNodes, false));
      return true;
    }

    const originalGroup = dragState.originalGroup;
    if (originalGroup) {
      const nextGroup: CanvasGroup = {
        ...originalGroup,
        id: `${originalGroup.id}-copy-${timestamp}`,
        ...(originalGroup.name ? { name: `${originalGroup.name} 副本` } : {}),
        nodeIds: duplicated.nodes.map((node) => node.id),
        bounds: {
          x: originalGroup.bounds.x + dragOffset.x,
          y: originalGroup.bounds.y + dragOffset.y,
          width: originalGroup.bounds.width,
          height: originalGroup.bounds.height,
        },
        createdAt: new Date().toISOString(),
      };

      groupMembershipRef.current = pinCanvasGroupMembership({
        membership: groupMembershipRef.current,
        nodeIds: duplicated.nodes.map((node) => node.id),
        groupId: nextGroup.id,
      });
      setNodes((currentNodes) => [
        ...restoreNodes(currentNodes, true),
        ...duplicatedNodes.map((node) => ({ ...node, selected: false })),
      ]);
      setEdges((currentEdges) => [...currentEdges, ...duplicated.edges]);
      setGroups((currentGroups) => [
        ...currentGroups.map((group) =>
          group.id === originalGroup.id
            ? {
                ...originalGroup,
                bounds: { ...originalGroup.bounds },
              }
            : group,
        ),
        nextGroup,
      ]);
      setSelectedGroupId(nextGroup.id);
      setPropertiesNodeId(null);
    } else {
      setNodes((currentNodes) => [
        ...restoreNodes(currentNodes, true),
        ...duplicatedNodes,
      ]);
      setEdges((currentEdges) => [...currentEdges, ...duplicated.edges]);
      setSelectedGroupId(null);
      setPropertiesNodeId(
        duplicatedNodes.length === 1 ? duplicatedNodes[0].id : null,
      );
    }

    if (dragState.warning) {
      toast.warning(dragState.warning);
    }
    return true;
  }, [
    getEdges,
    getNodes,
    groupMembershipRef,
    setEdges,
    setGroups,
    setNodes,
    setPropertiesNodeId,
    setSelectedGroupId,
  ]);

  const getNodeDuplicateDragTarget = useCallback(
    (draggedNode: Node) => {
      const currentNodes = getNodes();
      const sourceNode =
        currentNodes.find((node) => node.id === draggedNode.id) ?? draggedNode;

      if (
        selectedGroupId &&
        groupMembershipRef.current[sourceNode.id] === selectedGroupId
      ) {
        const targetGroup =
          groups.find((group) => group.id === selectedGroupId) ?? null;
        const targetNodes = currentNodes.filter(
          (node) => groupMembershipRef.current[node.id] === selectedGroupId,
        );

        if (targetGroup && targetNodes.length > 0) {
          return { targetNodes, targetGroup };
        }
      }

      const selectedCurrentNodes = currentNodes.filter((node) => node.selected);
      const targetNodes = selectedCurrentNodes.some(
        (node) => node.id === sourceNode.id,
      )
        ? selectedCurrentNodes
        : [sourceNode];

      return { targetNodes, targetGroup: null };
    },
    [getNodes, groupMembershipRef, groups, selectedGroupId],
  );

  const duplicateSelection = useCallback(() => {
    const timestamp = Date.now();

    if (selectedGroupId) {
      const targetGroup = selectedGroup;
      if (!targetGroup) {
        return null;
      }

      const targetNodes = getGroupMemberNodes(selectedGroupId);
      if (targetNodes.length === 0) {
        return null;
      }

      const limitResult = evaluateDuplicateNodeCount(targetNodes.length);
      if (!limitResult.allowed) {
        toast.error(limitResult.message);
        return null;
      }

      const targetNodeIds = new Set(targetNodes.map((node) => node.id));
      const targetEdges = getEdges().filter(
        (edge) =>
          targetNodeIds.has(edge.source) && targetNodeIds.has(edge.target),
      );
      const duplicated = duplicateCanvasSubgraph({
        nodes: targetNodes,
        edges: targetEdges,
        idFactory: (node, index) => `${node.id}-copy-${timestamp}-${index}`,
        edgeIdFactory: (edge, index) => `${edge.id}-copy-${timestamp}-${index}`,
        offset: CANVAS_NODE_DUPLICATE_OFFSET,
      });
      const duplicatedNodes = hydrateCanvasRuntimeNodesSizeHints(
        duplicated.nodes,
      );
      const nextGroup: CanvasGroup = {
        ...targetGroup,
        id: `${targetGroup.id}-copy-${timestamp}`,
        ...(targetGroup.name ? { name: `${targetGroup.name} 副本` } : {}),
        nodeIds: duplicated.nodes.map((node) => node.id),
        bounds: {
          x: targetGroup.bounds.x + CANVAS_NODE_DUPLICATE_OFFSET.x,
          y: targetGroup.bounds.y + CANVAS_NODE_DUPLICATE_OFFSET.y,
          width: targetGroup.bounds.width,
          height: targetGroup.bounds.height,
        },
        createdAt: new Date().toISOString(),
      };

      takeSnapshot();
      groupMembershipRef.current = pinCanvasGroupMembership({
        membership: groupMembershipRef.current,
        nodeIds: duplicated.nodes.map((node) => node.id),
        groupId: nextGroup.id,
      });
      setNodes((currentNodes) => [
        ...currentNodes.map((node) =>
          node.selected ? { ...node, selected: false } : node,
        ),
        ...duplicatedNodes.map((node) => ({ ...node, selected: false })),
      ]);
      setEdges((currentEdges) => [...currentEdges, ...duplicated.edges]);
      setGroups((currentGroups) => [...currentGroups, nextGroup]);
      setSelectedGroupId(nextGroup.id);
      setPropertiesNodeId(null);
      if (limitResult.warning) {
        toast.warning(limitResult.warning);
      }
      return nextGroup.id;
    }

    const targetNodes = selectedNodes;
    if (targetNodes.length === 0) {
      return null;
    }

    const limitResult = evaluateDuplicateNodeCount(targetNodes.length);
    if (!limitResult.allowed) {
      toast.error(limitResult.message);
      return null;
    }

    const targetNodeIds = new Set(targetNodes.map((node) => node.id));
    const targetEdges = getEdges().filter(
      (edge) =>
        targetNodeIds.has(edge.source) && targetNodeIds.has(edge.target),
    );
    const duplicated = duplicateCanvasSubgraph({
      nodes: targetNodes,
      edges: targetEdges,
      idFactory: (node, index) => `${node.id}-copy-${timestamp}-${index}`,
      edgeIdFactory: (edge, index) => `${edge.id}-copy-${timestamp}-${index}`,
      offset: CANVAS_NODE_DUPLICATE_OFFSET,
    });
    const duplicatedNodes = hydrateCanvasRuntimeNodesSizeHints(
      duplicated.nodes,
    );

    takeSnapshot();
    setNodes((currentNodes) => [
      ...currentNodes.map((node) =>
        node.selected ? { ...node, selected: false } : node,
      ),
      ...duplicatedNodes,
    ]);
    setEdges((currentEdges) => [...currentEdges, ...duplicated.edges]);
    setSelectedGroupId(null);
    setPropertiesNodeId(null);
    if (limitResult.warning) {
      toast.warning(limitResult.warning);
    }
    return duplicatedNodes[0]?.id ?? null;
  }, [
    evaluateDuplicateNodeCount,
    getEdges,
    getGroupMemberNodes,
    groupMembershipRef,
    selectedGroup,
    selectedGroupId,
    selectedNodes,
    setEdges,
    setGroups,
    setNodes,
    setPropertiesNodeId,
    setSelectedGroupId,
    takeSnapshot,
  ]);

  return {
    duplicateDragRef,
    duplicateDragPreviewNodeIdSet,
    duplicateDragOriginGhost,
    evaluateDuplicateNodeCount,
    beginCanvasDuplicateDrag,
    finishCanvasDuplicateDrag,
    getNodeDuplicateDragTarget,
    duplicateSelection,
  };
}
