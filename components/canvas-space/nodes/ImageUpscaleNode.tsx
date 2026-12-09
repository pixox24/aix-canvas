"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Position, type NodeProps, useReactFlow } from "@xyflow/react";
import { Maximize2, Upload } from "lucide-react";
import { toast } from "sonner";
import CanvasResonanceLoader from "@/components/canvas-space/CanvasResonanceLoader";
import CanvasImageComparePreview from "@/components/canvas-space/CanvasImageComparePreview";
import { CanvasImageNodeInputActions } from "@/components/canvas-space/CanvasImageInputActions";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { MediaTransformNodeTemplate } from "@/components/canvas-space/node-templates/MediaTransformNodeTemplate";
import {
  NodePillControlGroup,
  NodePillInput,
  NodePillRunButton,
  NodePillSelect,
} from "@/components/canvas-space/node-runtime/NodePillControls";
import {
  buildNodeStatus,
  NodeEmptyState,
  NodeLoadingState,
} from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import { NodeImagePreviewModal } from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import { NodeMediaPreviewFrame } from "@/components/canvas-space/node-runtime/NodeMediaPreviewFrame";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import {
  NodePrimaryToolbarActions,
  NodeToolbarAction,
} from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasLocalImageSource } from "@/components/canvas-space/node-runtime/useCanvasLocalImageSource";
import { useCanvasMediaTransformRun } from "@/components/canvas-space/node-runtime/useCanvasMediaTransformRun";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import {
  registerCanvasNodeRunner,
} from "@/components/canvas-space/runtime/node-runners";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { useCanvasImageAssetRefresh } from "@/components/canvas-space/useCanvasImageAssetRefresh";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  resolveCanvasLodImageSrc,
  useCanvasLowDetailMode,
} from "@/components/canvas-space/useCanvasViewportLod";
import { useMediaTransformResolvedImage } from "@/components/canvas-space/nodes/media-transform/useMediaTransformResolvedImage";
import { useMediaTransformRunner } from "@/components/canvas-space/nodes/media-transform/useMediaTransformRunner";
import {
  buildMediaTransformClearLocalImagePatch,
  buildMediaTransformUploadedLocalImagePatch,
  useMediaTransformNodeState,
} from "@/components/canvas-space/nodes/media-transform/useMediaTransformNodeState";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { readCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  IMAGE_UPSCALE_DEFAULT_PRESET,
  IMAGE_UPSCALE_MAX_RESOLUTION,
  IMAGE_UPSCALE_PRESET_RESOLUTIONS,
  computeImageUpscaleScaleFactor,
  isImageUpscalePreset,
  looksLikeImageUpscaleResolutionField,
  resolveImageUpscaleResolution,
  type ImageUpscalePreset,
  type ImageUpscaleResolutionMode,
} from "@/lib/canvas-space/image-upscale";
import {
  filterCanvasModelsByTemplateType,
  getDefaultCanvasModelIdByTemplateType,
} from "@/lib/canvas-space/model-capabilities";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import type {
  FrontendModelConfig,
  FrontendModelField,
} from "@/lib/model-config";
import { cn } from "@/lib/utils";
import OptimizedImage from "@/components/shared/OptimizedImage";

type ImageUpscaleNodeData = {
  label?: string;
  modelId?: string;
  localImage?: string | null;
  localImageMimeType?: string | null;
  localImageBytes?: number | null;
  localImageWidth?: number | null;
  localImageHeight?: number | null;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
  image?: string | null;
  preview?: string | null;
  imageSrc?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  fieldValues?: Record<string, string>;
  resolutionMode?: ImageUpscaleResolutionMode;
  resolutionPreset?: ImageUpscalePreset;
  customResolution?: string | null;
  sourceWidth?: number | null;
  sourceHeight?: number | null;
  errorMessage?: string | null;
  isFrozen?: boolean;
  frozenOutput?: string | null;
  frozenOutputKind?: "image" | null;
};

const EMPTY_FIELD_VALUES: Record<string, string> = {};
const MISSING_SOURCE_MESSAGE = "Add or connect an image before upscaling.";
const MISSING_MODEL_MESSAGE =
  "请先点击右上角「AI 设置」配置支持高清放大的服务商（如 Fal / Replicate）或添加自定义放大模型。";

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

function getNodeDataRecord(data: ImageUpscaleNodeData) {
  return data as Record<string, unknown>;
}

