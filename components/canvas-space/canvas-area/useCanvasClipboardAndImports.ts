"use client";

import type React from "react";
import { useCallback, useEffect, useRef } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import {
  archiveCanvasImageBlob,
  archiveCanvasImageDataUrl,
} from "@/lib/canvas-space/archive-image.client";
import {
  buildImportedImageNode,
  commitImportedImageArchivedSource,
  commitImportedImagePersistentSource,
  findFirstImageFile,
  findSupportedImageFiles,
  hasSupportedImageTransferItem,
  validateCanvasImageImportFile,
} from "@/lib/canvas-space/image-import";
import {
  appendCanvasImageStackItem,
  createCanvasImageStackItem,
  type CanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import { buildImageToolsLocalImagePatch } from "@/lib/canvas-space/image-tools";
import {
  CANVAS_NODE_CLIPBOARD_MIME,
  createCanvasNodeClipboardPayload,
  duplicateCanvasClipboardPayload,
  parseCanvasNodeClipboardPayload,
  type CanvasNodeClipboardPayload,
} from "@/lib/canvas-space/node-duplication";
import {
  hydrateCanvasRuntimeNodeSizeHints,
  hydrateCanvasRuntimeNodesSizeHints,
} from "@/lib/canvas-space/node-size-hints";
import {
  collectReferencedMediaIds,
  hydrateCanvasNodesFromCacheSync,
  hydrateCanvasState,
  localBlobManager,
  type LocalBlobLeaseScope,
} from "@/lib/local-store";
import {
  createClipboardEdgeIdFactory,
  createClipboardNodeIdFactory,
  createImageObjectUrlPreview,
  findSelectedImageToolsNode,
  findSelectedStackableImageNode,
  readFileAsDataUrl,
  revokeImageObjectUrlPreview,
} from "./canvas-geometry-helpers";
import {
  prepareNodesForPersistence,
  readImageObjectUrlDimensionsWithinBudget,
  shouldIgnoreCanvasShortcut,
} from "./canvas-persistence-helpers";

export function useCanvasClipboardAndImports({
  getNodes,
  getEdges,
  setNodes,
  setEdges,
  setSelectedGroupId,
  setActiveTool,
  setPropertiesNodeId,
  closeContextMenuState,
  screenToFlowPosition,
  takeSnapshot,
  evaluateDuplicateNodeCount,
  blobLeaseScopeRef,
}: {
  getNodes: () => Node[];
  getEdges: () => Edge[];
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
  setSelectedGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setActiveTool: (tool: string) => void;
  setPropertiesNodeId: (nodeId: string | null) => void;
  closeContextMenuState: () => void;
  screenToFlowPosition: (point: { x: number; y: number }) => {
    x: number;
    y: number;
  };
  takeSnapshot: () => void;
  evaluateDuplicateNodeCount: (count: number) =>
    | { allowed: true; warning: string | null }
    | { allowed: false; message: string };
  blobLeaseScopeRef: React.MutableRefObject<LocalBlobLeaseScope | null>;
}) {
  const nodeClipboardRef = useRef<CanvasNodeClipboardPayload | null>(null);
  const pendingNodePasteFallbackRef = useRef(false);
  const nodePasteFallbackTimerRef = useRef<number | null>(null);

  const addImportedImageNode = useCallback(
    async (
      file: File,
      clientPoint?: { x: number; y: number },
      label = "图片素材",
    ) => {
      const validation = validateCanvasImageImportFile(file);
      if (!validation.ok) {
        toast.error(validation.message);
        return false;
      }

      const preview = createImageObjectUrlPreview(file);
      const previewSource = preview?.objectUrl ?? null;
      if (!previewSource) {
        toast.error("无法生成图片预览。");
        return false;
      }

      const screenPoint = clientPoint ?? {
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      };

      const position = screenToFlowPosition(screenPoint);
      const now = Date.now();
      const nodeId = `image-imported-${now}`;
      const createdAt = new Date(now).toISOString();
      const dimensionHint =
        await readImageObjectUrlDimensionsWithinBudget(previewSource);

      takeSnapshot();
      setNodes((currentNodes) => [
        ...currentNodes.map((node) =>
          node.selected ? { ...node, selected: false } : node,
        ),
        hydrateCanvasRuntimeNodeSizeHints(
          buildImportedImageNode({
            id: nodeId,
            imageDataUrl: previewSource,
            isPendingPersistentImageSrc: true,
            position,
            label,
            aspect: dimensionHint?.aspect ?? null,
            width: dimensionHint?.width ?? null,
            height: dimensionHint?.height ?? null,
            mimeType: file.type,
            bytes: file.size,
            createdAt,
          }),
        ),
      ]);
      setSelectedGroupId(null);
      setActiveTool("pointer");
      closeContextMenuState();
      toast.success("已添加图片到画布。");

      void (async () => {
        try {
          const imageDataUrl = await readFileAsDataUrl(file);
          setNodes((currentNodes) =>
            currentNodes.map((node) =>
              node.id === nodeId && node.data && typeof node.data === "object"
                ? {
                    ...node,
                    data: commitImportedImagePersistentSource({
                      data: node.data as Record<string, unknown>,
                      previewUrl: previewSource,
                      imageDataUrl,
                      keepPending: true,
                    }),
                  }
                : node,
            ),
          );
          revokeImageObjectUrlPreview(preview);

          try {
            const archived = await archiveCanvasImageDataUrl({
              imageDataUrl,
              fileName: file.name || label,
            });
            setNodes((currentNodes) =>
              currentNodes.map((node) =>
                node.id === nodeId && node.data && typeof node.data === "object"
                  ? {
                      ...node,
                      data: commitImportedImageArchivedSource({
                        data: node.data as Record<string, unknown>,
                        currentSourceUrl: imageDataUrl,
                        archived,
                      }),
                    }
                  : node,
              ),
            );
          } catch {
            setNodes((currentNodes) =>
              currentNodes.map((node) =>
                node.id === nodeId && node.data && typeof node.data === "object"
                  ? {
                      ...node,
                      data: commitImportedImagePersistentSource({
                        data: node.data as Record<string, unknown>,
                        previewUrl: imageDataUrl,
                        imageDataUrl,
                      }),
                    }
                  : node,
              ),
            );
          }
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "读取图片文件失败。";
          toast.error(message);
        } finally {
          revokeImageObjectUrlPreview(preview);
        }
      })();
      return true;
    },
    [
      closeContextMenuState,
      screenToFlowPosition,
      setActiveTool,
      setNodes,
      setSelectedGroupId,
      takeSnapshot,
    ],
  );

  const appendImportedImagesToSelectedStack = useCallback(
    async (files: readonly File[], label = "参考图片") => {
      if (files.length === 0) {
        return false;
      }

      const targetNode = findSelectedStackableImageNode(getNodes());
      if (!targetNode) {
        return false;
      }

      const items: CanvasImageStackItem[] = [];
      const pendingPreviews: Array<{
        itemId: string;
        file: File;
        preview: { objectUrl: string };
      }> = [];
      const now = Date.now();

      for (const [index, file] of files.entries()) {
        const validation = validateCanvasImageImportFile(file);
        if (!validation.ok) {
          toast.error(validation.message);
          pendingPreviews.forEach(({ preview }) =>
            revokeImageObjectUrlPreview(preview),
          );
          return true;
        }

        const preview = createImageObjectUrlPreview(file);
        if (!preview) {
          toast.error("无法生成图片预览。");
          pendingPreviews.forEach(({ preview: previousPreview }) =>
            revokeImageObjectUrlPreview(previousPreview),
          );
          return true;
        }

        const itemId = `${targetNode.id}-image-${now}-${index}`;
        pendingPreviews.push({ itemId, file, preview });
        items.push(
          createCanvasImageStackItem({
            id: itemId,
            imageSrc: preview.objectUrl,
            label: file.name || label,
            isPendingPersistentImageSrc: true,
            aspect: null,
            width: null,
            height: null,
            mimeType: file.type,
            bytes: file.size,
            createdAt: new Date(now + index).toISOString(),
          }),
        );
      }

      takeSnapshot();
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id === targetNode.id
            ? {
                ...node,
                data: items.reduce<Record<string, unknown>>(
                  (data, item) => ({
                    ...data,
                    ...appendCanvasImageStackItem(data, item),
                  }),
                  node.data ? { ...node.data } : {},
                ),
              }
            : node,
        ),
      );
      setSelectedGroupId(null);
      setActiveTool("pointer");
      closeContextMenuState();
      toast.success(
        files.length === 1
          ? "图片已加入当前堆叠。"
          : `已将 ${files.length} 张图片加入当前堆叠。`,
      );

      for (const pending of pendingPreviews) {
        void (async () => {
          try {
            const imageDataUrl = await readFileAsDataUrl(pending.file);
            setNodes((currentNodes) =>
              currentNodes.map((node) =>
                node.id === targetNode.id &&
                node.data &&
                typeof node.data === "object"
                  ? {
                      ...node,
                      data: commitImportedImagePersistentSource({
                        data: node.data as Record<string, unknown>,
                        previewUrl: pending.preview.objectUrl,
                        imageDataUrl,
                        keepPending: true,
                      }),
                    }
                  : node,
              ),
            );
            revokeImageObjectUrlPreview(pending.preview);

            try {
              const archived = await archiveCanvasImageDataUrl({
                imageDataUrl,
                fileName: pending.file.name || label,
              });
              setNodes((currentNodes) =>
                currentNodes.map((node) =>
                  node.id === targetNode.id &&
                  node.data &&
                  typeof node.data === "object"
                    ? {
                        ...node,
                        data: commitImportedImageArchivedSource({
                          data: node.data as Record<string, unknown>,
                          currentSourceUrl: imageDataUrl,
                          archived,
                        }),
                      }
                    : node,
                ),
              );
            } catch {
              setNodes((currentNodes) =>
                currentNodes.map((node) =>
                  node.id === targetNode.id &&
                  node.data &&
                  typeof node.data === "object"
                    ? {
                        ...node,
                        data: commitImportedImagePersistentSource({
                          data: node.data as Record<string, unknown>,
                          previewUrl: imageDataUrl,
                          imageDataUrl,
                        }),
                      }
                    : node,
                ),
              );
            }
          } catch (error) {
            const message =
              error instanceof Error ? error.message : "读取图片文件失败。";
            toast.error(message);
          } finally {
            revokeImageObjectUrlPreview(pending.preview);
          }
        })();
      }
      return true;
    },
    [
      closeContextMenuState,
      getNodes,
      setActiveTool,
      setNodes,
      setSelectedGroupId,
      takeSnapshot,
    ],
  );

  const updateSelectedImageToolsLocalImage = useCallback(
    async (file: File) => {
      const selectedImageToolsNode = findSelectedImageToolsNode(getNodes());

      if (!selectedImageToolsNode) {
        return false;
      }

      const validation = validateCanvasImageImportFile(file);
      if (!validation.ok) {
        toast.error(validation.message);
        return true;
      }

      let archived: Awaited<ReturnType<typeof archiveCanvasImageBlob>>;
      try {
        archived = await archiveCanvasImageBlob({
          blob: file,
          fileName: file.name,
          source: "upload",
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "读取图片文件失败。";
        toast.error(message);
        return true;
      }

      blobLeaseScopeRef.current?.retain(archived.imageAsset.mediaAssetId);
      takeSnapshot();
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id === selectedImageToolsNode.id
            ? {
                ...node,
                data: {
                  ...node.data,
                  ...buildImageToolsLocalImagePatch({
                    dataUrl: archived.imageUrl,
                    mimeType: archived.mimeType ?? file.type,
                    bytes: archived.bytes ?? file.size,
                  }),
                  localImageAsset: archived.imageAsset,
                },
              }
            : node,
        ),
      );
      setSelectedGroupId(null);
      setActiveTool("pointer");
      toast.success("已更新图像工具原图。");
      return true;
    },
    [
      blobLeaseScopeRef,
      getNodes,
      setActiveTool,
      setNodes,
      setSelectedGroupId,
      takeSnapshot,
    ],
  );

  const pasteCanvasNodeClipboard = useCallback(
    (payload: CanvasNodeClipboardPayload) => {
      if (payload.nodes.length === 0) {
        return false;
      }

      const limitResult = evaluateDuplicateNodeCount(payload.nodes.length);
      if (!limitResult.allowed) {
        toast.error(limitResult.message);
        return true;
      }

      const timestamp = String(Date.now());
      const result = duplicateCanvasClipboardPayload({
        payload,
        idFactory: createClipboardNodeIdFactory(timestamp),
        edgeIdFactory: createClipboardEdgeIdFactory(timestamp),
      });
      if (result.nodes.length === 0) {
        return false;
      }

      blobLeaseScopeRef.current?.retainMany(
        collectReferencedMediaIds(result.nodes),
      );
      const syncHydrated = hydrateCanvasNodesFromCacheSync(
        result.nodes,
        (mediaId, variant) =>
          localBlobManager.getCachedMediaUrl(mediaId, variant),
      );
      const resultNodes = hydrateCanvasRuntimeNodesSizeHints(
        syncHydrated.nodes,
      );

      takeSnapshot();
      setNodes((currentNodes) => [
        ...currentNodes.map((node) =>
          node.selected ? { ...node, selected: false } : node,
        ),
        ...resultNodes,
      ]);
      setEdges((currentEdges) => [...currentEdges, ...result.edges]);
      setSelectedGroupId(null);
      setActiveTool("pointer");
      closeContextMenuState();
      setPropertiesNodeId(
        resultNodes.length === 1 ? resultNodes[0].id : null,
      );
      if (limitResult.warning) {
        toast.warning(limitResult.warning);
      }

      if (syncHydrated.hasUnresolved) {
        const pastedIds = new Set(resultNodes.map((node) => node.id));
        void hydrateCanvasState(
          {
            version: 2,
            savedAt: new Date().toISOString(),
            nodes: resultNodes as any,
            edges: [],
          },
          (uri) => localBlobManager.resolveUri(uri),
        )
          .then((hydrated) => {
            const hydratedById = new Map(
              hydrated.nodes.map((node) => [node.id, node.data]),
            );
            setNodes((currentNodes) =>
              currentNodes.map((node) => {
                if (!pastedIds.has(node.id)) {
                  return node;
                }
                const nextData = hydratedById.get(node.id);
                return nextData
                  ? { ...node, data: { ...node.data, ...nextData } }
                  : node;
              }),
            );
          })
          .catch(() => {});
      }

      return true;
    },
    [
      blobLeaseScopeRef,
      closeContextMenuState,
      evaluateDuplicateNodeCount,
      setActiveTool,
      setEdges,
      setNodes,
      setPropertiesNodeId,
      setSelectedGroupId,
      takeSnapshot,
    ],
  );

  const copySelectedCanvasNodes = useCallback(() => {
    const payload = createCanvasNodeClipboardPayload({
      nodes: prepareNodesForPersistence(getNodes()),
      edges: getEdges(),
    });

    if (!payload) {
      return null;
    }

    nodeClipboardRef.current = payload;
    return payload;
  }, [getEdges, getNodes]);

  const clearScheduledNodePasteFallback = useCallback(() => {
    if (nodePasteFallbackTimerRef.current !== null) {
      window.clearTimeout(nodePasteFallbackTimerRef.current);
      nodePasteFallbackTimerRef.current = null;
    }

    pendingNodePasteFallbackRef.current = false;
  }, []);

  const scheduleNodePasteFallback = useCallback(() => {
    if (!nodeClipboardRef.current) {
      return false;
    }

    clearScheduledNodePasteFallback();
    pendingNodePasteFallbackRef.current = true;
    nodePasteFallbackTimerRef.current = window.setTimeout(() => {
      nodePasteFallbackTimerRef.current = null;

      if (!pendingNodePasteFallbackRef.current || !nodeClipboardRef.current) {
        return;
      }

      pendingNodePasteFallbackRef.current = false;
      pasteCanvasNodeClipboard(nodeClipboardRef.current);
    }, 80);
    return true;
  }, [clearScheduledNodePasteFallback, pasteCanvasNodeClipboard]);

  useEffect(() => {
    const handleCopy = (event: ClipboardEvent) => {
      if (shouldIgnoreCanvasShortcut(event)) {
        return;
      }

      const payload = copySelectedCanvasNodes();
      if (!payload) {
        return;
      }

      event.clipboardData?.setData(
        CANVAS_NODE_CLIPBOARD_MIME,
        JSON.stringify(payload),
      );
      event.preventDefault();
    };

    const handlePaste = (event: ClipboardEvent) => {
      if (shouldIgnoreCanvasShortcut(event)) {
        return;
      }

      clearScheduledNodePasteFallback();

      const items = event.clipboardData?.items;
      const files = Array.from(items ?? [])
        .map((item) => item.getAsFile())
        .filter((file): file is File => Boolean(file));
      const imageFiles = findSupportedImageFiles(files);
      const imageFile = imageFiles[0] ?? null;

      if (imageFile) {
        pendingNodePasteFallbackRef.current = false;
        event.preventDefault();
        void (async () => {
          const didAppendToStack = await appendImportedImagesToSelectedStack(
            imageFiles,
            "图片素材",
          );
          if (didAppendToStack) {
            return;
          }

          const didUpdateImageTools =
            await updateSelectedImageToolsLocalImage(imageFile);
          if (!didUpdateImageTools) {
            await addImportedImageNode(imageFile, undefined, "图片素材");
          }
        })();
        return;
      }

      const rawCanvasPayload =
        event.clipboardData?.getData(CANVAS_NODE_CLIPBOARD_MIME) ?? null;
      const canvasPayload =
        parseCanvasNodeClipboardPayload(rawCanvasPayload) ??
        nodeClipboardRef.current;

      if (canvasPayload && pasteCanvasNodeClipboard(canvasPayload)) {
        pendingNodePasteFallbackRef.current = false;
        event.preventDefault();
      }
    };

    window.addEventListener("copy", handleCopy);
    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("copy", handleCopy);
      window.removeEventListener("paste", handlePaste);
      clearScheduledNodePasteFallback();
    };
  }, [
    addImportedImageNode,
    appendImportedImagesToSelectedStack,
    clearScheduledNodePasteFallback,
    copySelectedCanvasNodes,
    pasteCanvasNodeClipboard,
    updateSelectedImageToolsLocalImage,
  ]);

  const handleDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      const hasImage =
        hasSupportedImageTransferItem(Array.from(event.dataTransfer.items)) ||
        Boolean(findFirstImageFile(Array.from(event.dataTransfer.files)));

      if (!hasImage) {
        return;
      }

      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    [],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      const imageFiles = findSupportedImageFiles(
        Array.from(event.dataTransfer.files),
      );
      const imageFile = imageFiles[0] ?? null;

      if (!imageFile) {
        return;
      }

      event.preventDefault();
      void (async () => {
        const didAppendToStack = await appendImportedImagesToSelectedStack(
          imageFiles,
          "图片素材",
        );
        if (didAppendToStack) {
          return;
        }

        await addImportedImageNode(
          imageFile,
          { x: event.clientX, y: event.clientY },
          "图片素材",
        );
      })();
    },
    [addImportedImageNode, appendImportedImagesToSelectedStack],
  );

  return {
    copySelectedCanvasNodes,
    scheduleNodePasteFallback,
    handleDragOver,
    handleDrop,
  };
}
