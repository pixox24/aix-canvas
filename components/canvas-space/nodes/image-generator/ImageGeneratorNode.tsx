"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Position,
  type Edge,
  type Node,
  type NodeProps,
  useReactFlow,
} from "@xyflow/react";
import { toast } from "sonner";
import CanvasNodeShell from "@/components/canvas-space/CanvasNodeShell";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { useEditorProperties } from "@/components/canvas-space/EditorContext";
import { useCanvasImageAssetRefresh } from "@/components/canvas-space/useCanvasImageAssetRefresh";
import { archiveCanvasImageDataUrl } from "@/lib/canvas-space/archive-image.client";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  NodeImagePreviewModal,
  type AnnotationExportMetadata,
} from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { buildNodeStatus } from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import {
  createCanvasNodeRunContext,
  registerCanvasNodeRunner,
} from "@/components/canvas-space/runtime/node-runners";
import { readCanvasVisualQaRunStatus } from "@/components/canvas-space/canvas-visual-qa-bridge";
import type { CanvasNodeRunContext } from "@/components/canvas-space/runtime/node-runners";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { readCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
} from "@/lib/canvas-space/run-modes";
import { getCanvasNodePositionNextToAnchor } from "@/lib/canvas-space/node-placement";
import {
  buildImageGeneratorDataPatch,
  clampImageGeneratorCount,
  normalizeImageGeneratorNodeData,
} from "@/lib/canvas-space/image-generator-schema";
import { cn } from "@/lib/utils";
import { ImageGeneratorControls } from "@/components/canvas-space/nodes/image-generator/ImageGeneratorControls";
import { ImageGeneratorPreview } from "@/components/canvas-space/nodes/image-generator/ImageGeneratorPreview";
import { ImageGeneratorToolbar } from "@/components/canvas-space/nodes/image-generator/ImageGeneratorToolbar";
import {
  ImageIcon,
  useImageGeneratorOptions,
} from "@/components/canvas-space/nodes/image-generator/useImageGeneratorOptions";
import { useImageGeneratorResolvedInputs } from "@/components/canvas-space/nodes/image-generator/useImageGeneratorResolvedInputs";
import { useImageGeneratorRunner } from "@/components/canvas-space/nodes/image-generator/useImageGeneratorRunner";

const DEFAULT_IMAGE_NODE_SIZE = { width: 600, height: 600 };
const MIN_IMAGE_NODE_SIZE = { width: 600, height: 600 };

type ImageGeneratorFlowNode = Node<Record<string, unknown>>;
type ImageGeneratorFlowEdge = Edge<Record<string, unknown>>;

