"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Position,
  type NodeProps,
  useReactFlow,
} from "@xyflow/react";
import { ImageOff, Maximize2, ScanLine, Upload } from "lucide-react";
import { toast } from "sonner";
import CanvasResonanceLoader from "@/components/canvas-space/CanvasResonanceLoader";
import CanvasImageComparePreview, {
  CANVAS_ALPHA_CHECKERBOARD_STYLE,
} from "@/components/canvas-space/CanvasImageComparePreview";
import { CanvasImageNodeInputActions } from "@/components/canvas-space/CanvasImageInputActions";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { MediaTransformNodeTemplate } from "@/components/canvas-space/node-templates/MediaTransformNodeTemplate";
import {
  buildNodeStatus,
  NodeEmptyState,
  NodeLoadingState,
} from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import { NodeImagePreviewModal } from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import { NodeMediaPreviewFrame } from "@/components/canvas-space/node-runtime/NodeMediaPreviewFrame";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import {
  NodePillControlGroup,
  NodePillRunButton,
  NodePillSelect,
} from "@/components/canvas-space/node-runtime/NodePillControls";
import {
  NodePrimaryToolbarActions,
  NodeToolbarAction,
} from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasLocalImageSource } from "@/components/canvas-space/node-runtime/useCanvasLocalImageSource";
import { useCanvasMediaTransformRun } from "@/components/canvas-space/node-runtime/useCanvasMediaTransformRun";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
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
import type {
  FrontendModelConfig,
  FrontendModelField,
} from "@/lib/model-config";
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
import { cn } from "@/lib/utils";
import OptimizedImage from "@/components/shared/OptimizedImage";

type BackgroundRemovalNodeData = {
  label?: string;
  modelId?: string;
  localImage?: string | null;
  localImageMimeType?: string | null;
  localImageBytes?: number | null;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
  image?: string | null;
  preview?: string | null;
  imageSrc?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  fieldValues?: Record<string, string>;
  errorMessage?: string | null;
  isFrozen?: boolean;
  frozenOutput?: string | null;
  frozenOutputKind?: "image" | null;
};

const EMPTY_FIELD_VALUES: Record<string, string> = {};
const BACKGROUND_MODE_ALPHA = "Alpha";
const BACKGROUND_MODE_COLOR = "Color";
const BACKGROUND_REMOVAL_COLOR_SWATCHES = [
  { name: "Black", value: "#000000" },
  { name: "White", value: "#ffffff" },
  { name: "Red", value: "#ba273d" },
  { name: "Orange", value: "#f74f06" },
  { name: "Yellow", value: "#f6c114" },
  { name: "Green", value: "#00d37a" },
  { name: "Cyan", value: "#01dedc" },
  { name: "Blue", value: "#2c5af5" },
  { name: "Purple", value: "#852ada" },
] as const;
const DEFAULT_BACKGROUND_REMOVAL_COLOR = "#00d37a";
const MISSING_SOURCE_MESSAGE =
  "Add or connect an image before removing the background.";
const MISSING_MODEL_MESSAGE =
  "请先点击右上角「AI 设置」配置支持智能抠图的服务商（如 Fal / Replicate）或添加自定义抠图模型。";

function getNodeDataRecord(data: BackgroundRemovalNodeData) {
  return data as Record<string, unknown>;
}

function fieldHasOption(field: FrontendModelField, value: string) {
  return field.options.some(
    (option) => option.value === value || option.label === value,
  );
}

function resolveBackgroundRemovalFields(model: FrontendModelConfig | null) {
  if (!model) {
    return { backgroundField: null, colorField: null };
  }

  const backgroundField =
    model.fields.find(
      (field) =>
        field.visible &&
        field.fieldType === "select" &&
        fieldHasOption(field, BACKGROUND_MODE_ALPHA) &&
        fieldHasOption(field, BACKGROUND_MODE_COLOR) &&
        (field.originalKey.toLowerCase().includes("background") ||
          field.label.toLowerCase().includes("background")),
    ) ?? null;

  const colorField =
    model.fields.find(
      (field) =>
        field.visible &&
        field.originalKey !== backgroundField?.originalKey &&
        (field.originalKey.toLowerCase().includes("colorconverter") ||
          field.originalKey.includes("色值") ||
          field.label.toLowerCase().includes("color") ||
          field.label.includes("色值")),
    ) ?? null;

  return { backgroundField, colorField };
}

