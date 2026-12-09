"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CanvasImageStackItem } from "@/lib/canvas-space/image-stack";

interface EditorToolContextType {
  activeTool: string;
  setActiveTool: (tool: string) => void;
}

interface EditorPropertiesContextType {
  propertiesNodeId: string | null;
  setPropertiesNodeId: (nodeId: string | null) => void;
}

interface EditorHistoryContextType {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export type StackThumbnailDragStartPayload = {
  sourceNodeId: string;
  sourceIndex: number;
  item: CanvasImageStackItem;
  clientX: number;
  clientY: number;
};

export type StackThumbnailDragPointPayload = {
  clientX: number;
  clientY: number;
};

interface EditorActionsContextType {
  setPropertiesNodeId: (nodeId: string | null) => void;
  getPropertiesNodeId: () => string | null;
  lockCanvasGroupMembership: () => void;
  releaseCanvasGroupMembership: () => void;
  takeSnapshot: () => void;
  onStackThumbnailDragStart: (payload: StackThumbnailDragStartPayload) => void;
  onStackThumbnailDragMove: (payload: StackThumbnailDragPointPayload) => void;
  onStackThumbnailDragEnd: (payload: StackThumbnailDragPointPayload) => void;
  setStackThumbnailDragHandlers: (handlers: {
    onStackThumbnailDragStart: (payload: StackThumbnailDragStartPayload) => void;
    onStackThumbnailDragMove: (payload: StackThumbnailDragPointPayload) => void;
    onStackThumbnailDragEnd: (payload: StackThumbnailDragPointPayload) => void;
  }) => void;
  setCanvasGroupMembershipHandlers: (handlers: {
    lockCanvasGroupMembership: () => void;
    releaseCanvasGroupMembership: () => void;
  }) => void;
  setUndoRedoFunctions: (
    undoFn: () => void,
    redoFn: () => void,
    cU: boolean,
    cR: boolean,
    snapshotFn?: () => void
  ) => void;
}

type EditorContextType = EditorToolContextType &
  EditorPropertiesContextType &
  EditorHistoryContextType &
  EditorActionsContextType;

const EditorToolContext = createContext<EditorToolContextType | null>(null);
const EditorPropertiesContext =
  createContext<EditorPropertiesContextType | null>(null);
const EditorHistoryContext = createContext<EditorHistoryContextType | null>(
  null
);
const EditorActionsContext = createContext<EditorActionsContextType | null>(
  null
);

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [activeTool, setActiveTool] = useState("pointer");
  const [propertiesNodeId, setPropertiesNodeId] = useState<string | null>(
    null
  );
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const propertiesNodeIdRef = useRef<string | null>(null);
  const undoFnRef = useRef<(() => void) | null>(null);
  const redoFnRef = useRef<(() => void) | null>(null);
  const snapshotFnRef = useRef<(() => void) | null>(null);
  const lockCanvasGroupMembershipFnRef = useRef<() => void>(() => {});
  const releaseCanvasGroupMembershipFnRef = useRef<() => void>(() => {});
  const stackThumbnailDragStartFnRef = useRef<
    (payload: StackThumbnailDragStartPayload) => void
  >(() => {});
  const stackThumbnailDragMoveFnRef = useRef<
    (payload: StackThumbnailDragPointPayload) => void
  >(() => {});
  const stackThumbnailDragEndFnRef = useRef<
    (payload: StackThumbnailDragPointPayload) => void
  >(() => {});

  const setPropertiesNodeIdAndRef = useCallback((nodeId: string | null) => {
    propertiesNodeIdRef.current = nodeId;
    setPropertiesNodeId(nodeId);
  }, []);

  const getPropertiesNodeId = useCallback(
    () => propertiesNodeIdRef.current,
    []
  );

  const setCanvasGroupMembershipHandlers = useCallback(
    (handlers: {
      lockCanvasGroupMembership: () => void;
      releaseCanvasGroupMembership: () => void;
    }) => {
      lockCanvasGroupMembershipFnRef.current =
        handlers.lockCanvasGroupMembership;
      releaseCanvasGroupMembershipFnRef.current =
        handlers.releaseCanvasGroupMembership;
    },
    []
  );

  const setUndoRedoFunctions = useCallback((u: () => void, r: () => void, cU: boolean, cR: boolean, snapshot?: () => void) => {
    undoFnRef.current = u;
    redoFnRef.current = r;
    if (snapshot) {
      snapshotFnRef.current = snapshot;
    }
    setCanUndo(cU);
    setCanRedo(cR);
  }, []);

  const undo = useCallback(() => {
    undoFnRef.current?.();
  }, []);