function resolveResolutionField(model: FrontendModelConfig | null) {
  if (!model) return null;

  const candidates = model.fields
    .filter((field) => field.visible)
    .filter(looksLikeImageUpscaleResolutionField)
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder);

  return candidates[0] ?? null;
}

function readPreset(value: unknown): ImageUpscalePreset {
  return typeof value === "string" && isImageUpscalePreset(value)
    ? value
    : IMAGE_UPSCALE_DEFAULT_PRESET;
}

function readResolutionMode(value: unknown): ImageUpscaleResolutionMode {
  return value === "custom" ? "custom" : "preset";
}

function getLongestSide(width?: number | null, height?: number | null) {
  const safeWidth =
    typeof width === "number" && Number.isFinite(width) && width > 0
      ? width
      : 0;
  const safeHeight =
    typeof height === "number" && Number.isFinite(height) && height > 0
      ? height
      : 0;
  return Math.max(safeWidth, safeHeight) || null;
}

function buildUpscaleFieldValues(input: {
  baseValues: Record<string, string>;
  resolutionField: FrontendModelField | null;
  resolution: number;
  scaleFactor: number;
}) {
  const nextValues: Record<string, string> = {
    ...input.baseValues,
    scale: String(input.scaleFactor),
    target_resolution: String(input.resolution),
  };

  if (input.resolutionField) {
    const keyLower = input.resolutionField.originalKey.toLowerCase();
    nextValues[input.resolutionField.originalKey] =
      /scale|factor|upscale|倍率/i.test(keyLower)
        ? String(input.scaleFactor)
        : String(input.resolution);
  }

  return nextValues;
}

