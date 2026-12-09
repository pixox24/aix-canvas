"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Position, NodeProps, useReactFlow } from '@xyflow/react';
import { useEditorActions } from "@/components/canvas-space/EditorContext";
import { Image as ImageIcon } from 'lucide-react';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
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
  CanvasImageNodeInputActions,
  CANVAS_IMAGE_NODE_OVERLAY_CLASS,
} from "@/components/canvas-space/CanvasImageInputActions";
import {
  CanvasImageNodeTitleOverlay,
  CanvasImageNodeToolbar,
} from "@/components/canvas-space/CanvasImageNodeChrome";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  type AnnotationExportMetadata,
  NodeImagePreviewModal,
} from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import { NodeAssetImagePreviewSurface } from "@/components/canvas-space/node-runtime/NodeAssetImagePreviewSurface";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasLocalImageSource } from "@/components/canvas-space/node-runtime/useCanvasLocalImageSource";
import { archiveCanvasImageDataUrl } from "@/lib/canvas-space/archive-image.client";
import { isSafeCanvasImageUrl } from "@/lib/canvas-space/image-persistence";
import { getCanvasNodePositionNextToAnchor } from "@/lib/canvas-space/node-placement";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import {
  buildCanvasImageStackPatch,
  createCanvasImageStackItem,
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
  CANVAS_INTRINSIC_IMAGE_MIN_SIZE,
  CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
  buildCanvasImageFitNodeSize,
  buildCanvasImageAssetNodeSize,
  calculateCanvasImageAssetNodeLiveProportionalSize,
  calculateCanvasImageAssetNodeProportionalSize,
  fitCanvasImageAssetNodeToAspect,
  isCanvasImageAssetNodeSizeAlignedToAspect,
  readCanvasImageAspectFromDimensions,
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

const DEFAULT_UPLOADED_IMAGE_NODE_SIZE = { width: 400, height: 400 };
const MIN_UPLOADED_IMAGE_NODE_SIZE = CANVAS_INTRINSIC_IMAGE_MIN_SIZE;
const IMAGE_ASSET_RESOLUTION_LABEL_MIN_WIDTH = 240;

function readImageDimensions(source: string) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const image = new Image();
    image.onload = () => {
      resolve({
        width: image.naturalWidth || image.width || 0,
        height: image.naturalHeight || image.height || 0,
      });
    };
    image.onerror = () => resolve({ width: 0, height: 0 });
    image.src = source;
  });
}