function ImageGeneratorNode({ data, selected, id }: NodeProps) {
  const nodeData = normalizeImageGeneratorNodeData(data);
  const runtime = useCanvasRuntime();
  const { propertiesNodeId, setPropertiesNodeId } = useEditorProperties();
  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } =
    useReactFlow<ImageGeneratorFlowNode, ImageGeneratorFlowEdge>();
  const { onResizeStart, sizeStyle } = useCanvasNodeResize({
    id,
    size: {
      width: nodeData.width,
      height: nodeData.height,
    },
    defaultSize: DEFAULT_IMAGE_NODE_SIZE,
    minSize: MIN_IMAGE_NODE_SIZE,
  });
  const {
    imageModels,
    filteredModels,
    selectedModel,
    modelSearch,
    setModelSearch,
    ratioOptions,
    selectedRatio,
  } = useImageGeneratorOptions({
    models: runtime.models,
    selectedModelId: nodeData.modelId,
    selectedRatioId: nodeData.ratio,
  });
  const [isPromptFocused, setIsPromptFocused] = useState(false);
  const {
    isPreviewOpen,
    previewMode,
    openPreview,
    closePreview,
    setPreviewMode,
  } = useCanvasImagePreviewState();
  const [generatedImage, setGeneratedImage] = useState<string | null>(
    nodeData.image
  );
  const imageAsset = readCanvasImageAssetRef(nodeData.imageAsset);
  const runLifecycle = useCanvasNodeRunLifecycle();
  const visualQaRunStatus = readCanvasVisualQaRunStatus(data);
  const isRunning =
    runLifecycle.status === "running" || visualQaRunStatus === "running";
  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const fallbackTitle = `Image Generator #${displayId}`;
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
  });
  const resolvedInputs = useImageGeneratorResolvedInputs({
    nodeId: id,
    localPrompt: nodeData.prompt,
  });
  const shouldLockPromptWheel =
    isPromptFocused && resolvedInputs.isPromptEditable;
  const fieldValues = useMemo(
    () => nodeData.fieldValues,
    [nodeData.fieldValues]
  );
  const handlePrimaryImageGenerated = useCallback(
    (imageUrl: string, resultImageAsset: CanvasImageAssetRef | null) => {
      setGeneratedImage(imageUrl);
      updateNodeData(id, {
        image: imageUrl,
        imageAsset: resultImageAsset,
        errorMessage: null,
      });
    },
    [id, updateNodeData]
  );
  const { refreshImageAsset } = useCanvasImageAssetRefresh({
    imageAsset,
    onResolved: (resolved) => {
      handlePrimaryImageGenerated(resolved.imageUrl, resolved.imageAsset);
    },
    enabled: Boolean(imageAsset),
  });
  const runner = useImageGeneratorRunner({
    id,
    model: selectedModel,
    configuredPrompt: nodeData.prompt,
    resolvedPrompt: resolvedInputs.resolvedPrompt,
    promptSource: resolvedInputs.promptSource,
    ratio: nodeData.ratio,
    generationCount: nodeData.generationCount,
    fieldValues,
    isFrozen: nodeData.isFrozen,
    getNodes,
    setNodes,
    getEdges,
    setEdges,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    runImageModel: runtime.runImageModel,
    startRun: runLifecycle.startRun,
    finishRun: runLifecycle.finishRun,
    finishRunPartial: runLifecycle.finishRunPartial,
    failRun: runLifecycle.failRun,
    isLatestRun: runLifecycle.isLatestRun,
    isRunning,
    onPrimaryImageGenerated: handlePrimaryImageGenerated,
    onError: (message) => toast.error(message),
  });
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const isFrozen = nodeData.isFrozen;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "image",
    data: nodeData,
  });
  const nodeStatus = buildNodeStatus({
    runStatus: visualQaRunStatus ?? runLifecycle.status,
    errorMessage: runLifecycle.errorMessage ?? nodeData.errorMessage,
  });

  useEffect(() => {
    setGeneratedImage(nodeData.image);
  }, [nodeData.image]);

  const updateParameterData = useCallback(
    (patch: Parameters<typeof buildImageGeneratorDataPatch>[0]) => {
      updateNodeData(id, {
        type: "image",
        sourceMode: "generate",
        ...buildImageGeneratorDataPatch(patch),
        errorMessage: null,
      });
    },
    [id, updateNodeData]
  );

  const handleDelete = useCanvasNodeDelete(id, {
    onBeforeDelete: runLifecycle.cancelActiveRun,
  });

  const handleToggleFreeze = useCallback(() => {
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
        type: "image",
        data: nodeData,
      })
    );
  }, [canFreeze, id, isFrozen, nodeData, updateNodeData]);

  const openImageModal = useCallback(
    (mode: "view" | "annotate") => {
      if (!generatedImage) return;
      openPreview(mode);
    },
    [generatedImage, openPreview]
  );

  const handleSaveAnnotatedImage = useCallback(
    (imageDataUrl: string, _metadata: AnnotationExportMetadata) => {
      setPreviewMode("view");
      setGeneratedImage(imageDataUrl);
      updateNodeData(id, {
        image: imageDataUrl,
        imageAsset: null,
        errorMessage: null,
      });

      void archiveCanvasImageDataUrl({
        imageDataUrl,
        fileName: `${titleState.title}-annotated.png`,
        source: "tool_output",
      })
        .then((archived) => {
          setGeneratedImage(archived.imageUrl);
          updateNodeData(id, {
            image: archived.imageUrl,
            imageAsset: archived.imageAsset,
          });
        })
        .catch(() => {});
    },
    [id, setPreviewMode, titleState.title, updateNodeData]
  );

  const handleCreateAnnotatedNode = useCallback(
    (imageDataUrl: string, metadata: AnnotationExportMetadata) => {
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

      setNodes((nodes) => [
        ...nodes,
        {
          id: annotatedNodeId,
          type: "imageFrame",
          position,
          data: {
            label: `${titleState.title} - Annotated`,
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
        fileName: `${titleState.title}-annotated.png`,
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
    },
    [getNodes, id, setNodes, setPreviewMode, titleState.title]
  );

  const handleRunCurrentNode = useCallback(
    () => runner.runCurrent(),
    [runner]
  );
  const handleRunToHere = useCallback(
    (context?: CanvasNodeRunContext) => runner.runToHere(context),
    [runner]
  );

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput =
        nodeData.isFrozen &&
        nodeData.frozenOutputKind === "image" &&
        nodeData.frozenOutput
          ? nodeData.frozenOutput
          : null;

      if (frozenOutput) return frozenOutput;

      return await handleRunToHere(
        context ?? createCanvasNodeRunContext(id, "to-node")
      );
    });
  }, [handleRunCurrentNode, handleRunToHere, id, nodeData]);

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.runCurrent.matcher,
        action: () => void handleRunCurrentNode(),
        disabled: isRunning,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.freeze.matcher,
        action: handleToggleFreeze,
        disabled: !isFrozen && !canFreeze,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.annotate.matcher,
        action: () => openImageModal("annotate"),
        disabled: !generatedImage,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.view.matcher,
        action: () => openImageModal("view"),
        disabled: !generatedImage,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  return (
    <div
      className="pointer-events-auto relative"
      data-testid="canvas-node-image"
    >
      <ImageGeneratorToolbar
        visible={showNodeToolbar}
        isRunning={isRunning}
        hasImage={Boolean(generatedImage)}
        isFrozen={isFrozen}
        canFreeze={canFreeze}
        onRunCurrent={() => void handleRunCurrentNode()}
        onCancelRun={runLifecycle.cancelActiveRun}
        onToggleFreeze={handleToggleFreeze}
        onAnnotate={() => openImageModal("annotate")}
        onView={() => openImageModal("view")}
        onDuplicate={handleDuplicate}
        onDelete={handleDelete}
      />

      <CanvasNodeShell
        title={titleState.title}
        icon={ImageIcon}
        tone="generate"
        selected={selected}
        hideHeader
        titlePlacement="outside"
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={ImageIcon}
            data-canvas-node-image-pilot-title=""
          />
        }
        className="overflow-visible !border-0 !bg-transparent outline-none"
        style={sizeStyle}
        bodyClassName="overflow-visible"
        bodyTestId="canvas-node-image-body"
        status={nodeStatus}
        resizeControls={
          <CanvasResizeCorners
            variant="node"
            visible={selected}
            testIdPrefix="canvas-node-image-resize"
            onResizeStart={onResizeStart}
          />
        }
        handles={
          <>
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="text-in"
              kind="text"
              top="77.5%"
            />

            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="img-out"
              kind="image"
            />
          </>
        }
      >
        <div
          data-canvas-node-image-pilot-card=""
          className={cn(
            "relative flex aspect-square h-full min-h-[600px] w-full flex-col overflow-visible rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
            selected ? "border-[var(--canvas-accent)]" : "border-[#2a2a2a]"
          )}
        >
          <ImageGeneratorPreview
            imageUrl={generatedImage}
            imageAsset={imageAsset}
            isRunning={isRunning}
            onRefreshAsset={() => void refreshImageAsset()}
          />
          <ImageGeneratorControls
            promptValue={resolvedInputs.promptDisplayValue}
            copyValue={resolvedInputs.promptDisplayValue}
            promptEditable={resolvedInputs.isPromptEditable}
            promptPlaceholder={
              resolvedInputs.hasTextConnection
                ? resolvedInputs.hasResolvedUpstreamText
                  ? "Receiving input from upstream..."
                  : "Connected upstream text is empty"
                : "Describe the image you want to generate..."
            }
            shouldLockPromptWheel={shouldLockPromptWheel}
            onPromptChange={(value) => updateParameterData({ prompt: value })}
            onPromptFocus={() => setIsPromptFocused(true)}
            onPromptBlur={() => setIsPromptFocused(false)}
            generationCount={nodeData.generationCount}
            onGenerationCountChange={(value) =>
              updateParameterData({
                generationCount: clampImageGeneratorCount(value),
              })
            }
            imageModels={imageModels}
            filteredModels={filteredModels}
            selectedModel={selectedModel}
            modelSearch={modelSearch}
            onModelSearchChange={setModelSearch}
            onModelChange={(modelId) => updateParameterData({ modelId })}
            ratioOptions={ratioOptions}
            selectedRatio={selectedRatio}
            onRatioChange={(ratio) => updateParameterData({ ratio: ratio.id })}
            propertiesOpen={propertiesNodeId === id}
            onToggleProperties={() =>
              setPropertiesNodeId(propertiesNodeId === id ? null : id)
            }
            isRunning={isRunning}
            canRun={runner.canRun}
            disabledReason={runner.disabledReason}
            onRun={() => void handleRunToHere()}
            onCancel={runLifecycle.cancelActiveRun}
          />
        </div>
      </CanvasNodeShell>

      <NodeImagePreviewModal
        isOpen={isPreviewOpen}
        imageSrc={generatedImage}
        title={titleState.title}
        initialMode={previewMode}
        onClose={closePreview}
        onSaveAnnotatedImage={handleSaveAnnotatedImage}
        onCreateAnnotatedNode={handleCreateAnnotatedNode}
      />
    </div>
  );
}

export default memo(ImageGeneratorNode);
