"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Position,
  type NodeProps,
  useReactFlow,
} from "@xyflow/react";
import {
  ImagePlus,
} from "lucide-react";
import { toast } from "sonner";
import { useEditorProperties } from "@/components/canvas-space/EditorContext";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import {
  type AnnotationExportMetadata,
  NodeImagePreviewModal,
} from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { CanvasImageNodeInputActions } from "@/components/canvas-space/CanvasImageInputActions";
import { MediaEditNodeTemplate } from "@/components/canvas-space/node-templates/MediaEditNodeTemplate";
import { buildNodeStatus } from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasImageModelRun } from "@/components/canvas-space/node-runtime/useCanvasImageModelRun";
import { useCanvasLocalImageSource } from "@/components/canvas-space/node-runtime/useCanvasLocalImageSource";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import {
  ImageEditControls,
  type ImageEditRatioOption,
} from "@/components/canvas-space/nodes/image-edit/ImageEditControls";
import { ImageEditPreview } from "@/components/canvas-space/nodes/image-edit/ImageEditPreview";
import { ImageEditToolbar } from "@/components/canvas-space/nodes/image-edit/ImageEditToolbar";
import { useImageEditOptions } from "@/components/canvas-space/nodes/image-edit/useImageEditOptions";
import { useImageEditResolvedInputs } from "@/components/canvas-space/nodes/image-edit/useImageEditResolvedInputs";
import {
  getImageEditRunDisabledReason,
  useImageEditRunner,
} from "@/components/canvas-space/nodes/image-edit/useImageEditRunner";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { useCanvasImageAssetRefresh } from "@/components/canvas-space/useCanvasImageAssetRefresh";
import { archiveCanvasImageDataUrl } from "@/lib/canvas-space/archive-image.client";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { readCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  CANVAS_RATIO_OPTIONS,
  normalizeCanvasRatio,
} from "@/lib/canvas-space/canvas-ratios";
import { getCanvasNodePositionNextToAnchor } from "@/lib/canvas-space/node-placement";
import { cn } from "@/lib/utils";

type CanvasModelNodeData = {
  label?: string;
  prompt?: string;
  image?: string;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
  imageSrc?: string | null;
  preview?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  modelId?: string;
  ratio?: string;
  generationCount?: number;
  fieldValues?: Record<string, string>;
  errorMessage?: string | null;
  isFrozen?: boolean;
  width?: number | null;
  height?: number | null;
  sizeMode?: unknown;
};

const EMPTY_FIELD_VALUES: Record<string, string> = {};
const DEFAULT_IMAGE_EDIT_NODE_SIZE = { width: 600, height: 600 };
const IMAGE_EDIT_CONNECTED_INPUT_TRAY_HEIGHT = 56;
const MIN_IMAGE_EDIT_NODE_SIZE = { width: 600, height: 600 };
const IMAGE_EDIT_IMAGE_INPUT_HANDLE_TOP = 216;

function getInitialSourceImages(nodeData: CanvasModelNodeData) {
  if (Array.isArray(nodeData.sourceImages)) {
    const images = nodeData.sourceImages.filter(
      (image): image is string =>
        typeof image === "string" && image.trim().length > 0
    );

    if (images.length > 0) {
      return images;
    }
  }

  const sourceImage = nodeData.sourceImage ?? nodeData.imageSrc ?? null;
  return sourceImage ? [sourceImage] : [];
}

