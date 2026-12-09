"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import type { CanvasGroup } from "@/lib/canvas-space/groups";
import { hydrateCanvasRuntimeNodesSizeHints } from "@/lib/canvas-space/node-size-hints";
import {
  prepareEdgesForPersistence,
  prepareNodesForPersistence,
} from "./canvas-persistence-helpers";

export type CanvasHistoryEntry = {
  nodes: Node[];
  edges: Edge[];
  groups: CanvasGroup[];
};

export function useCanvasHistoryStack({
  getNodes,
  getEdges,
  groups,
  groupsRef,
  setNodes,
  setEdges,
  setGroups,
  setSelectedGroupId,
  setUndoRedoFunctions,
}: {
  getNodes: () => Node[];
  getEdges: () => Edge[];
  groups: CanvasGroup[];
  groupsRef: React.MutableRefObject<CanvasGroup[]>;
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
  setGroups: React.Dispatch<React.SetStateAction<CanvasGroup[]>>;
  setSelectedGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setUndoRedoFunctions: (
    undoFn: () => void,
    redoFn: () => void,
    canUndo: boolean,
    canRedo: boolean,
    snapshotFn?: () => void,
  ) => void;
}) {
  const past = useRef<CanvasHistoryEntry[]>([]);
  const future = useRef<CanvasHistoryEntry[]>([]);
  const [historyCounter, setHistoryCounter] = useState(0);

  const cloneGroups = useCallback(
    (input: CanvasGroup[]) =>
      input.map((group) => ({
        ...group,
        bounds: {
          ...group.bounds,
        },
        ...(group.nodeIds ? { nodeIds: [...group.nodeIds] } : {}),
      })),
    [],
  );

  const clearHistory = useCallback(() => {
    past.current = [];
    future.current = [];
    setHistoryCounter((c) => c + 1);
  }, []);

  const takeSnapshot = useCallback(() => {
    past.current.push({
      nodes: prepareNodesForPersistence(getNodes()),
      edges: prepareEdgesForPersistence(getEdges()),
      groups: cloneGroups(groupsRef.current),
    });
    if (past.current.length > 50) {
      past.current.shift();
    }
    future.current = [];
    setHistoryCounter((c) => c + 1);
  }, [cloneGroups, getEdges, getNodes, groupsRef]);

  const undo = useCallback(() => {
    if (past.current.length > 0) {
      future.current.push({
        nodes: prepareNodesForPersistence(getNodes()),
        edges: prepareEdgesForPersistence(getEdges()),
        groups: cloneGroups(groups),
      });
      const previous = past.current.pop()!;
      setNodes(hydrateCanvasRuntimeNodesSizeHints(previous.nodes));
      setEdges(previous.edges);
      setGroups(cloneGroups(previous.groups));
      setSelectedGroupId(null);
      setHistoryCounter((c) => c + 1);
    }
  }, [
    cloneGroups,
    getEdges,
    getNodes,
    groups,
    setEdges,
    setGroups,
    setNodes,
    setSelectedGroupId,
  ]);

  const redo = useCallback(() => {
    if (future.current.length > 0) {
      past.current.push({
        nodes: prepareNodesForPersistence(getNodes()),
        edges: prepareEdgesForPersistence(getEdges()),
        groups: cloneGroups(groups),
      });
      const next = future.current.pop()!;
      setNodes(hydrateCanvasRuntimeNodesSizeHints(next.nodes));
      setEdges(next.edges);
      setGroups(cloneGroups(next.groups));
      setSelectedGroupId(null);
      setHistoryCounter((c) => c + 1);
    }
  }, [
    cloneGroups,
    getEdges,
    getNodes,
    groups,
    setEdges,
    setGroups,
    setNodes,
    setSelectedGroupId,
  ]);

  useEffect(() => {
    setUndoRedoFunctions(
      undo,
      redo,
      past.current.length > 0,
      future.current.length > 0,
      takeSnapshot,
    );
  }, [takeSnapshot, undo, redo, historyCounter, setUndoRedoFunctions]);

  return {
    historyCounter,
    cloneGroups,
    clearHistory,
    takeSnapshot,
    undo,
    redo,
  };
}