function UploadedImageNode({ data, selected, id }: NodeProps) {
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
    defaultSize: DEFAULT_UPLOADED_IMAGE_NODE_SIZE,
    minSize: MIN_UPLOADED_IMAGE_NODE_SIZE,
    maxSize: CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
    aspectRatio: primaryAspect,
    proportionalResize: calculateCanvasImageAssetNodeLiveProportionalSize,
    finalizeProportionalResize: calculateCanvasImageAssetNodeProportionalSize,
  });
  const imageSrc = primaryImage?.imageSrc ?? null;
  const {
    isPreviewOpen,
    previewMode,
    previewImageIndex,
    openPreview,
    closePreview,
    setPreviewMode,
  } = useCanvasImagePreviewState();
  const displayId = id.split('-').pop()?.substring(0, 4) || '1';
  const previewSurfaceRef = useRef<HTMLDivElement | null>(null);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [splitGrid, setSplitGrid] = useState<ImageSplitGrid>(2);
  const [visibleImageRect, setVisibleImageRect] =
    useState<ImageSplitRect | null>(null);
  const [isCreatingSplitNodes, setIsCreatingSplitNodes] = useState(false);
  
  const { updateNodeData, setNodes, setEdges, getNodes } = useReactFlow();
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle: `Image Asset #${displayId}`,
    updateNodeData,
  });
  const title = titleState.title;
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const outgoingImageEdges = useCanvasNodeActiveEdges(id, {
    direction: "outgoing",
    sourceHandle: "img-out",
  });
  const isFrozen = nodeData.isFrozen === true;
  const hasConnections = outgoingImageEdges.length > 0;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "imageAsset",
    data: nodeData,
  });
  const stackDropPreview =
    nodeData.stackDropPreview === "armed"
      ? "armed"
      : nodeData.stackDropPreview === "candidate"
        ? "candidate"
        : null;
  const isStackDropSource = nodeData.isStackDropSource === true;
  const resolution =
    formatCanvasImageStackItemResolution(primaryImage) ?? "Resolution pending";
  const shouldShowResolutionLabel =
    typeof nodeData.width === "number"
      ? nodeData.width > IMAGE_ASSET_RESOLUTION_LABEL_MIN_WIDTH
      : true;
  const persistedNodeData = { type: "imageAsset" as const };

  const measureVisibleImageRect = useCallback(() => {
    const surface = previewSurfaceRef.current;
    if (!surface || !primaryImage?.width || !primaryImage.height) {
      setVisibleImageRect(null);
      return;
    }

    const containerWidth = surface.clientWidth || surface.offsetWidth;
    const containerHeight = surface.clientHeight || surface.offsetHeight;
    if (containerWidth <= 0 || containerHeight <= 0) {
      setVisibleImageRect(null);
      return;
    }

    setVisibleImageRect(
      calculateObjectContainRect({
        containerWidth,
        containerHeight,
        imageWidth: primaryImage.width,
        imageHeight: primaryImage.height,
      })
    );
  }, [primaryImage?.height, primaryImage?.width]);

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

  const handleDelete = useCanvasNodeDelete(id);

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
        type: "imageAsset",
        data: nodeData,
      })
    );
  };

  const handleReplaceClick = () => {
    openFilePicker();
  };

  const buildAspectFitPatch = useCallback(
    (aspect: number | null): Record<string, unknown> => {
      const shouldAutoFit = shouldAutoFitCanvasImageNodeSize(nodeData);
      const fitSize = shouldAutoFit
        ? buildCanvasImageAssetNodeSize({
            aspect,
            maxSize: CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
          })
        : fitCanvasImageAssetNodeToAspect({
            aspect,
            baseSize: {
              width:
                typeof nodeData.width === "number"
                  ? nodeData.width
                  : DEFAULT_UPLOADED_IMAGE_NODE_SIZE.width,
              height:
                typeof nodeData.height === "number"
                  ? nodeData.height
                  : DEFAULT_UPLOADED_IMAGE_NODE_SIZE.height,
            },
            minSize: MIN_UPLOADED_IMAGE_NODE_SIZE,
            maxSize: CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
          });

      return fitSize
        ? { ...fitSize, sizeMode: shouldAutoFit ? "auto" : "manual" }
        : {};
    },
    [nodeData]
  );

  const { fileInputProps, openFilePicker } = useCanvasLocalImageSource({
    onResolved: async ({ dataUrl, file, imageAsset }) => {
      const dimensions = await readImageDimensions(dataUrl);
      const aspect = readCanvasImageAspectFromDimensions(dimensions);
      const nextItem = createCanvasImageStackItem({
        id: primaryImage?.id ?? `${id}-image-${Date.now()}`,
        imageSrc: dataUrl,
        label: file.name || primaryImage?.label || title,
        imageAsset: imageAsset ?? null,
        aspect,
        width: dimensions.width || null,
        height: dimensions.height || null,
        mimeType: file.type,
        bytes: file.size,
        createdAt: new Date().toISOString(),
      });

      updateNodeData(id, {
        ...persistedNodeData,
        ...setCanvasImageStackPrimaryItem(nodeData, nextItem),
        ...buildAspectFitPatch(aspect),
      });
    },
  });

  const openImageModal = (mode: "view" | "annotate", index = 0) => {
    if (!imageItems[index]) return;
    openPreview({ mode, index });
  };

  const handleDownload = () => {
    if (!imageSrc || !isSafeCanvasImageUrl(imageSrc)) return;

    const link = document.createElement("a");
    link.href = imageSrc;
    link.download = `image-asset-${displayId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
      ...persistedNodeData,
      ...buildCanvasImageStackPatch(nextItems),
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
      anchorType: sourceNode?.type ?? "image",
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

  const handleCreateSplitNodes = useCallback(async () => {
    if (!imageSrc || !visibleImageRect) {
      toast.info("Add an image before splitting.");
      return;
    }

    const sourceNode = getNodes().find((node) => node.id === id);
    if (!sourceNode) {
      toast.error("Could not create split nodes.");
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
          : DEFAULT_UPLOADED_IMAGE_NODE_SIZE.width;
      const sourceHeight =
        typeof nodeData.height === "number"
          ? nodeData.height
          : DEFAULT_UPLOADED_IMAGE_NODE_SIZE.height;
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
        error instanceof ImageSplitError
          ? error.message
          : "Could not create split nodes.";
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
    const hasAlignedNodeSize = isCanvasImageAssetNodeSizeAlignedToAspect({
      size: { width: nodeData.width, height: nodeData.height },
      aspect,
    });
    if (hasSameDimensions && hasAlignedNodeSize) return;

    updateNodeData(id, {
      ...persistedNodeData,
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
    return registerCanvasNodeRunner(id, async () => {
      const frozenOutput = getFrozenCanvasNodeOutput(
        {
          id,
          type: "imageAsset",
          data: data as Record<string, unknown>,
        },
        "img-in"
      );

      return frozenOutput ?? imageSrc ?? null;
    });
  }, [data, id, imageSrc]);

  const reorderImages = (fromIndex: number, toIndex: number) => {
    updateNodeData(
      id,
      {
        ...persistedNodeData,
        ...buildCanvasImageStackPatch(
          reorderCanvasImageStackItems(imageItems, fromIndex, toIndex)
        ),
      }
    );
  };

  const selectPrimaryImage = (index: number) => {
    const nextItems = promoteCanvasImageStackItemToPrimary(imageItems, index);
    const nextPrimary = nextItems[0] ?? null;
    if (!nextPrimary || nextPrimary.id === primaryImage?.id) return;

    updateNodeData(
      id,
      {
        ...persistedNodeData,
        ...buildCanvasImageStackPatch(nextItems),
        ...buildAspectFitPatch(readCanvasImageStackItemAspect(nextPrimary)),
      }
    );
  };

  const removeImage = (index: number) => {
    if (imageItems.length <= 1) return;

    updateNodeData(
      id,
      {
        ...persistedNodeData,
        ...buildCanvasImageStackPatch(
          imageItems.filter((_, itemIndex) => itemIndex !== index)
        ),
      }
    );
  };

  const handleRemovePrimaryImage = () => {
    updateNodeData(id, {
      ...persistedNodeData,
      ...buildCanvasImageStackPatch([]),
      aspect: null,
    });
  };

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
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
        matcher: CANVAS_ACTION_SHORTCUTS.annotate.matcher,
        action: () => openImageModal("annotate"),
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

  const uploadedImageToolbarSlot = (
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

  const uploadedImagePreviewSlot = (
    <>
      <NodeAssetImagePreviewSurface
        surfaceRef={previewSurfaceRef}
        stackNodeId={id}
        items={imageItems}
        selected={selected}
        emptyLabel="Upload an image"
        imageClassName="object-contain"
        topLeftOverlay={
          shouldShowResolutionLabel ? (
            <span className={cn(CANVAS_IMAGE_NODE_OVERLAY_CLASS, "resolution")}>
              {resolution}
            </span>
          ) : null
        }
        topRightOverlay={
          <CanvasImageNodeInputActions
            hasImage={Boolean(imageSrc)}
            canRemove={Boolean(imageSrc)}
            onUpload={openFilePicker}
            onReplace={handleReplaceClick}
            onRemove={handleRemovePrimaryImage}
            removeAriaLabel="Remove image"
          />
        }
        overlay={
          isSplitOpen ? (
            <CanvasImageSplitPreviewOverlay
              grid={splitGrid}
              visibleImageRect={visibleImageRect}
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
      data-canvas-node-image-input-actions=""
      data-canvas-node-connected={hasConnections ? "" : undefined}
      data-testid="canvas-node-image-asset"
    >
      <MediaAssetNodeTemplate
        title={title}
        icon={ImageIcon}
        tone="input"
        selected={selected}
        toolbar={uploadedImageToolbarSlot}
        preview={uploadedImagePreviewSlot}
        style={sizeStyle}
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
            testIdPrefix="canvas-node-image-asset-resize"
            onResizeStart={onResizeStart}
          />
        }
        handles={
          <>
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
      <input {...fileInputProps} />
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

export default React.memo(UploadedImageNode);
