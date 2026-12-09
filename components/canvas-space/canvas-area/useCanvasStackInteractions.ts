"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import { buildImageFrameNodeFromCanvasImageStackItem } from "@/lib/canvas-space/image-output-nodes";
import {
  buildCanvasImageStackPatch,
  getCanvasImageStackItems,
  isStackableCanvasImageNode,
  mergeCanvasImageStackItems,
  type CanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import { hydrateCanvasRuntimeNodeSizeHints } from "@/lib/canvas-space/node-size-hints";
import {
  applyImageStackAbsorptionToEdges,
  applyImageStackAbsorptionToNodes,
  findCanvasNodeAtFlowPoint,
  findImageStackDropTarget,
  findImageStackNodeAtFlowPoint,
  isFlowPointInsideNode,
} from "./canvas-geometry-helpers";
import { IMAGE_STACK_DROP_ARM_DELAY_MS } from "./canvas-persistence-helpers";

export type ImageStackDropPreview = {
  sourceNodeId: string;
  targetNodeId: string;
  armed: boolean;
} | null;

type ImageStackThumbnailDragState = {
  sourceNodeId: string;
  sourceIndex: number;
  item: CanvasImageStackItem;
  clientX: number;
  clientY: number;
} | null;

export function useCanvasStackInteractions({
  getNodes,
  setNodes,
  setEdges,
  setSelectedGroupId,
  setPropertiesNodeId,
  screenToFlowPosition,
  takeSnapshot,
  setStackThumbnailDragHandlers,
}: {
  getNodes: () => Node[];
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
  setSelectedGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setPropertiesNodeId: (nodeId: string | null) => void;
  screenToFlowPosition: (point: { x: number; y: number }) => {
    x: number;
    y: number;
  };
  takeSnapshot: () => void;
  setStackThumbnailDragHandlers: (handlers: {
    onStackThumbnailDragStart: (payload: {
      sourceNodeId: string;
      sourceIndex: number;
      item: CanvasImageStackItem;
      clientX: number;
      clientY: number;
    }) => void;
    onStackThumbnailDragMove: (payload: {
      clientX: number;
      clientY: number;
    }) => void;
    onStackThumbnailDragEnd: (payload: {
      clientX: number;
      clientY: number;
    }) => void;
  }) => void;
}) {
  const [imageStackDropPreview, setImageStackDropPreview] =
    useState<ImageStackDropPreview>(null);
  const [imageStackThumbnailDrag, setImageStackThumbnailDrag] =
    useState<ImageStackThumbnailDragState>(null);
  const imageStackThumbnailDragRef = useRef<ImageStackThumbnailDragState>(null);
  const imageStackDropPreviewKeyRef = useRef<string | null>(null);
  const imageStackDropPreviewTimerRef = useRef<number | null>(null);
  const pendingImageStackDropPreviewNodeRef = useRef<Node | null>(null);
  const imageStackDropPreviewFrameRef = useRef<number | null>(null);

  useEffect(() => {
    imageStackThumbnailDragRef.current = imageStackThumbnailDrag;
  }, [imageStackThumbnailDrag]);

  const clearImageStackDropPreviewTimer = useCallback(() => {
    if (imageStackDropPreviewTimerRef.current !== null) {
      window.clearTimeout(imageStackDropPreviewTimerRef.current);
      imageStackDropPreviewTimerRef.current = null;
    }
  }, []);

  const cancelQueuedImageStackDropPreview = useCallback(() => {
    pendingImageStackDropPreviewNodeRef.current = null;

    if (imageStackDropPreviewFrameRef.current !== null) {
      window.cancelAnimationFrame(imageStackDropPreviewFrameRef.current);
      imageStackDropPreviewFrameRef.current = null;
    }
  }, []);

  const clearImageStackDropPreview = useCallback(() => {
    cancelQueuedImageStackDropPreview();
    imageStackDropPreviewKeyRef.current = null;
    clearImageStackDropPreviewTimer();
    setImageStackDropPreview((currentPreview) =>
      currentPreview === null ? currentPreview : null,
    );
  }, [cancelQueuedImageStackDropPreview, clearImageStackDropPreviewTimer]);

  useEffect(
    () => () => {
      cancelQueuedImageStackDropPreview();
      clearImageStackDropPreviewTimer();
    },
    [cancelQueuedImageStackDropPreview, clearImageStackDropPreviewTimer],
  );

  const updateImageStackDropPreview = useCallback(
    (draggedNode: Node) => {
      if (!isStackableCanvasImageNode(draggedNode)) {
        clearImageStackDropPreview();
        return;
      }

      const currentNodes = getNodes();
      const existingSource = currentNodes.find(
        (node) => node.id === draggedNode.id,
      );
      const sourceNode = existingSource
        ? { ...existingSource, ...draggedNode }
        : draggedNode;
      const targetNode = findImageStackDropTarget(currentNodes, sourceNode);

      if (!targetNode) {
        clearImageStackDropPreview();
        return;
      }

      const nextKey = `${sourceNode.id}|${targetNode.id}`;
      if (imageStackDropPreviewKeyRef.current === nextKey) {
        return;
      }

      imageStackDropPreviewKeyRef.current = nextKey;
      clearImageStackDropPreviewTimer();
      setImageStackDropPreview({
        sourceNodeId: sourceNode.id,
        targetNodeId: targetNode.id,
        armed: false,
      });

      imageStackDropPreviewTimerRef.current = window.setTimeout(() => {
        if (imageStackDropPreviewKeyRef.current !== nextKey) {
          return;
        }

        setImageStackDropPreview((currentPreview) =>
          currentPreview?.sourceNodeId === sourceNode.id &&
          currentPreview.targetNodeId === targetNode.id
            ? { ...currentPreview, armed: true }
            : currentPreview,
        );
        imageStackDropPreviewTimerRef.current = null;
      }, IMAGE_STACK_DROP_ARM_DELAY_MS);
    },
    [clearImageStackDropPreview, clearImageStackDropPreviewTimer, getNodes],
  );

  const flushImageStackDropPreview = useCallback(() => {
    imageStackDropPreviewFrameRef.current = null;

    const draggedNode = pendingImageStackDropPreviewNodeRef.current;
    pendingImageStackDropPreviewNodeRef.current = null;

    if (draggedNode) {
      updateImageStackDropPreview(draggedNode);
    }
  }, [updateImageStackDropPreview]);

  const queueImageStackDropPreview = useCallback(
    (draggedNode: Node) => {
      pendingImageStackDropPreviewNodeRef.current = draggedNode;

      if (imageStackDropPreviewFrameRef.current !== null) {
        return;
      }

      imageStackDropPreviewFrameRef.current = window.requestAnimationFrame(
        flushImageStackDropPreview,
      );
    },
    [flushImageStackDropPreview],
  );

  const absorbImageNodeIntoStack = useCallback(
    (draggedNode: Node) => {
      const currentNodes = getNodes();
      const sourceNode =
        currentNodes.find((node) => node.id === draggedNode.id) ?? draggedNode;
      const targetNode = findImageStackDropTarget(currentNodes, sourceNode);

      if (!targetNode) {
        return false;
      }

      const mergedData = mergeCanvasImageStackItems(
        targetNode.data as Record<string, unknown>,
        sourceNode.data as Record<string, unknown>,
      );
      const sourceNodeId = sourceNode.id;
      const targetNodeId = targetNode.id;
      const timestamp = Date.now();

      setNodes((currentNodes) =>
        applyImageStackAbsorptionToNodes(
          currentNodes,
          sourceNodeId,
          targetNodeId,
          mergedData,
        ),
      );

      setEdges((currentEdges) =>
        applyImageStackAbsorptionToEdges(
          currentEdges,
          sourceNodeId,
          targetNodeId,
          timestamp,
        ),
      );

      setSelectedGroupId(null);
      setPropertiesNodeId(targetNodeId);
      toast.success("已合并到图片堆叠。");
      return true;
    },
    [getNodes, setEdges, setNodes, setPropertiesNodeId, setSelectedGroupId],
  );

  const onStackThumbnailDragStart = useCallback(
    (payload: {
      sourceNodeId: string;
      sourceIndex: number;
      item: CanvasImageStackItem;
      clientX: number;
      clientY: number;
    }) => {
      clearImageStackDropPreview();
      takeSnapshot();
      setImageStackThumbnailDrag(payload);
    },
    [clearImageStackDropPreview, takeSnapshot],
  );

  const onStackThumbnailDragMove = useCallback(
    (payload: { clientX: number; clientY: number }) => {
      const currentDrag = imageStackThumbnailDragRef.current;
      if (!currentDrag) {
        return;
      }

      const nextDrag = { ...currentDrag, ...payload };
      imageStackThumbnailDragRef.current = nextDrag;
      setImageStackThumbnailDrag(nextDrag);

      const flowPoint = screenToFlowPosition({
        x: payload.clientX,
        y: payload.clientY,
      });
      const targetNode = findImageStackNodeAtFlowPoint(
        getNodes(),
        flowPoint,
        currentDrag.sourceNodeId,
      );

      if (!targetNode) {
        clearImageStackDropPreview();
        return;
      }

      setImageStackDropPreview({
        sourceNodeId: currentDrag.sourceNodeId,
        targetNodeId: targetNode.id,
        armed: true,
      });
    },
    [clearImageStackDropPreview, getNodes, screenToFlowPosition],
  );

  const onStackThumbnailDragEnd = useCallback(
    (payload: { clientX: number; clientY: number }) => {
      const currentDrag = imageStackThumbnailDragRef.current;
      if (!currentDrag) {
        return;
      }

      const clientX = payload.clientX || currentDrag.clientX;
      const clientY = payload.clientY || currentDrag.clientY;
      const flowPoint = screenToFlowPosition({ x: clientX, y: clientY });
      const currentNodes = getNodes();
      const sourceNode = currentNodes.find(
        (node) => node.id === currentDrag.sourceNodeId,
      );

      clearImageStackDropPreview();
      setImageStackThumbnailDrag(null);
      imageStackThumbnailDragRef.current = null;

      if (!sourceNode) {
        return;
      }

      const sourceItems = getCanvasImageStackItems(
        sourceNode.data as Record<string, unknown>,
      );
      if (
        sourceItems.length <= 1 ||
        currentDrag.sourceIndex < 0 ||
        currentDrag.sourceIndex >= sourceItems.length
      ) {
        return;
      }

      if (isFlowPointInsideNode(sourceNode, flowPoint)) {
        return;
      }

      const targetNode = findImageStackNodeAtFlowPoint(
        currentNodes,
        flowPoint,
        sourceNode.id,
      );
      const containingNode = findCanvasNodeAtFlowPoint(
        currentNodes,
        flowPoint,
        sourceNode.id,
      );
      const extractedItem = sourceItems[currentDrag.sourceIndex];
      if (!extractedItem) {
        return;
      }

      if (targetNode) {
        setNodes((nodes) =>
          nodes.map((node) => {
            if (node.id === sourceNode.id) {
              return {
                ...node,
                selected: false,
                data: {
                  ...node.data,
                  ...buildCanvasImageStackPatch(
                    sourceItems.filter(
                      (_, index) => index !== currentDrag.sourceIndex,
                    ),
                  ),
                },
              };
            }

            if (node.id === targetNode.id) {
              return {
                ...node,
                selected: true,
                data: {
                  ...node.data,
                  ...buildCanvasImageStackPatch([
                    ...getCanvasImageStackItems(
                      node.data as Record<string, unknown>,
                    ),
                    extractedItem,
                  ]),
                },
              };
            }

            return node.selected ? { ...node, selected: false } : node;
          }),
        );
        setSelectedGroupId(null);
        setPropertiesNodeId(targetNode.id);
        toast.success("已移入目标图片堆叠。");
        return;
      }

      if (containingNode) {
        return;
      }

      const node = hydrateCanvasRuntimeNodeSizeHints(
        buildImageFrameNodeFromCanvasImageStackItem({
          sourceNodeId: sourceNode.id,
          item: extractedItem,
          position: flowPoint,
          timestamp: Date.now(),
        }),
      );

      setNodes((nodes) =>
        nodes
          .map((currentNode) =>
            currentNode.id === sourceNode.id
              ? {
                  ...currentNode,
                  selected: false,
                  data: {
                    ...currentNode.data,
                    ...buildCanvasImageStackPatch(
                      sourceItems.filter(
                        (_, index) => index !== currentDrag.sourceIndex,
                      ),
                    ),
                  },
                }
              : currentNode.selected
                ? { ...currentNode, selected: false }
                : currentNode,
          )
          .concat({ ...node, selected: true } as Node),
      );
      setSelectedGroupId(null);
      setPropertiesNodeId(node.id);
      toast.success("已拆出为独立图片节点。");
    },
    [
      clearImageStackDropPreview,
      getNodes,
      screenToFlowPosition,
      setNodes,
      setPropertiesNodeId,
      setSelectedGroupId,
    ],
  );

  useEffect(() => {
    setStackThumbnailDragHandlers({
      onStackThumbnailDragStart,
      onStackThumbnailDragMove,
      onStackThumbnailDragEnd,
    });
  }, [
    onStackThumbnailDragEnd,
    onStackThumbnailDragMove,
    onStackThumbnailDragStart,
    setStackThumbnailDragHandlers,
  ]);

  return {
    imageStackDropPreview,
    clearImageStackDropPreview,
    queueImageStackDropPreview,
    absorbImageNodeIntoStack,
  };
}
