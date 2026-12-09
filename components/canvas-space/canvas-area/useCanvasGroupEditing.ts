"use client";

import type React from "react";
import { useCallback } from "react";
import type { Node } from "@xyflow/react";
import type {
  CanvasGroup,
  CanvasGroupBounds,
  CanvasGroupColor,
  NodeGroupMembership,
} from "@/lib/canvas-space/groups";

export function useCanvasGroupEditing({
  getNodes,
  setNodes,
  setGroups,
  setSelectedGroupId,
  setPropertiesNodeId,
  groupMembershipRef,
  activeGroupMembersRef,
  takeSnapshot,
  lockCanvasGroupMembership,
}: {
  getNodes: () => Node[];
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setGroups: React.Dispatch<React.SetStateAction<CanvasGroup[]>>;
  setSelectedGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setPropertiesNodeId: (nodeId: string | null) => void;
  groupMembershipRef: React.MutableRefObject<NodeGroupMembership>;
  activeGroupMembersRef: React.MutableRefObject<{
    groupId: string;
    memberNodeIds: Set<string>;
  } | null>;
  takeSnapshot: () => void;
  lockCanvasGroupMembership: () => void;
}) {
  const ungroupGroup = useCallback(
    (groupId: string) => {
      if (!groupId) {
        return;
      }

      takeSnapshot();
      setGroups((currentGroups) =>
        currentGroups.filter((group) => group.id !== groupId),
      );
      setSelectedGroupId((currentSelectedGroupId) =>
        currentSelectedGroupId === groupId ? null : currentSelectedGroupId,
      );
      setPropertiesNodeId(null);
    },
    [setGroups, setPropertiesNodeId, setSelectedGroupId, takeSnapshot],
  );

  const changeGroupColor = useCallback(
    (groupId: string, color: CanvasGroupColor) => {
      takeSnapshot();
      setGroups((currentGroups) =>
        currentGroups.map((group) =>
          group.id === groupId ? { ...group, color } : group,
        ),
      );
    },
    [setGroups, takeSnapshot],
  );

  const renameGroup = useCallback(
    (groupId: string, nextName: string) => {
      const normalized = nextName.trim().slice(0, 60);
      takeSnapshot();
      setGroups((currentGroups) =>
        currentGroups.map((group) => {
          if (group.id !== groupId) {
            return group;
          }
          if (!normalized) {
            const { name: _removed, ...rest } = group;
            return rest;
          }
          return { ...group, name: normalized };
        }),
      );
    },
    [setGroups, takeSnapshot],
  );

  const getGroupMemberIdSet = useCallback(
    (groupId: string) =>
      new Set(
        Object.entries(groupMembershipRef.current)
          .filter(([, membershipGroupId]) => membershipGroupId === groupId)
          .map(([nodeId]) => nodeId),
      ),
    [groupMembershipRef],
  );

  const moveGroupByDelta = useCallback(
    (groupId: string, delta: { x: number; y: number }) => {
      if (!groupId || (delta.x === 0 && delta.y === 0)) {
        return;
      }

      const activeGroupMembers = activeGroupMembersRef.current;
      const memberNodeIds =
        activeGroupMembers?.groupId === groupId
          ? activeGroupMembers.memberNodeIds
          : getGroupMemberIdSet(groupId);

      setGroups((currentGroups) =>
        currentGroups.map((group) =>
          group.id === groupId
            ? {
                ...group,
                bounds: {
                  ...group.bounds,
                  x: group.bounds.x + delta.x,
                  y: group.bounds.y + delta.y,
                },
              }
            : group,
        ),
      );

      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          memberNodeIds.has(node.id)
            ? {
                ...node,
                position: {
                  x: node.position.x + delta.x,
                  y: node.position.y + delta.y,
                },
              }
            : node,
        ),
      );
    },
    [activeGroupMembersRef, getGroupMemberIdSet, setGroups, setNodes],
  );

  const resizeGroupBounds = useCallback(
    (groupId: string, nextBounds: CanvasGroupBounds) => {
      setGroups((currentGroups) =>
        currentGroups.map((group) =>
          group.id === groupId ? { ...group, bounds: nextBounds } : group,
        ),
      );
    },
    [setGroups],
  );

  const onGroupInteractionStart = useCallback(() => {
    takeSnapshot();
    lockCanvasGroupMembership();
  }, [lockCanvasGroupMembership, takeSnapshot]);

  const getGroupMemberNodes = useCallback(
    (groupId: string) =>
      getNodes().filter(
        (node) => groupMembershipRef.current[node.id] === groupId,
      ),
    [getNodes, groupMembershipRef],
  );

  return {
    ungroupGroup,
    changeGroupColor,
    renameGroup,
    getGroupMemberIdSet,
    moveGroupByDelta,
    resizeGroupBounds,
    onGroupInteractionStart,
    getGroupMemberNodes,
  };
}