function resolveBackgroundRemovalColorValue(value: string | null | undefined) {
  if (
    value &&
    BACKGROUND_REMOVAL_COLOR_SWATCHES.some((swatch) => swatch.value === value)
  ) {
    return value;
  }

  return DEFAULT_BACKGROUND_REMOVAL_COLOR;
}

function BackgroundRemovalNode({
  data,
  selected,
  id,
}: NodeProps) {
  const nodeData = data as BackgroundRemovalNodeData;
  const runtime = useCanvasRuntime();
  const cutoutModels = filterCanvasModelsByTemplateType(
    runtime.models,
    "background_removal",
  );
  const defaultModelId = getDefaultCanvasModelIdByTemplateType(
    runtime.models,
    "background_removal",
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
    models: cutoutModels,
    defaultModelId,
    cancelActiveRun: runLifecycle.cancelActiveRun,
    setNodes,
    setEdges,
  });
  const modelDropdown = useCanvasFloatingDropdown({
    placement: "top-start",
    offset: 8,
  });
  const backgroundModeDropdown = useCanvasFloatingDropdown({
    placement: "top-start",
    offset: 8,
  });
  const colorPaletteDropdown = useCanvasFloatingDropdown({
    placement: "top-start",
    offset: 8,
  });
  const { isPreviewOpen, openPreview, closePreview } =
    useCanvasImagePreviewState();
  const [splitPosition, setSplitPosition] = useState(50);
  const [isCompareActive, setIsCompareActive] = useState(true);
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
  const fieldValues = nodeData.fieldValues ?? EMPTY_FIELD_VALUES;
  const { backgroundField, colorField } = useMemo(
    () => resolveBackgroundRemovalFields(selectedModel),
    [selectedModel],
  );
  const backgroundRemovalFieldValues = useMemo(() => {
    const nextValues: Record<string, string> = { ...fieldValues };

    if (backgroundField) {
      nextValues[backgroundField.originalKey] =
        fieldValues[backgroundField.originalKey] ??
        backgroundField.defaultValue ??
        BACKGROUND_MODE_ALPHA;
    }

    if (colorField) {
      nextValues[colorField.originalKey] = resolveBackgroundRemovalColorValue(
        fieldValues[colorField.originalKey],
      );
    }

    return nextValues;
  }, [backgroundField, colorField, fieldValues]);
  const selectedBackgroundMode = backgroundField
    ? (backgroundRemovalFieldValues[backgroundField.originalKey] ??
      BACKGROUND_MODE_ALPHA)
    : BACKGROUND_MODE_ALPHA;
  const selectedBackgroundColor = colorField
    ? resolveBackgroundRemovalColorValue(
        backgroundRemovalFieldValues[colorField.originalKey],
      )
    : DEFAULT_BACKGROUND_REMOVAL_COLOR;
  const imageAsset = readCanvasImageAssetRef(nodeData.imageAsset);
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "backgroundRemoval",
    data: getNodeDataRecord(nodeData),
  });
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const isLowDetail = useCanvasLowDetailMode();
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const fallbackTitle = `Background Removal #${displayId}`;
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
  const runBackgroundRemoval = useCanvasMediaTransformRun({
    nodeId: id,
    runImageModel: runtime.runImageModel,
    runLifecycle,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    model: selectedModel,
    fieldValues: backgroundRemovalFieldValues,
    isFrozen,
    missingSourceMessage: MISSING_SOURCE_MESSAGE,
    missingModelMessage: MISSING_MODEL_MESSAGE,
    failureMessage: "Background removal failed.",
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
  const runBackgroundRemovalTransform = useCallback(
    async (source: string | null) => {
      return await runBackgroundRemoval(source, {
        fieldValues: backgroundRemovalFieldValues,
      });
    },
    [backgroundRemovalFieldValues, runBackgroundRemoval],
  );
  const runner = useMediaTransformRunner({
    nodeId: id,
    localImage,
    connectedImageInput: resolvedImage.connectedImageInput,
    selectedModel,
    isRunning,
    outputLabel: "Background Removed",
    fallbackSourceNodeType: "backgroundRemoval",
    runTransform: runBackgroundRemovalTransform,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    getEdges,
    getNodes,
    setEdges,
    setNodes,
    missingSourceMessage: MISSING_SOURCE_MESSAGE,
    missingModelMessage: MISSING_MODEL_MESSAGE,
  });
  const { handleRunCurrentNode, handleRunToHere } = runner;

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
        type: "backgroundRemoval",
        data: getNodeDataRecord(nodeData),
      }),
    );
  };

  const handleModelChange = (modelId: string) => {
    setSelectedModelId(modelId);
    updateNodeData(id, { modelId, fieldValues: {}, errorMessage: null });
    modelDropdown.close();
    backgroundModeDropdown.close();
    colorPaletteDropdown.close();
  };

  const updateBackgroundRemovalFieldValues = (
    nextValues: Record<string, string>,
  ) => {
    updateNodeData(id, {
      fieldValues: nextValues,
      errorMessage: null,
    });
  };

  const handleBackgroundModeChange = (mode: string) => {
    if (!backgroundField) return;

    const nextValues = {
      ...backgroundRemovalFieldValues,
      [backgroundField.originalKey]: mode,
    };

    if (
      mode === BACKGROUND_MODE_COLOR &&
      colorField &&
      !nextValues[colorField.originalKey]
    ) {
      nextValues[colorField.originalKey] = DEFAULT_BACKGROUND_REMOVAL_COLOR;
    }

    updateBackgroundRemovalFieldValues(nextValues);
    backgroundModeDropdown.close();
    colorPaletteDropdown.close();
  };

  const handleBackgroundColorChange = (color: string) => {
    if (!colorField) return;

    updateBackgroundRemovalFieldValues({
      ...backgroundRemovalFieldValues,
      [colorField.originalKey]: color,
    });
    colorPaletteDropdown.close();
  };

  const handleRemoveSourceImage = () => {
    setLocalImage(null);
    updateNodeData(id, buildMediaTransformClearLocalImagePatch());
  };

  const { fileInputProps, handleDrop, openFilePicker } =
    useCanvasLocalImageSource({
    onResolved: ({ dataUrl, file }) => {
      setLocalImage(dataUrl);
      updateNodeData(
        id,
        buildMediaTransformUploadedLocalImagePatch(dataUrl, file),
      );
    },
    });

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "backgroundRemoval", data: getNodeDataRecord(nodeData) },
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

  const isAlphaCutoutOutput = Boolean(
    outputImage && selectedBackgroundMode === BACKGROUND_MODE_ALPHA
  );
  const canCompareCutout = Boolean(
    outputImage && activeSourceImage && outputImage !== activeSourceImage
  );

  const backgroundRemovalPreviewSlot = (
    <NodeMediaPreviewFrame
      data-canvas-node-background-removal-preview=""
      className="w-full bg-[#171717]"
    >
      {isRunning ? (
        <NodeLoadingState
          label={<CanvasResonanceLoader label="智能抠图中..." />}
        />
      ) : displayImage ? (
        <div
          className="absolute inset-4 overflow-hidden rounded-[20px]"
          data-canvas-node-image-input-actions=""
          style={
            isAlphaCutoutOutput && (!canCompareCutout || !isCompareActive)
              ? CANVAS_ALPHA_CHECKERBOARD_STYLE
              : undefined
          }
        >
          {canCompareCutout && isCompareActive && activeSourceImage && outputImage ? (
            <CanvasImageComparePreview
              beforeImage={activeSourceImage}
              afterImage={
                resolveCanvasLodImageSrc(outputImage, imageAsset, isLowDetail) ??
                outputImage
              }
              splitPosition={splitPosition}
              onSplitPositionChange={setSplitPosition}
              beforeLabel="原图"
              afterLabel="抠图结果"
              afterCheckerboard={selectedBackgroundMode === BACKGROUND_MODE_ALPHA}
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

          {canCompareCutout ? (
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
          <div className="flex flex-col items-center gap-2">
            <ImageOff size={26} className="text-zinc-700" />
            <NodeEmptyState label="连接上游图像或点击上传图片" />
          </div>
        </button>
      )}
    </NodeMediaPreviewFrame>
  );

  const backgroundRemovalControlsSlot = (
    <NodePillControlGroup className="min-w-0 flex-1">
      <div className="relative min-w-0" ref={modelDropdown.triggerRef}>
        <NodePillSelect
          label={
            selectedModel?.name ??
            (cutoutModels.length === 0 ? "配置抠图模型 →" : "选择模型")
          }
          icon={ScanLine}
          iconClassName={
            cutoutModels.length === 0 ? "text-amber-300" : "text-teal-300"
          }
          ariaLabel={
            selectedModel?.name ??
            (cutoutModels.length === 0 ? "配置智能抠图模型" : "选择模型")
          }
          onClick={() => {
            if (cutoutModels.length === 0) {
              runtime.openProviderSettings("fal");
              return;
            }
            modelDropdown.toggle();
            backgroundModeDropdown.close();
            colorPaletteDropdown.close();
          }}
          disabled={false}
          active={modelDropdown.isOpen}
          className={cn(
            "w-[136px]",
            cutoutModels.length === 0 &&
              "!text-amber-200 ring-1 ring-inset ring-amber-400/35 hover:!bg-amber-500/15"
          )}
        />

        {modelDropdown.isOpen &&
        modelDropdown.position &&
        cutoutModels.length > 0 &&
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
                    {cutoutModels.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        className={cn(
                          "mx-1.5 flex items-center gap-2.5 rounded-[14px] px-3 py-2 text-left transition-colors hover:bg-white/5",
                          selectedModel?.id === model.id ? "bg-white/8" : "",
                        )}
                        onClick={() => handleModelChange(model.id)}
                      >
                        <div className="flex h-6 w-6 items-center justify-center rounded bg-[#12322d] text-teal-300">
                          <ScanLine size={12} />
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

      {backgroundField ? (
        <div className="relative" ref={backgroundModeDropdown.triggerRef}>
          <NodePillSelect
            label={selectedBackgroundMode}
            ariaLabel={`Background mode ${selectedBackgroundMode}`}
            onClick={() => {
              backgroundModeDropdown.toggle();
              modelDropdown.close();
              colorPaletteDropdown.close();
            }}
            active={backgroundModeDropdown.isOpen}
            className="w-[80px]"
          />

          {backgroundModeDropdown.isOpen &&
          backgroundModeDropdown.position &&
          typeof document !== "undefined"
            ? createPortal(
                <div
                  ref={backgroundModeDropdown.menuRef}
                  className="fixed z-[160] w-[118px]"
                  style={{
                    left: backgroundModeDropdown.position.left,
                    top: backgroundModeDropdown.position.top,
                  }}
                >
                  <CanvasDropdown
                    className="rounded-[18px] border-[#303030] bg-[#1d1d1d]"
                    contentClassName="overflow-y-auto"
                  >
                    <div
                      style={{
                        maxHeight: backgroundModeDropdown.position.maxHeight,
                      }}
                    >
                      {[BACKGROUND_MODE_ALPHA, BACKGROUND_MODE_COLOR].map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            className={cn(
                              "mx-1.5 flex w-[calc(100%-12px)] items-center rounded-[14px] px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-white/5",
                              selectedBackgroundMode === mode
                                ? "bg-white/8 text-teal-200"
                                : "text-zinc-300 hover:text-zinc-100",
                            )}
                            onClick={() => handleBackgroundModeChange(mode)}
                          >
                            {mode}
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
      ) : null}

      {selectedBackgroundMode === BACKGROUND_MODE_COLOR && colorField ? (
        <div className="relative" ref={colorPaletteDropdown.triggerRef}>
          <NodePillSelect
            label={
              <>
                <span
                  className="mr-2 inline-block h-3.5 w-5 rounded-sm border border-white/15 align-middle"
                  style={{ backgroundColor: selectedBackgroundColor }}
                />
                <span className="align-middle">Background color</span>
              </>
            }
            ariaLabel={`Background color ${selectedBackgroundColor}`}
            onClick={() => {
              colorPaletteDropdown.toggle();
              modelDropdown.close();
              backgroundModeDropdown.close();
            }}
            active={colorPaletteDropdown.isOpen}
            className="w-[108px]"
          />

          {colorPaletteDropdown.isOpen &&
          colorPaletteDropdown.position &&
          typeof document !== "undefined"
            ? createPortal(
                <div
                  ref={colorPaletteDropdown.menuRef}
                  className="fixed z-[160] w-[152px]"
                  style={{
                    left: colorPaletteDropdown.position.left,
                    top: colorPaletteDropdown.position.top,
                  }}
                >
                  <CanvasDropdown
                    className="rounded-[18px] border-[#303030] bg-[#1d1d1d] p-2"
                    contentClassName="grid grid-cols-3 gap-1.5 overflow-visible"
                  >
                    {BACKGROUND_REMOVAL_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch.value}
                        type="button"
                        title={swatch.name}
                        aria-label={swatch.name}
                        className={cn(
                          "h-9 rounded-[12px] border transition-colors hover:border-white/30",
                          selectedBackgroundColor === swatch.value
                            ? "border-[var(--canvas-accent)] ring-1 ring-[var(--canvas-accent)]/70"
                            : "border-white/10",
                        )}
                        style={{ backgroundColor: swatch.value }}
                        onClick={() => handleBackgroundColorChange(swatch.value)}
                      />
                    ))}
                  </CanvasDropdown>
                </div>,
                document.body
              )
            : null}
        </div>
      ) : null}
    </NodePillControlGroup>
  );

  return (
    <div
      className="pointer-events-auto relative group/node"
      data-testid="canvas-node-background-removal"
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
        icon={ScanLine}
        tone="utility"
        selected={selected}
        titlePlacement="outside"
        hideHeader
        borderless
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={ScanLine}
            data-canvas-node-background-removal-title=""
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
        bodyTestId="canvas-node-background-removal-body"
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
          data-canvas-node-background-removal-card=""
          className={cn(
            "relative flex h-[420px] w-[500px] flex-col overflow-hidden rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
            selected
              ? "border-[var(--canvas-accent)]"
              : "border-[#2a2a2a]",
          )}
        >
          <div className="relative flex min-h-0 flex-1 flex-col">
            {backgroundRemovalPreviewSlot}
          </div>

          <div className="shrink-0 px-6 pb-5 pt-4">
            <div className="mb-3 flex min-w-0 items-center gap-3 text-[11px] text-zinc-500">
              <span className="min-w-0 flex-1 truncate">
                {selectedBackgroundMode === BACKGROUND_MODE_COLOR
                  ? `Fill removed background with ${selectedBackgroundColor}`
                  : "Keep removed background transparent"}
              </span>
            </div>

            <div
              data-canvas-node-background-removal-controls=""
              className="pointer-events-auto flex items-center justify-between gap-3"
            >
              {backgroundRemovalControlsSlot}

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

export default React.memo(BackgroundRemovalNode);