function ImageEditNode({ data, selected, id }: NodeProps) {
  const nodeData = data as CanvasModelNodeData;
  const runtime = useCanvasRuntime();
  const { propertiesNodeId, setPropertiesNodeId } = useEditorProperties();
  const normalizedNodeRatio = normalizeCanvasRatio(nodeData.ratio);
  const selectedRatioId = CANVAS_RATIO_OPTIONS.includes(normalizedNodeRatio)
    ? normalizedNodeRatio
    : CANVAS_RATIO_OPTIONS[0];
  const [prompt, setPrompt] = useState(nodeData.prompt ?? "");
  const [generatedImage, setGeneratedImage] = useState<string | null>(
    nodeData.image || null
  );
  const [localSourceImages, setLocalSourceImages] = useState<string[]>(
    getInitialSourceImages(nodeData)
  );
  const [isCompareEnabled, setIsCompareEnabled] = useState(false);
  const [comparePosition, setComparePosition] = useState(50);
  const {
    isPreviewOpen,
    previewMode,
    openPreview,
    closePreview,
    setPreviewMode,
  } = useCanvasImagePreviewState();
  const [isPromptFocused, setIsPromptFocused] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState(
    nodeData.modelId
  );
  const {
    imageModels,
    defaultModelId,
    selectedModel,
    modelSearch,
    setModelSearch,
    ratioOptions,
    selectedRatio: initialRatio,
  } = useImageEditOptions({
    models: runtime.models,
    selectedModelId,
    selectedRatioId,
  });
  const [selectedRatio, setSelectedRatio] =
    useState<ImageEditRatioOption>(initialRatio);
  const lastDataPromptRef = useRef(nodeData.prompt);
  const canvasEdges = useCanvasNodeActiveEdges(id, {
    direction: "incoming",
    targetHandle: "text-in",
  });
  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } =
    useReactFlow();

  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const fallbackTitle = `Image Edit #${displayId}`;
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
  });
  const title = titleState.title;
  const fieldValues = nodeData.fieldValues ?? EMPTY_FIELD_VALUES;
  const imageAsset = readCanvasImageAssetRef(nodeData.imageAsset);
  const runLifecycle = useCanvasNodeRunLifecycle();
  const isGenerating = runLifecycle.status === "running";
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "imageEdit",
    data: data as Record<string, unknown>,
  });
  const nodeStatus = buildNodeStatus({
    runStatus: runLifecycle.status,
    errorMessage: runLifecycle.errorMessage ?? nodeData.errorMessage,
  });
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const runImageModel = useCanvasImageModelRun({
    nodeId: id,
    runImageModel: runtime.runImageModel,
    runLifecycle,
  });
  const {
    hasUpstreamText,
    promptValue,
    connectedImageInputItems,
    activeSourceImages,
    activeSourceImage,
  } = useImageEditResolvedInputs({
    nodeId: id,
    canvasEdges,
    prompt,
    localSourceImages,
  });
  const hasConnectedImageInputs = connectedImageInputItems.length > 0;
  const imageEditDefaultSize = {
    width: DEFAULT_IMAGE_EDIT_NODE_SIZE.width,
    height:
      DEFAULT_IMAGE_EDIT_NODE_SIZE.height +
      (hasConnectedImageInputs ? IMAGE_EDIT_CONNECTED_INPUT_TRAY_HEIGHT : 0),
  };
  const shouldRespectPersistedSize = nodeData.sizeMode === "manual";
  const { onResizeStart, sizeStyle } = useCanvasNodeResize({
    id,
    size: shouldRespectPersistedSize
      ? {
          width: nodeData.width,
          height: nodeData.height,
        }
      : imageEditDefaultSize,
    defaultSize: imageEditDefaultSize,
    minSize: MIN_IMAGE_EDIT_NODE_SIZE,
  });
  const shouldLockPromptWheel = isPromptFocused && !hasUpstreamText;
  const previewImage = generatedImage || activeSourceImage;
  const canCompare = Boolean(activeSourceImage && generatedImage);
  const hasLocalSourceImage = localSourceImages.length > 0;
  const canManageLocalSourceImage =
    hasLocalSourceImage && !hasConnectedImageInputs;
  const runDisabledReason = getImageEditRunDisabledReason({
    isRunning: isGenerating,
    prompt: promptValue,
    hasUpstreamText,
    hasSourceImage: Boolean(activeSourceImage),
    model: selectedModel,
  });

  const setLocalSourceImage = useCallback((image: string | null) => {
    setLocalSourceImages(image ? [image] : []);
  }, []);

  const handleResolvedImageAsset = useCallback(
    (resolved: { imageUrl: string; imageAsset: CanvasImageAssetRef }) => {
      setGeneratedImage(resolved.imageUrl);
      updateNodeData(id, {
        image: resolved.imageUrl,
        preview: resolved.imageUrl,
        imageSrc: resolved.imageUrl,
        imageAsset: resolved.imageAsset,
        errorMessage: null,
      });
    },
    [id, updateNodeData]
  );
  const { refreshImageAsset } = useCanvasImageAssetRefresh({
    imageAsset,
    onResolved: handleResolvedImageAsset,
    enabled: Boolean(imageAsset),
  });
  const clearImageEditSourceOutput = useCallback(
    () => {
      setGeneratedImage(null);
      return {
        image: null,
        preview: null,
        imageSrc: null,
        imageAsset: null,
        errorMessage: null,
      };
    },
    []
  );
  const { fileInputProps, openFilePicker } = useCanvasLocalImageSource({
    onResolved: ({ dataUrl }) => {
      setLocalSourceImage(dataUrl);
      updateNodeData(id, {
        ...clearImageEditSourceOutput(),
        sourceImage: dataUrl,
        sourceImages: [dataUrl],
      });
    },
  });
  const { handleRunCurrentNode, handleRunToHere } = useImageEditRunner({
    nodeId: id,
    prompt,
    hasUpstreamText,
    activeSourceImages,
    selectedModel,
    selectedRatioId: selectedRatio.id,
    fieldValues,
    isFrozen,
    isRunning: isGenerating,
    wasCancelled: runLifecycle.wasLatestRunCancelled,
    runImageModel,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    setGeneratedImage,
    getEdges,
    getNodes,
    setEdges,
    setNodes,
  });

  useEffect(() => {
    if (shouldRespectPersistedSize) {
      return;
    }

    const nextPatch: Partial<CanvasModelNodeData> = {};
    if (nodeData.width !== imageEditDefaultSize.width) {
      nextPatch.width = imageEditDefaultSize.width;
    }
    if (nodeData.height !== imageEditDefaultSize.height) {
      nextPatch.height = imageEditDefaultSize.height;
    }
    if (nodeData.sizeMode !== "auto") {
      nextPatch.sizeMode = "auto";
    }

    if (Object.keys(nextPatch).length > 0) {
      updateNodeData(id, nextPatch);
    }
  }, [
    id,
    imageEditDefaultSize.height,
    imageEditDefaultSize.width,
    nodeData.height,
    nodeData.sizeMode,
    nodeData.width,
    shouldRespectPersistedSize,
    updateNodeData,
  ]);

  useEffect(() => {
    if (nodeData.prompt !== lastDataPromptRef.current) {
      lastDataPromptRef.current = nodeData.prompt;
      setPrompt(nodeData.prompt ?? "");
    }
  }, [nodeData.prompt]);

  useEffect(() => {
    if (nodeData.modelId && nodeData.modelId !== selectedModelId) {
      setSelectedModelId(nodeData.modelId);
    }
  }, [nodeData.modelId, selectedModelId]);

  useEffect(() => {
    if (!selectedModelId && defaultModelId) {
      setSelectedModelId(defaultModelId);
    }
  }, [defaultModelId, selectedModelId]);

  useEffect(() => {
    const nextRatio = ratioOptions.find(
      (ratio) => ratio.id === normalizeCanvasRatio(nodeData.ratio)
    );
    if (nextRatio && nextRatio.id !== selectedRatio.id) {
      setSelectedRatio(nextRatio);
    }
  }, [nodeData.ratio, ratioOptions, selectedRatio.id]);

  useEffect(() => {
    setComparePosition(50);
  }, [activeSourceImage, generatedImage]);

  useEffect(() => {
    if (!canCompare && isCompareEnabled) {
      setIsCompareEnabled(false);
    }
  }, [canCompare, isCompareEnabled]);

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "imageEdit", data: data as Record<string, unknown> },
        "img-in"
      );
      if (frozenOutput) return frozenOutput;

      return await handleRunToHere(context);
    });
  }, [data, handleRunCurrentNode, handleRunToHere, id]);

  const updateParameterData = (patch: Partial<CanvasModelNodeData>) => {
    updateNodeData(id, { ...patch, errorMessage: null });
  };

  const handleDelete = useCanvasNodeDelete(id, {
    onBeforeDelete: runLifecycle.cancelActiveRun,
  });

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
        type: "imageEdit",
        data: data as Record<string, unknown>,
      })
    );
  };

  const handlePromptChange = (value: string) => {
    lastDataPromptRef.current = value;
    setPrompt(value);
    updateParameterData({ prompt: value });
  };

  const handleModelChange = (modelId: string) => {
    setSelectedModelId(modelId);
    updateParameterData({ modelId });
  };

  const handleRatioChange = (ratio: ImageEditRatioOption) => {
    setSelectedRatio(ratio);
    updateParameterData({ ratio: ratio.id });
  };

  const openImageModal = (mode: "view" | "annotate") => {
    if (!previewImage) return;
    openPreview(mode);
  };

  const handleToggleCompare = () => {
    if (!isCompareEnabled) {
      setComparePosition(50);
    }
    setIsCompareEnabled((value) => !value);
  };

  const handleSaveAnnotatedImage = (
    imageDataUrl: string,
    _metadata: AnnotationExportMetadata
  ) => {
    setPreviewMode("view");
    if (generatedImage) {
      setGeneratedImage(imageDataUrl);
      updateNodeData(id, {
        image: imageDataUrl,
        preview: imageDataUrl,
        imageSrc: imageDataUrl,
        imageAsset: null,
        errorMessage: null,
      });
      void archiveCanvasImageDataUrl({
        imageDataUrl,
        fileName: `${title}-annotated.png`,
        source: "tool_output",
      })
        .then((archived) => {
          setGeneratedImage(archived.imageUrl);
          updateNodeData(id, {
            image: archived.imageUrl,
            preview: archived.imageUrl,
            imageSrc: archived.imageUrl,
            imageAsset: archived.imageAsset,
          });
        })
        .catch(() => {});
      return;
    }

    setLocalSourceImage(imageDataUrl);
    updateNodeData(id, {
      ...clearImageEditSourceOutput(),
      sourceImage: imageDataUrl,
      sourceImages: [imageDataUrl],
    });
    void archiveCanvasImageDataUrl({
      imageDataUrl,
      fileName: `${title}-annotated.png`,
      source: "tool_output",
    })
      .then((archived) => {
        setLocalSourceImage(archived.imageUrl);
        updateNodeData(id, {
          sourceImage: archived.imageUrl,
          sourceImageAsset: archived.imageAsset,
          sourceImages: [archived.imageUrl],
          sourceImageAssets: [archived.imageAsset],
        });
      })
      .catch(() => {});
  };

  const handleRemoveSourceImage = () => {
    setLocalSourceImage(null);
    updateNodeData(id, {
      ...clearImageEditSourceOutput(),
      sourceImage: null,
      sourceImages: [],
      imageSrc: null,
      preview: null,
    });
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
      anchorType: sourceNode?.type ?? "imageEdit",
      gap: 96,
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

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.runCurrent.matcher,
        action: () => {
          void handleRunCurrentNode();
        },
        disabled: isGenerating,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.freeze.matcher,
        action: handleToggleFreeze,
        disabled: !isFrozen && !canFreeze,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.upload.matcher,
        action: openFilePicker,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.annotate.matcher,
        action: () => openImageModal("annotate"),
        disabled: !previewImage,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.view.matcher,
        action: () => openImageModal("view"),
        disabled: !previewImage,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  const imageEditPreviewSlot = (
    <ImageEditPreview
      isGenerating={isGenerating}
      generatedImage={generatedImage}
      activeSourceImage={activeSourceImage}
      activeSourceImages={activeSourceImages}
      imageAsset={imageAsset}
      isCompareEnabled={isCompareEnabled}
      canCompare={canCompare}
      comparePosition={comparePosition}
      onComparePositionChange={setComparePosition}
      onToggleCompare={handleToggleCompare}
      onRefreshImageAsset={() => {
        void refreshImageAsset();
      }}
      topRightActions={
        <CanvasImageNodeInputActions
          hasImage={Boolean(activeSourceImage)}
          canReplace={!hasConnectedImageInputs}
          canRemove={canManageLocalSourceImage}
          disabled={isGenerating}
          onUpload={openFilePicker}
          onReplace={openFilePicker}
          onRemove={handleRemoveSourceImage}
          removeAriaLabel="Remove source image"
        />
      }
    />
  );

  const imageEditControlsSlot = (
    <ImageEditControls
      connectedImageInputItems={connectedImageInputItems}
      promptValue={promptValue}
      hasUpstreamText={hasUpstreamText}
      shouldLockPromptWheel={shouldLockPromptWheel}
      onPromptChange={handlePromptChange}
      onPromptFocus={() => setIsPromptFocused(true)}
      onPromptBlur={() => setIsPromptFocused(false)}
      imageModels={imageModels}
      selectedModel={selectedModel}
      modelSearch={modelSearch}
      onModelSearchChange={setModelSearch}
      onModelChange={handleModelChange}
      selectedRatio={selectedRatio}
      ratios={ratioOptions}
      onRatioChange={handleRatioChange}
      propertiesOpen={propertiesNodeId === id}
      onToggleProperties={() =>
        setPropertiesNodeId(propertiesNodeId === id ? null : id)
      }
      connectedInputTrayHeight={IMAGE_EDIT_CONNECTED_INPUT_TRAY_HEIGHT}
      isGenerating={isGenerating}
      canRun={runDisabledReason === null}
      disabledReason={runDisabledReason}
      onRun={() => {
        void handleRunToHere();
      }}
      onCancel={runLifecycle.cancelActiveRun}
    />
  );

  return (
    <div
      className="pointer-events-auto relative"
      data-canvas-node-image-input-actions=""
      data-testid="canvas-node-image-edit"
    >
      <input {...fileInputProps} />
      <ImageEditToolbar
        visible={showNodeToolbar}
        isRunning={isGenerating}
        hasPreviewImage={Boolean(previewImage)}
        isFrozen={isFrozen}
        canFreeze={canFreeze}
        onRunCurrent={() => {
          void handleRunCurrentNode();
        }}
        onCancelRun={runLifecycle.cancelActiveRun}
        onToggleFreeze={handleToggleFreeze}
        onUpload={openFilePicker}
        onAnnotate={() => openImageModal("annotate")}
        onView={() => openImageModal("view")}
        onDuplicate={handleDuplicate}
        onDelete={handleDelete}
      />

      <MediaEditNodeTemplate
        title={title}
        icon={ImagePlus}
        tone="edit"
        selected={selected}
        titlePlacement="outside"
        hideHeader
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={ImagePlus}
            data-canvas-node-image-edit-title=""
          />
        }
        className="overflow-visible !border-0 !bg-transparent outline-none transition-[height] duration-200 ease-out"
        style={sizeStyle}
        bodyClassName={cn(
          "flex flex-col overflow-hidden rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
          selected ? "border-[var(--canvas-accent)]" : "border-[#2a2a2a]"
        )}
        bodyTestId="canvas-node-image-edit-body"
        status={nodeStatus}
        resizeControls={
          <CanvasResizeCorners
            variant="node"
            visible={selected}
            testIdPrefix="canvas-node-image-edit-resize"
            onResizeStart={onResizeStart}
          />
        }
        preview={imageEditPreviewSlot}
        controls={imageEditControlsSlot}
        handles={
          <>
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="img-in"
              kind="image"
              top={IMAGE_EDIT_IMAGE_INPUT_HANDLE_TOP}
            />
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="text-in"
              kind="text"
              top="78%"
            />
            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="img-out"
              kind="image"
            />
          </>
        }
      />
      <NodeImagePreviewModal
        isOpen={isPreviewOpen}
        imageSrc={previewImage}
        title={title}
        initialMode={previewMode}
        onClose={closePreview}
        onSaveAnnotatedImage={handleSaveAnnotatedImage}
        onCreateAnnotatedNode={handleCreateAnnotatedNode}
      />
    </div>
  );
}

export default React.memo(ImageEditNode);
