"use client";

import { Position, NodeProps, useReactFlow, useNodesData } from '@xyflow/react';
import { cn } from "@/lib/utils";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useEditorActions } from "@/components/canvas-space/EditorContext";
import { Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import {
  CanvasImageSplitPreviewOverlay,
  CanvasImageSplitQuickActions,
} from "@/components/canvas-space/CanvasImageSplitQuickActions";
import CanvasPortHandle, {
  CANVAS_PORT_BORDER_CENTER_OFFSET,
} from "@/components/canvas-space/CanvasPortHandle";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { MediaAssetNodeTemplate } from "@/components/canvas-space/node-templates/MediaAssetNodeTemplate";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import {
  CANVAS_IMAGE_NODE_OVERLAY_CLASS,
  CanvasImageNodeInputActions,
} from "@/components/canvas-space/CanvasImageInputActions";
import {
  CanvasImageNodeTitleOverlay,
  CanvasImageNodeToolbar,
} from "@/components/canvas-space/CanvasImageNodeChrome";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useEdgesForCanvasNode } from "@/components/canvas-space/useCanvasTargetedEdges";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  type AnnotationExportMetadata,
  NodeImagePreviewModal,
} from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import { NodeAssetImagePreviewSurface } from "@/components/canvas-space/node-runtime/NodeAssetImagePreviewSurface";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasImageAssetRefresh } from "@/components/canvas-space/useCanvasImageAssetRefresh";
import { archiveCanvasImageDataUrl } from "@/lib/canvas-space/archive-image.client";
import { isSafeCanvasImageUrl } from "@/lib/canvas-space/image-persistence";
import { getCanvasNodePositionNextToAnchor } from "@/lib/canvas-space/node-placement";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  collectExistingConnectedInputs,
  getCanvasImageOutputs,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  getCanvasImageAssetRefKey,
  readCanvasImageAssetRef,
} from "@/lib/canvas-space/image-assets";
import {
  buildCanvasImageStackPatch,
  formatCanvasImageStackItemResolution,
  getCanvasImageStackItems,
  promoteCanvasImageStackItemToPrimary,
  readCanvasImageStackItemAspect,
  reorderCanvasImageStackItems,
  setCanvasImageStackPrimaryItem,
  type CanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import {
  CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
  CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
  buildCanvasImageFitNodeSize,
  fitCanvasImageNodeToAspect,
  isCanvasNodeSizeAlignedToAspect,
  shouldAutoFitCanvasImageNodeSize,
} from "@/lib/canvas-space/node-resize";
import {
  buildImageSplitAssetNodes,
  calculateImageSplitGeneratedNodePositions,
  calculateObjectContainRect,
  ImageSplitError,
  normalizeImageSplitGrid,
  splitImageIntoDataUrls,
  type ImageSplitGrid,
  type ImageSplitRect,
} from "@/lib/canvas-space/image-split";

type CanvasImageStackNodeData = Record<string, unknown> & {
  label?: string;
  width?: number | null;
  height?: number | null;
  aspect?: number | null;
  sizeMode?: unknown;
  imageAsset?: unknown;
  onStackThumbnailDragStart?: (payload: {
    sourceNodeId: string;
    sourceIndex: number;
    item: CanvasImageStackItem;
    clientX: number;
    clientY: number;
  }) => void;
  onStackThumbnailDragMove?: (payload: {
    clientX: number;
    clientY: number;
  }) => void;
  onStackThumbnailDragEnd?: (payload: {
    clientX: number;
    clientY: number;
  }) => void;
};

const DEFAULT_IMAGE_FRAME_NODE_SIZE = { width: 280, height: 280 };
const MIN_IMAGE_FRAME_NODE_SIZE = CANVAS_IMAGE_FRAME_FIT_MIN_SIZE;

function ImageFrameNode({ data, selected, id }: NodeProps) {
  const {
    takeSnapshot,
    onStackThumbnailDragStart: contextStackDragStart,
    onStackThumbnailDragMove: contextStackDragMove,
    onStackThumbnailDragEnd: contextStackDragEnd,
  } = useEditorActions();
  const nodeData = data as CanvasImageStackNodeData;
  const imageItems = getCanvasImageStackItems(nodeData);
  const primaryImage = imageItems[0] ?? null;
  const primaryAspect =
    readCanvasImageStackItemAspect(primaryImage) ??
    (typeof nodeData.aspect === "number" && Number.isFinite(nodeData.aspect)
      ? nodeData.aspect
      : null);
  const { onResizeStart, sizeStyle } = useCanvasNodeResize({
    id,
    size: {
      width: nodeData.width,
      height: nodeData.height,
    },
    defaultSize: DEFAULT_IMAGE_FRAME_NODE_SIZE,
    minSize: MIN_IMAGE_FRAME_NODE_SIZE,
    maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
    aspectRatio: primaryAspect,
  });
  const { updateNodeData, setNodes, setEdges, getNodes } = useReactFlow();
  const previewSurfaceRef = useRef<HTMLDivElement | null>(null);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [splitGrid, setSplitGrid] = useState<ImageSplitGrid>(2);
  const [visibleImageRect, setVisibleImageRect] =
    useState<ImageSplitRect | null>(null);
  const [isCreatingSplitNodes, setIsCreatingSplitNodes] = useState(false);
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const imageSrc = primaryImage?.imageSrc ?? null;
  const imageAsset = readCanvasImageAssetRef(nodeData.imageAsset);
  const imageAssetKey = getCanvasImageAssetRefKey(imageAsset);
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "imageFrame",
    data: nodeData,
  });
  const stackDropPreview =
    nodeData.stackDropPreview === "armed"
      ? "armed"
      : nodeData.stackDropPreview === "candidate"
        ? "candidate"
        : null;
  const isStackDropSource = nodeData.isStackDropSource === true;
  const {
    isPreviewOpen,
    previewMode,
    previewImageIndex,
    openPreview,
    closePreview,
    setPreviewMode,
  } = useCanvasImagePreviewState();
  const displayId = id.split('-').pop()?.substring(0, 4) || '1';
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle: `Image Frame #${displayId}`,
    updateNodeData,
  });
  const title = titleState.title;
  const canvasEdges = useEdgesForCanvasNode(id);
  const imageInputEdges = useMemo(
    () =>
      canvasEdges.filter(
        (edge) => edge.target === id && edge.targetHandle === "img-in"
      ),
    [canvasEdges, id]
  );
  const hasConnections = useMemo(
    () =>
      canvasEdges.some(
        (edge) =>
          (edge.target === id && edge.targetHandle === "img-in") ||
          (edge.source === id && edge.sourceHandle === "img-out")
      ),
    [canvasEdges, id]
  );
  const isLiveImageFrame = imageInputEdges.length > 0 && !isFrozen;
  const imageFrameStatusLabel = isLiveImageFrame ? "Live" : "Snapshot";
  const resolutionLabel = formatCanvasImageStackItemResolution(primaryImage);
  const imageMetaLabel = resolutionLabel
    ? `${imageFrameStatusLabel} • ${resolutionLabel}`
    : imageFrameStatusLabel;
  const upstreamImageNodesData = useNodesData(
    imageInputEdges.map((edge) => edge.source)
  );
  const handleResolvedImageAsset = useCallback(
    (resolved: { imageUrl: string; imageAsset: CanvasImageAssetRef }) => {
      const nextItems =
        imageItems.length > 0
          ? imageItems.map((item, index) =>
              index === 0
                ? {
                    ...item,
                    imageSrc: resolved.imageUrl,
                    imageAsset: resolved.imageAsset,
                  }
                : item
            )
          : [
              {
                id: `${id}-image-1`,
                imageSrc: resolved.imageUrl,
                label: title,
                imageAsset: resolved.imageAsset,
                aspect:
                  typeof nodeData.aspect === "number" &&
                  Number.isFinite(nodeData.aspect)
                    ? nodeData.aspect
                    : null,
              },
            ];

      updateNodeData(id, {
        ...buildCanvasImageStackPatch(nextItems),
      });
    },
    [id, imageItems, nodeData.aspect, title, updateNodeData]
  );
  const { refreshImageAsset } = useCanvasImageAssetRefresh({
    imageAsset,
    onResolved: handleResolvedImageAsset,
    enabled: Boolean(imageAsset),
  });

  const handleDelete = useCanvasNodeDelete(id);

  const measureVisibleImageRect = useCallback(() => {
    const surface = previewSurfaceRef.current;
    if (!surface || !imageSrc) {
      setVisibleImageRect(null);
      return;
    }

    const containerWidth = surface.clientWidth || surface.offsetWidth;
    const containerHeight = surface.clientHeight || surface.offsetHeight;
    if (containerWidth <= 0 || containerHeight <= 0) {
      setVisibleImageRect(null);
      return;
    }

    if (primaryImage?.width && primaryImage.height) {
      setVisibleImageRect(
        calculateObjectContainRect({
          containerWidth,
          containerHeight,
          imageWidth: primaryImage.width,
          imageHeight: primaryImage.height,
        })
      );
      return;
    }

    setVisibleImageRect({
      x: 0,
      y: 0,
      width: containerWidth,
      height: containerHeight,
    });
  }, [imageSrc, primaryImage?.height, primaryImage?.width]);

  useLayoutEffect(() => {
    measureVisibleImageRect();
  }, [imageSrc, measureVisibleImageRect, nodeData.height, nodeData.width]);

  useEffect(() => {
    if (!isSplitOpen) return;
    window.addEventListener("resize", measureVisibleImageRect);
    return () => window.removeEventListener("resize", measureVisibleImageRect);
  }, [isSplitOpen, measureVisibleImageRect]);

  useEffect(() => {
    if (!selected || !imageSrc) {
      setIsSplitOpen(false);
    }
  }, [imageSrc, selected]);

  const handleCreateSplitNodes = useCallback(async () => {
    if (!imageSrc || !visibleImageRect) {
      toast.info("请先生成或连接图片后再进行切分。");
      return;
    }

    const sourceNode = getNodes().find((node) => node.id === id);
    if (!sourceNode) {
      toast.error("未能找到源节点，无法切分图片。");
      return;
    }

    setIsCreatingSplitNodes(true);
    try {
      const grid = normalizeImageSplitGrid(splitGrid);
      const slices = await splitImageIntoDataUrls({
        imageSrc,
        grid,
        visibleRect: visibleImageRect,
      });
      const sourceWidth =
        typeof nodeData.width === "number"
          ? nodeData.width
          : DEFAULT_IMAGE_FRAME_NODE_SIZE.width;
      const sourceHeight =
        typeof nodeData.height === "number"
          ? nodeData.height
          : DEFAULT_IMAGE_FRAME_NODE_SIZE.height;
      const existingSplitNodeCount = getNodes().filter((node) =>
        String(node.id).startsWith(`${id}-split-node-`)
      ).length;
      const attemptOffset =
        Math.floor(existingSplitNodeCount / Math.max(1, grid * grid)) * 48;
      const positions = calculateImageSplitGeneratedNodePositions({
        grid,
        sourceNodePosition: sourceNode.position,
        sourceNodeSize: { width: sourceWidth, height: sourceHeight },
        visibleRect: visibleImageRect,
        attemptOffset,
      });
      const splitNodes = buildImageSplitAssetNodes({
        sourceNodeId: id,
        sourceLabel: title,
        slices,
        positions,
      });

      takeSnapshot();
      setNodes((nodes) => [
        ...nodes.map((node) => ({ ...node, selected: false })),
        ...splitNodes,
      ]);
      setIsSplitOpen(false);
      toast.success(`已切分为 ${splitNodes.length} 个独立图片节点。`);

      void Promise.all(
        splitNodes.map(async (splitNode, sliceIndex) => {
          const sliceDataUrl = slices[sliceIndex]?.dataUrl;
          if (!sliceDataUrl) return null;
          const archived = await archiveCanvasImageDataUrl({
            imageDataUrl: sliceDataUrl,
            fileName: `${title}-slice-${sliceIndex + 1}.png`,
            source: "tool_output",
          });
          return { nodeId: splitNode.id, archived };
        })
      )
        .then((results) => {
          const archivedMap = new Map(
            results
              .filter(
                (
                  entry
                ): entry is {
                  nodeId: string;
                  archived: Awaited<ReturnType<typeof archiveCanvasImageDataUrl>>;
                } => Boolean(entry)
              )
              .map((entry) => [entry.nodeId, entry.archived])
          );
          if (archivedMap.size === 0) return;

          setNodes((currentNodes) =>
            currentNodes.map((node) => {
              const archived = archivedMap.get(node.id);
              if (!archived || !node.data) return node;
              const stack = getCanvasImageStackItems(
                node.data as Record<string, unknown>
              ).map((item, idx) =>
                idx === 0
                  ? {
                      ...item,
                      imageSrc: archived.imageUrl,
                      imageAsset: archived.imageAsset,
                    }
                  : item
              );
              return {
                ...node,
                data: {
                  ...node.data,
                  ...buildCanvasImageStackPatch(stack),
                },
              };
            })
          );
        })
        .catch(() => {});
    } catch (error) {
      const message =
        error instanceof ImageSplitError ? error.message : "图片切分失败，请重试。";
      toast.error(message);
    } finally {
      setIsCreatingSplitNodes(false);
    }
  }, [
    getNodes,
    id,
    imageSrc,
    nodeData.height,
    nodeData.width,
    setNodes,
    splitGrid,
    takeSnapshot,
    title,
    visibleImageRect,
  ]);

  const handleToggleFreeze = () => {
    if (isFrozen) {
      updateNodeData(id, buildCanvasUnfreezePatch());
      return;
    }

    if (!canFreeze) {
      toast.info("Run or add content before freezing this node.");
      return;
    }

    updateNodeData(
      id,
      buildCanvasFreezePatch({
        id,
        type: "imageFrame",
        data: nodeData,
      })
    );
  };

  const handleDownload = () => {
    if (!imageSrc || !isSafeCanvasImageUrl(imageSrc)) return;
    const a = document.createElement('a');
    a.href = imageSrc;
    a.download = `generated-image-${displayId}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const buildAspectFitPatch = useCallback(
    (aspect: number | null): Record<string, unknown> => {
      const shouldAutoFit = shouldAutoFitCanvasImageNodeSize(nodeData);
      const fitSize = shouldAutoFit
        ? buildCanvasImageFitNodeSize({
            aspect,
            minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
            maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
          })
        : fitCanvasImageNodeToAspect({
            aspect,
            baseSize: {
              width:
                typeof nodeData.width === "number"
                  ? nodeData.width
                  : DEFAULT_IMAGE_FRAME_NODE_SIZE.width,
              height:
                typeof nodeData.height === "number"
                  ? nodeData.height
                  : DEFAULT_IMAGE_FRAME_NODE_SIZE.height,
            },
            minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
            maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
          });

      return fitSize
        ? { ...fitSize, sizeMode: shouldAutoFit ? "auto" : "manual" }
        : {};
    },
    [nodeData]
  );

  const openImageModal = (mode: "view" | "annotate", index = 0) => {
    if (!imageItems[index]) return;
    openPreview({ mode, index });
  };

  const handleSaveAnnotatedImage = (
    imageDataUrl: string,
    metadata: AnnotationExportMetadata
  ) => {
    setPreviewMode("view");
    const targetIndex = previewImageIndex;
    const nextItems = imageItems.map((item, index) =>
      index === targetIndex
        ? {
            ...item,
            imageSrc: imageDataUrl,
            imageAsset: null,
            aspect: metadata.aspect,
            width: metadata.naturalWidth,
            height: metadata.naturalHeight,
          }
        : item
    );
    updateNodeData(id, {
      ...buildCanvasImageStackPatch(nextItems),
      imageAsset: null,
      ...buildAspectFitPatch(metadata.aspect),
    });

    void archiveCanvasImageDataUrl({
      imageDataUrl,
      fileName: `${title}-annotated.png`,
      source: "tool_output",
    })
      .then((archived) => {
        setNodes((currentNodes) =>
          currentNodes.map((node) => {
            if (node.id !== id || !node.data) return node;
            const currentStack = getCanvasImageStackItems(
              node.data as Record<string, unknown>
            );
            const updatedStack = currentStack.map((item, idx) =>
              idx === targetIndex && item.imageSrc === imageDataUrl
                ? {
                    ...item,
                    imageSrc: archived.imageUrl,
                    imageAsset: archived.imageAsset,
                  }
                : item
            );
            return {
              ...node,
              data: {
                ...node.data,
                ...buildCanvasImageStackPatch(updatedStack),
                ...(targetIndex === 0 ? { imageAsset: archived.imageAsset } : {}),
              },
            };
          })
        );
      })
      .catch(() => {});
  };

  const handleCreateAnnotatedNode = (
    imageDataUrl: string,
    metadata: AnnotationExportMetadata
  ) => {
    setPreviewMode("view");
    const sourceNode = getNodes().find((node) => node.id === id);
    const now = Date.now();
    const annotatedNodeId = `imageFrame-annotated-${now}`;
    const position = getCanvasNodePositionNextToAnchor({
      type: "imageFrame",
      anchorPosition: sourceNode?.position ?? { x: 0, y: 0 },
      anchorType: sourceNode?.type ?? "imageFrame",
      gap: 96,
    });
    const fitSize = buildCanvasImageFitNodeSize({
      aspect: metadata.aspect,
      minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
      maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
    });

    setNodes((nodes) => [
      ...nodes,
      {
        id: annotatedNodeId,
        type: "imageFrame",
        position,
        data: {
          label: `${title} - Annotated`,
          imageSrc: imageDataUrl,
          image: imageDataUrl,
          preview: imageDataUrl,
          imageAsset: null,
          aspect: metadata.aspect,
          imageWidth: metadata.naturalWidth,
          imageHeight: metadata.naturalHeight,
          ...(fitSize ? { ...fitSize, sizeMode: "auto" } : {}),
        },
      },
    ]);

    void archiveCanvasImageDataUrl({
      imageDataUrl,
      fileName: `${title}-annotated.png`,
      source: "tool_output",
    })
      .then((archived) => {
        setNodes((currentNodes) =>
          currentNodes.map((node) =>
            node.id === annotatedNodeId
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    imageSrc: archived.imageUrl,
                    image: archived.imageUrl,
                    preview: archived.imageUrl,
                    imageAsset: archived.imageAsset,
                  },
                }
              : node
          )
        );
      })
      .catch(() => {});
  };

  const handlePrimaryImageLoad = (
    event: React.SyntheticEvent<HTMLImageElement>
  ) => {
    if (!primaryImage) return;

    const width =
      event.currentTarget.naturalWidth || event.currentTarget.width || 0;
    const height =
      event.currentTarget.naturalHeight || event.currentTarget.height || 0;
    if (width <= 0 || height <= 0) return;

    const aspect = width / height;
    const hasSameDimensions =
      primaryImage.width === width &&
      primaryImage.height === height &&
      typeof primaryImage.aspect === "number" &&
      Math.abs(primaryImage.aspect - aspect) < 0.0001;
    const hasAlignedNodeSize = isCanvasNodeSizeAlignedToAspect({
      size: { width: nodeData.width, height: nodeData.height },
      aspect,
    });
    if (hasSameDimensions && hasAlignedNodeSize) return;

    updateNodeData(id, {
      ...setCanvasImageStackPrimaryItem(nodeData, {
        ...primaryImage,
        width,
        height,
        aspect,
      }),
      ...buildAspectFitPatch(aspect),
    });
  };

  useEffect(() => {
    if (isFrozen) {
      return;
    }

    for (const edge of imageInputEdges) {
      const sourceNode = upstreamImageNodesData.find(
        (node) => node.id === edge.source
      );
      const frozenImage = getFrozenCanvasNodeOutput(
        sourceNode,
        edge.targetHandle
      );
      const incomingImages = frozenImage
        ? [frozenImage]
        : getCanvasImageOutputs(sourceNode);
      const incomingImage = incomingImages[0] ?? null;
      const incomingImageAsset = readCanvasImageAssetRef(
        sourceNode?.data?.imageAsset
      );
      const incomingImageAssetKey = getCanvasImageAssetRefKey(incomingImageAsset);

      if (
        !incomingImage ||
        (incomingImage === imageSrc &&
          incomingImageAssetKey === imageAssetKey)
      ) {
        return;
      }

      const aspect = sourceNode?.data?.aspect;
      const fitSize = shouldAutoFitCanvasImageNodeSize(nodeData)
        ? buildCanvasImageFitNodeSize({
            aspect: typeof aspect === "number" ? aspect : null,
            minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
            maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
          })
        : null;
      updateNodeData(id, {
        ...buildCanvasImageStackPatch(
          incomingImages.map((image, index) => ({
            id: `${edge.source}-image-${index + 1}`,
            imageSrc: image,
            label:
              index === 0
                ? (sourceNode?.data?.label as string | undefined) ?? null
                : `Reference ${index + 1}`,
            imageAsset: index === 0 ? incomingImageAsset : null,
            aspect:
              typeof aspect === "number" && Number.isFinite(aspect)
                ? aspect
                : null,
          }))
        ),
        ...(typeof aspect === "number" && Number.isFinite(aspect)
          ? { aspect }
          : {}),
        ...(fitSize ? { ...fitSize, sizeMode: "auto" } : {}),
      });
      return;
    }
  }, [
    id,
    imageInputEdges,
    imageAssetKey,
    imageSrc,
    imageItems,
    isFrozen,
    nodeData,
    upstreamImageNodesData,
    updateNodeData,
  ]);

  useEffect(() => {
    return registerCanvasNodeRunner(id, async () => {
      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "imageFrame", data: nodeData as Record<string, unknown> },
        "img-in"
      );
      if (frozenOutput) {
        return frozenOutput;
      }

      const freshConnected = collectExistingConnectedInputs({
        targetNodeId: id,
        nodes: getNodes(),
        edges: imageInputEdges,
      });

      return freshConnected.imageInput ?? imageSrc ?? null;
    });
  }, [getNodes, id, imageInputEdges, imageSrc, nodeData]);

  const reorderImages = (fromIndex: number, toIndex: number) => {
    updateNodeData(
      id,
      buildCanvasImageStackPatch(
        reorderCanvasImageStackItems(imageItems, fromIndex, toIndex)
      )
    );
  };

  const selectPrimaryImage = (index: number) => {
    const nextItems = promoteCanvasImageStackItemToPrimary(imageItems, index);
    const nextPrimary = nextItems[0] ?? null;
    if (!nextPrimary || nextPrimary.id === primaryImage?.id) return;

    updateNodeData(
      id,
      {
        ...buildCanvasImageStackPatch(nextItems),
        imageAsset: nextPrimary.imageAsset ?? null,
        ...buildAspectFitPatch(readCanvasImageStackItemAspect(nextPrimary)),
      }
    );
  };

  const removeImage = (index: number) => {
    if (imageItems.length <= 1) return;

    updateNodeData(
      id,
      buildCanvasImageStackPatch(
        imageItems.filter((_, itemIndex) => itemIndex !== index)
      )
    );
  };

  const handleRemovePrimaryImage = () => {
    updateNodeData(id, {
      ...buildCanvasImageStackPatch([]),
      imageAsset: null,
      aspect: null,
    });
  };

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.annotate.matcher,
        action: () => openImageModal("annotate"),
        disabled: !imageSrc,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.view.matcher,
        action: () => openImageModal("view"),
        disabled: !imageSrc,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.download.matcher,
        action: handleDownload,
        disabled: !imageSrc,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.freeze.matcher,
        action: handleToggleFreeze,
        disabled: !isFrozen && !canFreeze,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  const imageFrameToolbarSlot = (
    <CanvasImageNodeToolbar
      isVisible={showNodeToolbar}
      hasImage={Boolean(imageSrc)}
      onAnnotate={() => openImageModal("annotate")}
      onView={() => openImageModal("view")}
      onDownload={handleDownload}
      onFreeze={handleToggleFreeze}
      freezeDisabled={!isFrozen && !canFreeze}
      isFrozen={isFrozen}
      onDuplicate={handleDuplicate}
      onDelete={handleDelete}
    />
  );

  const imageFramePreviewSlot = (
    <>
      <NodeAssetImagePreviewSurface
        surfaceRef={previewSurfaceRef}
        stackNodeId={id}
        items={imageItems}
        selected={selected}
        emptyLabel="连接上游图像输出"
        imageClassName={isSplitOpen ? "object-contain" : "object-cover"}
        overlay={
          isSplitOpen ? (
            <CanvasImageSplitPreviewOverlay
              grid={splitGrid}
              visibleImageRect={visibleImageRect}
            />
          ) : null
        }
        topLeftOverlay={
          <span className={cn(CANVAS_IMAGE_NODE_OVERLAY_CLASS, "resolution")}>
            {imageMetaLabel}
          </span>
        }
        topRightOverlay={
          imageSrc && !isLiveImageFrame ? (
            <CanvasImageNodeInputActions
              hasImage={Boolean(imageSrc)}
              canReplace={false}
              canRemove={Boolean(imageSrc)}
              onUpload={() => undefined}
              onRemove={handleRemovePrimaryImage}
              removeAriaLabel="Remove image"
            />
          ) : null
        }
        stackDropPreview={stackDropPreview}
        onSelectPrimary={selectPrimaryImage}
        onOpenImage={(index) => openImageModal("view", index)}
        onReorder={reorderImages}
        onRemove={removeImage}
        onPrimaryLoad={handlePrimaryImageLoad}
        onThumbnailDragStart={(index, item, event) => {
          (nodeData.onStackThumbnailDragStart ?? contextStackDragStart)({
            sourceNodeId: id,
            sourceIndex: index,
            item,
            clientX: event.clientX,
            clientY: event.clientY,
          });
        }}
        onThumbnailDragMove={(event) => {
          (nodeData.onStackThumbnailDragMove ?? contextStackDragMove)({
            clientX: event.clientX,
            clientY: event.clientY,
          });
        }}
        onThumbnailDragEnd={(event) => {
          (nodeData.onStackThumbnailDragEnd ?? contextStackDragEnd)({
            clientX: event.clientX,
            clientY: event.clientY,
          });
        }}
        onPrimaryError={() => {
          if (imageAsset) void refreshImageAsset();
        }}
      />
    </>
  );

  return (
    <div
      className={cn(
        "pointer-events-auto relative group/node transition duration-150 ease-out",
        isStackDropSource && "scale-[0.985] opacity-80"
      )}
      data-canvas-node-image=""
      data-canvas-node-connected={hasConnections ? "" : undefined}
      data-testid="canvas-node-image-frame"
    >
      <MediaAssetNodeTemplate
        title={title}
        icon={ImageIcon}
        tone="input"
        selected={selected}
        toolbar={imageFrameToolbarSlot}
        preview={imageFramePreviewSlot}
        hideHeader
        titlePlacement="outside"
        titleOverlay={
          <CanvasImageNodeTitleOverlay
            title={titleState.isEditing ? titleState.draftTitle : title}
            isEditingTitle={titleState.isEditing}
            inputRef={titleState.inputRef}
            onTitleChange={titleState.setDraftTitle}
            onTitleBlur={titleState.commitTitle}
            onTitleKeyDown={(event) => {
              if (event.key === "Enter") titleState.commitTitle();
              if (event.key === "Escape") titleState.cancelEditing();
            }}
            onTitleDoubleClick={titleState.startEditing}
          />
        }
        style={sizeStyle}
        className={cn(
          "!bg-zinc-950",
          stackDropPreview === "candidate" &&
            "border-cyan-300/75 ring-1 ring-cyan-300/25",
          stackDropPreview === "armed" &&
            "border-emerald-300 ring-2 ring-emerald-300/30"
        )}
        bodyClassName={cn(
          "relative z-10 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden bg-zinc-950 p-0",
          CANVAS_NODE_RADIUS_CLASSES.outerInset
        )}
        resizeControls={
          <CanvasResizeCorners
            variant="node"
            visible={true}
            testIdPrefix="canvas-node-image-frame-resize"
            onResizeStart={onResizeStart}
          />
        }
        handles={
          <>
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="img-in"
              kind="image"
              style={{ left: CANVAS_PORT_BORDER_CENTER_OFFSET }}
            />
            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="img-out"
              kind="image"
              style={{ right: CANVAS_PORT_BORDER_CENTER_OFFSET }}
            />
          </>
        }
      />
      <CanvasImageSplitQuickActions
        visible={selected && Boolean(imageSrc)}
        isSplitOpen={isSplitOpen}
        grid={splitGrid}
        isCreating={isCreatingSplitNodes}
        visibleImageRect={visibleImageRect}
        onToggleSplit={() => {
          measureVisibleImageRect();
          setIsSplitOpen((value) => !value);
        }}
        onGridChange={(nextGrid) =>
          setSplitGrid(normalizeImageSplitGrid(nextGrid))
        }
        onCreateSplitNodes={handleCreateSplitNodes}
      />
      <NodeImagePreviewModal
        isOpen={isPreviewOpen}
        imageSrc={imageItems[previewImageIndex]?.imageSrc ?? null}
        title={title}
        initialMode={previewMode}
        onClose={closePreview}
        onSaveAnnotatedImage={handleSaveAnnotatedImage}
        onCreateAnnotatedNode={handleCreateAnnotatedNode}
      />
    </div>
  );
}

export default React.memo(ImageFrameNode);