  const redo = useCallback(() => {
    redoFnRef.current?.();
  }, []);

  const takeSnapshot = useCallback(() => {
    snapshotFnRef.current?.();
  }, []);

  const lockCanvasGroupMembership = useCallback(() => {
    lockCanvasGroupMembershipFnRef.current();
  }, []);

  const releaseCanvasGroupMembership = useCallback(() => {
    releaseCanvasGroupMembershipFnRef.current();
  }, []);

  const setStackThumbnailDragHandlers = useCallback(
    (handlers: {
      onStackThumbnailDragStart: (payload: StackThumbnailDragStartPayload) => void;
      onStackThumbnailDragMove: (payload: StackThumbnailDragPointPayload) => void;
      onStackThumbnailDragEnd: (payload: StackThumbnailDragPointPayload) => void;
    }) => {
      stackThumbnailDragStartFnRef.current = handlers.onStackThumbnailDragStart;
      stackThumbnailDragMoveFnRef.current = handlers.onStackThumbnailDragMove;
      stackThumbnailDragEndFnRef.current = handlers.onStackThumbnailDragEnd;
    },
    []
  );

  const onStackThumbnailDragStart = useCallback(
    (payload: StackThumbnailDragStartPayload) => {
      stackThumbnailDragStartFnRef.current(payload);
    },
    []
  );

  const onStackThumbnailDragMove = useCallback(
    (payload: StackThumbnailDragPointPayload) => {
      stackThumbnailDragMoveFnRef.current(payload);
    },
    []
  );

  const onStackThumbnailDragEnd = useCallback(
    (payload: StackThumbnailDragPointPayload) => {
      stackThumbnailDragEndFnRef.current(payload);
    },
    []
  );

  const toolValue = useMemo(
    () => ({
      activeTool,
      setActiveTool,
    }),
    [activeTool]
  );
  const propertiesValue = useMemo(
    () => ({
      propertiesNodeId,
      setPropertiesNodeId: setPropertiesNodeIdAndRef,
    }),
    [propertiesNodeId, setPropertiesNodeIdAndRef]
  );
  const historyValue = useMemo(
    () => ({
      undo,
      redo,
      canUndo,
      canRedo,
    }),
    [canRedo, canUndo, redo, undo]
  );
  const actionsValue = useMemo(
    () => ({
      setPropertiesNodeId: setPropertiesNodeIdAndRef,
      getPropertiesNodeId,
      lockCanvasGroupMembership,
      releaseCanvasGroupMembership,
      takeSnapshot,
      onStackThumbnailDragStart,
      onStackThumbnailDragMove,
      onStackThumbnailDragEnd,
      setStackThumbnailDragHandlers,
      setCanvasGroupMembershipHandlers,
      setUndoRedoFunctions,
    }),
    [
      getPropertiesNodeId,
      lockCanvasGroupMembership,
      onStackThumbnailDragEnd,
      onStackThumbnailDragMove,
      onStackThumbnailDragStart,
      releaseCanvasGroupMembership,
      setCanvasGroupMembershipHandlers,
      setPropertiesNodeIdAndRef,
      setStackThumbnailDragHandlers,
      setUndoRedoFunctions,
      takeSnapshot,
    ]
  );

  return (
    <EditorActionsContext.Provider value={actionsValue}>
      <EditorToolContext.Provider value={toolValue}>
        <EditorPropertiesContext.Provider value={propertiesValue}>
          <EditorHistoryContext.Provider value={historyValue}>
            {children}
          </EditorHistoryContext.Provider>
        </EditorPropertiesContext.Provider>
      </EditorToolContext.Provider>
    </EditorActionsContext.Provider>
  );
}

export function useEditorTool() {
  const ctx = useContext(EditorToolContext);
  if (!ctx) {
    throw new Error("useEditorTool must be used within EditorProvider");
  }
  return ctx;
}

export function useEditorProperties() {
  const ctx = useContext(EditorPropertiesContext);
  if (!ctx) {
    throw new Error("useEditorProperties must be used within EditorProvider");
  }
  return ctx;
}

export function useEditorHistory() {
  const ctx = useContext(EditorHistoryContext);
  if (!ctx) {
    throw new Error("useEditorHistory must be used within EditorProvider");
  }
  return ctx;
}

export function useEditorActions() {
  const ctx = useContext(EditorActionsContext);
  if (!ctx) {
    throw new Error("useEditorActions must be used within EditorProvider");
  }
  return ctx;
}

export const useEditor = (): EditorContextType => {
  return {
    ...useEditorTool(),
    ...useEditorProperties(),
    ...useEditorHistory(),
    ...useEditorActions(),
  };
};