function ImageUpscaleNode({ data, selected, id }: NodeProps) {
  const nodeData = data as ImageUpscaleNodeData;
  const runtime = useCanvasRuntime();
  const upscaleModels = filterCanvasModelsByTemplateType(
    runtime.models,
    "image_upscale",
  );
  const defaultModelId = getDefaultCanvasModelIdByTemplateType(
    runtime.models,
    "image_upscale",
  );
  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } =
    useReactFlow();
  const runLifecycle = useCanvasNodeRunLifecycle();
  const isRunning = runLifecycle.status === "running";
  const {
    selectedModelId,
    setSelectedModelId,
    selectedModel,
    localImage,
    setLocalImage,
    handleDelete,
  } = useMediaTransformNodeState({
    id,
    nodeData,
    models: upscaleModels,
    defaultModelId,
    cancelActiveRun: runLifecycle.cancelActiveRun,
    setNodes,
    setEdges,
  });
  const resolutionField = useMemo(
    () => resolveResolutionField(selectedModel),
    [selectedModel],
  );
  const modelDropdown = useCanvasFloatingDropdown();
  const resolutionDropdown = useCanvasFloatingDropdown();
  const { isPreviewOpen, openPreview, closePreview } =
    useCanvasImagePreviewState();
  const [splitPosition, setSplitPosition] = useState(50);
  const [isCompareActive, setIsCompareActive] = useState(true);
  const [sourceSize, setSourceSize] = useState<{
    width: number | null;
    height: number | null;
  }>({
    width: nodeData.localImageWidth ?? nodeData.sourceWidth ?? null,
    height: nodeData.localImageHeight ?? nodeData.sourceHeight ?? null,
  });
  const resolvedImage = useMediaTransformResolvedImage({
    nodeId: id,
    localImage,
  });
  const activeSourceImage = resolvedImage.activeSourceImage;
  const outputImage =
    typeof nodeData.image === "string" ? nodeData.image : null;
  const displayImage = outputImage ?? activeSourceImage;
  const canManageLocalSourceImage =
    Boolean(localImage) && !resolvedImage.hasConnectedImageInput;
  const imageAsset = readCanvasImageAssetRef(nodeData.imageAsset);
  const fieldValues = nodeData.fieldValues ?? EMPTY_FIELD_VALUES;
  const resolutionMode = readResolutionMode(nodeData.resolutionMode);
  const resolutionPreset = readPreset(nodeData.resolutionPreset);
  const customResolution =
    typeof nodeData.customResolution === "string"
      ? nodeData.customResolution
      : "";
  const sourceLongestSide = getLongestSide(sourceSize.width, sourceSize.height);
  const resolutionResult = resolveImageUpscaleResolution({
    mode: resolutionMode,
    preset: resolutionPreset,
    customValue: customResolution,
    sourceLongestSide,
  });
  const selectedResolution = resolutionResult.ok
    ? resolutionResult.value
    : IMAGE_UPSCALE_PRESET_RESOLUTIONS[resolutionPreset];
  const computedScaleFactor = computeImageUpscaleScaleFactor({
    mode: resolutionMode,
    preset: resolutionPreset,
    targetResolution: selectedResolution,
    sourceLongestSide,
  });
  const upscaleFieldValues = buildUpscaleFieldValues({
    baseValues: fieldValues,
    resolutionField,
    resolution: selectedResolution,
    scaleFactor: computedScaleFactor,
  });
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "imageUpscale",
    data: getNodeDataRecord(nodeData),
  });
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const isLowDetail = useCanvasLowDetailMode();
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const fallbackTitle = `Image Upscale #${displayId}`;
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
  });
  const title = titleState.title;
  const nodeStatus = buildNodeStatus({
    runStatus: runLifecycle.status,
    errorMessage: runLifecycle.errorMessage ?? nodeData.errorMessage,
  });
  const runImageUpscale = useCanvasMediaTransformRun({
    nodeId: id,
    runImageModel: runtime.runImageModel,
    runLifecycle,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    model: selectedModel,
    fieldValues: upscaleFieldValues,
    isFrozen,
    missingSourceMessage: MISSING_SOURCE_MESSAGE,
    missingModelMessage: MISSING_MODEL_MESSAGE,
    failureMessage: "Image upscale failed.",
  });

  const handleResolvedImageAsset = useCallback(
    (resolved: { imageUrl: string; imageAsset: CanvasImageAssetRef }) => {
      updateNodeData(id, {
        image: resolved.imageUrl,
        preview: resolved.imageUrl,
        imageSrc: resolved.imageUrl,
        imageAsset: resolved.imageAsset,
        errorMessage: null,
      });
    },
    [id, updateNodeData],
  );
  const { refreshImageAsset } = useCanvasImageAssetRefresh({
    imageAsset,
    onResolved: handleResolvedImageAsset,
    enabled: Boolean(imageAsset),
  });
  const runUpscale = useCallback(
    async (source: string | null) => {
      return await runImageUpscale(source, {
        preflightMessage: resolutionResult.ok ? null : resolutionResult.message,
        fieldValues: upscaleFieldValues,
      });
    },
    [resolutionResult, runImageUpscale, upscaleFieldValues],
  );
  const runner = useMediaTransformRunner({
    nodeId: id,
    localImage,
    connectedImageInput: resolvedImage.connectedImageInput,
    selectedModel,
    isRunning,
    outputLabel: "Upscaled Image",
    fallbackSourceNodeType: "imageUpscale",
    preflightMessage: resolutionResult.ok ? null : resolutionResult.message,
    runTransform: runUpscale,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    getEdges,
    getNodes,
    setEdges,
    setNodes,
    missingSourceMessage: MISSING_SOURCE_MESSAGE,
    missingModelMessage: MISSING_MODEL_MESSAGE,
  });
  const { handleRunCurrentNode, handleRunToHere } = runner;

  useEffect(() => {
    if (!activeSourceImage) return;
    let isCancelled = false;

    void readImageDimensions(activeSourceImage).then((dimensions) => {
      if (isCancelled || dimensions.width <= 0 || dimensions.height <= 0) {
        return;
      }

      setSourceSize(dimensions);
      updateNodeData(id, {
        sourceWidth: dimensions.width,
        sourceHeight: dimensions.height,
      });
    });

    return () => {
      isCancelled = true;
    };
  }, [activeSourceImage, id, updateNodeData]);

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
        type: "imageUpscale",
        data: getNodeDataRecord(nodeData),
      }),
    );
  };

  const handleModelChange = (modelId: string) => {
    setSelectedModelId(modelId);
    updateNodeData(id, { modelId, fieldValues: {}, errorMessage: null });
    modelDropdown.close();
    resolutionDropdown.close();
  };

  const handleResolutionPresetChange = (preset: ImageUpscalePreset) => {
    updateNodeData(id, {
      resolutionMode: "preset",
      resolutionPreset: preset,
      errorMessage: null,
    });
    resolutionDropdown.close();
  };

  const handleCustomResolutionFocus = () => {
    updateNodeData(id, {
      resolutionMode: "custom",
      errorMessage: null,
    });
    modelDropdown.close();
    resolutionDropdown.close();
  };

  const handleCustomResolutionChange = (value: string) => {
    updateNodeData(id, {
      resolutionMode: "custom",
      customResolution: value.replace(/[^\d]/g, ""),
      errorMessage: null,
    });
  };

  const handleRemoveSourceImage = () => {
    setLocalImage(null);
    setSourceSize({
      width: null,
      height: null,
    });
    updateNodeData(id, {
      ...buildMediaTransformClearLocalImagePatch(),
      localImageWidth: null,
      localImageHeight: null,
      sourceWidth: null,
      sourceHeight: null,
    });
  };

  const { fileInputProps, handleDrop, openFilePicker } =
    useCanvasLocalImageSource({
    onResolved: async ({ dataUrl, file }) => {
      const dimensions = await readImageDimensions(dataUrl);
      setLocalImage(dataUrl);
      setSourceSize({
        width: dimensions.width || null,
        height: dimensions.height || null,
      });
      updateNodeData(id, {
        ...buildMediaTransformUploadedLocalImagePatch(dataUrl, file),
        localImageWidth: dimensions.width || null,
        localImageHeight: dimensions.height || null,
        sourceWidth: dimensions.width || null,
        sourceHeight: dimensions.height || null,
      });
    },
    });

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "imageUpscale", data: getNodeDataRecord(nodeData) },
        "img-in",
      );
      if (frozenOutput) return frozenOutput;

      return await handleRunToHere(context);
    });
  }, [handleRunCurrentNode, handleRunToHere, id, nodeData]);

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.runCurrent.matcher,
        action: () => {
          void handleRunCurrentNode();
        },
        disabled: isRunning,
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
        matcher: CANVAS_ACTION_SHORTCUTS.view.matcher,
        action: () => openPreview(),
        disabled: !displayImage,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  const canCompareUpscale = Boolean(
    outputImage && activeSourceImage && outputImage !== activeSourceImage
  );

  const imageUpscalePreviewSlot = (
    <NodeMediaPreviewFrame
      data-canvas-node-image-upscale-preview=""
      className="w-full bg-[#171717]"
    >
      {isRunning ? (
        <NodeLoadingState
          label={<CanvasResonanceLoader label="高清放大中..." />}
        />
      ) : displayImage ? (
        <div
          className="absolute inset-4"
          data-canvas-node-image-input-actions=""
        >
          {canCompareUpscale && isCompareActive && activeSourceImage && outputImage ? (
            <CanvasImageComparePreview
              beforeImage={activeSourceImage}
              afterImage={
                resolveCanvasLodImageSrc(outputImage, imageAsset, isLowDetail) ??
                outputImage
              }
              splitPosition={splitPosition}
              onSplitPositionChange={setSplitPosition}
              beforeLabel="原图"
              afterLabel={`${resolutionPreset} 超分`}
            />
          ) : (
            <OptimizedImage
              alt=""
              className="pointer-events-none h-full w-full object-contain"
              draggable={false}
              src={
                resolveCanvasLodImageSrc(displayImage, imageAsset, isLowDetail) ??
                displayImage
              }
              onError={() => {
                if (imageAsset) void refreshImageAsset();
              }}
            />
          )}

          {canCompareUpscale ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setIsCompareActive((prev) => !prev);
              }}
              className="nodrag nopan absolute left-2 top-2 z-20 rounded-md border border-white/15 bg-black/60 px-2 py-1 text-[10px] font-medium text-zinc-200 backdrop-blur-md transition-colors hover:bg-black/80 hover:text-white"
            >
              {isCompareActive ? "仅看结果" : "前后对比"}
            </button>
          ) : null}

          <CanvasImageNodeInputActions
            hasImage={Boolean(displayImage)}
            canReplace={!resolvedImage.hasConnectedImageInput}
            canRemove={canManageLocalSourceImage}
            disabled={isRunning}
            onUpload={openFilePicker}
            onReplace={openFilePicker}
            onRemove={handleRemoveSourceImage}
            removeAriaLabel="移除原图"
            className="absolute right-2 top-2 z-20"
          />
        </div>
      ) : (
        <button
          type="button"
          className="rounded-md px-3 py-2 transition-opacity hover:opacity-80"
          onClick={openFilePicker}
        >
          <NodeEmptyState label="连接上游图像或点击上传图片" />
        </button>
      )}
    </NodeMediaPreviewFrame>
  );

  const imageUpscaleControlsSlot = (
    <NodePillControlGroup className="min-w-0 flex-1">
      <div className="relative min-w-0" ref={modelDropdown.triggerRef}>
        <NodePillSelect
          label={
            selectedModel?.name ??
            (upscaleModels.length === 0 ? "配置超分模型 →" : "选择模型")
          }
          icon={Maximize2}
          ariaLabel={
            selectedModel?.name ??
            (upscaleModels.length === 0 ? "配置高清放大模型" : "选择模型")
          }
          onClick={() => {
            if (upscaleModels.length === 0) {
              runtime.openProviderSettings("fal");
              return;
            }
            modelDropdown.toggle();
            resolutionDropdown.close();
          }}
          disabled={false}
          active={modelDropdown.isOpen}
          className={cn(
            "w-[144px]",
            upscaleModels.length === 0 &&
              "!text-amber-200 ring-1 ring-inset ring-amber-400/35 hover:!bg-amber-500/15"
          )}
        />

        {modelDropdown.isOpen &&
        modelDropdown.position &&
        upscaleModels.length > 0 &&
        typeof document !== "undefined"
          ? createPortal(
              <div
                ref={modelDropdown.menuRef}
                className="fixed z-[160] w-[248px]"
                style={{
                  left: modelDropdown.position.left,
                  top: modelDropdown.position.top,
                }}
              >
                <CanvasDropdown
                  className="rounded-[18px] border-[#303030] bg-[#1d1d1d]"
                  contentClassName="overflow-y-auto"
                >
                  <div style={{ maxHeight: modelDropdown.position.maxHeight }}>
                    {upscaleModels.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        className={cn(
                          "mx-1.5 flex items-center gap-2.5 rounded-[14px] px-3 py-2 text-left transition-colors hover:bg-white/5",
                          selectedModel?.id === model.id
                            ? "bg-white/8"
                            : "",
                        )}
                        onClick={() => handleModelChange(model.id)}
                      >
                        <div className="flex h-6 w-6 items-center justify-center rounded bg-[#172d3b] text-sky-300">
                          <Maximize2 size={12} />
                        </div>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium text-zinc-300">
                            {model.name}
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            {model.versionLabel}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </CanvasDropdown>
              </div>,
              document.body
            )
          : null}
      </div>

      <div className="relative" ref={resolutionDropdown.triggerRef}>
        <NodePillSelect
          label={resolutionPreset}
          ariaLabel={`Resolution preset ${resolutionPreset}`}
          onClick={() => {
            resolutionDropdown.toggle();
            modelDropdown.close();
          }}
          active={resolutionDropdown.isOpen}
          className="w-[76px]"
        />

        {resolutionDropdown.isOpen &&
        resolutionDropdown.position &&
        typeof document !== "undefined"
          ? createPortal(
              <div
                ref={resolutionDropdown.menuRef}
                className="fixed z-[160] w-[126px]"
                style={{
                  left: resolutionDropdown.position.left,
                  top: resolutionDropdown.position.top,
                }}
              >
                <CanvasDropdown
                  className="rounded-[18px] border-[#303030] bg-[#1d1d1d]"
                  contentClassName="overflow-y-auto"
                >
                  <div style={{ maxHeight: resolutionDropdown.position.maxHeight }}>
                    {Object.entries(IMAGE_UPSCALE_PRESET_RESOLUTIONS).map(
                      ([preset, value]) => (
                        <button
                          key={preset}
                          type="button"
                          className={cn(
                            "mx-1.5 flex w-[calc(100%-12px)] items-center justify-between rounded-[14px] px-3 py-2 text-left transition-colors hover:bg-white/5",
                            resolutionMode === "preset" &&
                              resolutionPreset === preset
                              ? "bg-white/8 text-sky-200"
                              : "text-zinc-300 hover:text-zinc-100",
                          )}
                          onClick={() =>
                            handleResolutionPresetChange(
                              preset as ImageUpscalePreset,
                            )
                          }
                        >
                          <span className="text-sm font-semibold">{preset}</span>
                          <span className="text-[10px] text-zinc-500">
                            {value}
                          </span>
                        </button>
                      ),
                    )}
                  </div>
                </CanvasDropdown>
              </div>,
              document.body
            )
          : null}
      </div>

      <NodePillInput
        aria-label="Custom upscale resolution"
        active={resolutionMode === "custom" && resolutionResult.ok}
        invalid={resolutionMode === "custom" && !resolutionResult.ok}
        className="w-[88px] px-0 text-center text-[14px]"
        inputMode="numeric"
        placeholder="Custom"
        title={`Custom resolution must be less than or equal to ${IMAGE_UPSCALE_MAX_RESOLUTION}px.`}
        value={customResolution}
        onFocus={handleCustomResolutionFocus}
        onClick={handleCustomResolutionFocus}
        onChange={(event) => handleCustomResolutionChange(event.target.value)}
      />
    </NodePillControlGroup>
  );

  return (
    <div
      className="pointer-events-auto relative group/node"
      data-testid="canvas-node-image-upscale"
    >
      <NodeFloatingToolbar
        isVisible={showNodeToolbar}
        offset={36}
        contentClassName="bg-zinc-900/90"
      >
        <NodePrimaryToolbarActions
          onRunCurrent={() => {
            void handleRunCurrentNode();
          }}
          isRunning={isRunning}
          onCancelRun={runLifecycle.cancelActiveRun}
          runDisabled={isRunning}
          isFrozen={isFrozen}
          canFreeze={canFreeze}
          onToggleFreeze={handleToggleFreeze}
          extraActions={
            <>
              <NodeToolbarAction
                icon={Upload}
                label={CANVAS_ACTION_SHORTCUTS.upload.label}
                shortcut={CANVAS_ACTION_SHORTCUTS.upload.key}
                onClick={openFilePicker}
              />
              <NodeToolbarAction
                icon={Maximize2}
                label={CANVAS_ACTION_SHORTCUTS.view.label}
                shortcut={CANVAS_ACTION_SHORTCUTS.view.key}
                onClick={() => openPreview()}
                disabled={!displayImage}
              />
            </>
          }
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </NodeFloatingToolbar>

      <input {...fileInputProps} />

      <MediaTransformNodeTemplate
        title={title}
        icon={Maximize2}
        tone="utility"
        selected={selected}
        titlePlacement="outside"
        hideHeader
        borderless
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={Maximize2}
            data-canvas-node-image-upscale-title=""
          />
        }
        className="overflow-visible !border-0 !bg-transparent outline-none"
        bodyClassName="overflow-visible"
        bodyProps={{
          onDragOver: (event) => {
            event.preventDefault();
          },
          onDrop: handleDrop,
        }}
        bodyTestId="canvas-node-image-upscale-body"
        handles={
          <>
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="img-in"
              kind="image"
            />
            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="img-out"
              kind="image"
            />
          </>
        }
        status={nodeStatus}
      >
        <div
          data-canvas-node-image-upscale-card=""
          className={cn(
            "relative flex h-[440px] w-[500px] flex-col overflow-hidden rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
            selected
              ? "border-[var(--canvas-accent)]"
              : "border-[#2a2a2a]",
          )}
        >
          <div className="relative flex min-h-0 flex-1 flex-col">
            {imageUpscalePreviewSlot}
          </div>

          <div className="shrink-0 px-8 pb-5 pt-4">
            <div className="mb-3 flex min-w-0 items-center gap-3 text-[11px] text-zinc-500">
              <span className="min-w-0 flex-1 truncate">
                {sourceLongestSide
                  ? `Source longest side ${sourceLongestSide}px`
                  : resolutionMode === "custom"
                    ? "Custom resolution max 4096px"
                    : `${resolutionPreset} outputs ${selectedResolution}px`}
              </span>
            </div>

            <div
              data-canvas-node-image-upscale-controls=""
              className="pointer-events-auto flex items-center justify-between gap-3"
            >
              {imageUpscaleControlsSlot}

              <NodePillRunButton
                isRunning={isRunning}
                canRun={runner.canRun}
                disabledReason={runner.disabledReason}
                onRun={() => {
                  void handleRunToHere();
                }}
                onCancel={runLifecycle.cancelActiveRun}
                runningLabel="Running"
                title={CANVAS_ACTION_SHORTCUTS.runToHere.description}
                className="shrink-0"
              />
            </div>
          </div>
        </div>
      </MediaTransformNodeTemplate>

      <NodeImagePreviewModal
        isOpen={isPreviewOpen}
        imageSrc={displayImage}
        title={title}
        onClose={closePreview}
      />
    </div>
  );
}

export default React.memo(ImageUpscaleNode);
