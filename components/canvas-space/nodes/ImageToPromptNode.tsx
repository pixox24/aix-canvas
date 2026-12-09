"use client";

import { Position, type NodeProps, useReactFlow } from "@xyflow/react";
import { Loader, Play, Upload, Wand2 } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { CanvasInlineCopyButton } from "@/components/canvas-space/CanvasInlineCopyButton";
import { CanvasImageNodeInputActions } from "@/components/canvas-space/CanvasImageInputActions";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { CANVAS_NODE_PILL_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import { ReverseMediaNodeTemplate } from "@/components/canvas-space/node-templates/ReverseMediaNodeTemplate";
import {
  buildNodeStatus,
  NodeEmptyState,
  NodeLoadingState,
} from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import {
  NodePillControlGroup,
  NodePillRunButton,
  NodePillSelect,
} from "@/components/canvas-space/node-runtime/NodePillControls";
import { NodePrimaryToolbarActions } from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import { NodeMediaPreviewFrame } from "@/components/canvas-space/node-runtime/NodeMediaPreviewFrame";
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import { useCanvasLocalImageSource } from "@/components/canvas-space/node-runtime/useCanvasLocalImageSource";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { useCanvasImageToPromptRun } from "@/components/canvas-space/node-runtime/useCanvasImageToPromptRun";
import {
  getInitialImageToPromptSourceImage,
  useImageToPromptResolvedInputs,
  type ImageToPromptNodeData,
} from "@/components/canvas-space/nodes/image-to-prompt/useImageToPromptResolvedInputs";
import { useImageToPromptRunner } from "@/components/canvas-space/nodes/image-to-prompt/useImageToPromptRunner";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  resolveCanvasLodImageSrc,
  useCanvasLowDetailMode,
} from "@/components/canvas-space/useCanvasViewportLod";
import { modelOptionSupportsCanvasImageReversePrompt } from "@/lib/canvas-space/ai-model-options";
import {
  DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION,
  normalizeImageToPromptInstructionMode,
  resolveImageToPromptInstruction,
  type ImageToPromptInstructionMode,
} from "@/lib/canvas-space/image-to-prompt-instruction";
import { cn } from "@/lib/utils";
import OptimizedImage from "@/components/shared/OptimizedImage";

const DEFAULT_IMAGE_TO_PROMPT_NODE_SIZE = { width: 500, height: 460 };
const MIN_IMAGE_TO_PROMPT_NODE_SIZE = { width: 420, height: 420 };
const IMAGE_TO_PROMPT_MODE_LABELS: Record<ImageToPromptInstructionMode, string> = {
  descriptive: "Default",
  custom: "Custom",
};

function ImageToPromptNode({ data, selected, id }: NodeProps) {
  const nodeData = data as ImageToPromptNodeData;
  const runtime = useCanvasRuntime();
  const [sourceImage, setSourceImage] = useState<string | null>(
    getInitialImageToPromptSourceImage(nodeData)
  );
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(
    nodeData.text || null
  );
  const [instructionMode, setInstructionMode] =
    useState<ImageToPromptInstructionMode>(
      normalizeImageToPromptInstructionMode(nodeData.instructionMode)
    );
  const [customPrompt, setCustomPrompt] = useState(nodeData.customPrompt ?? "");
  const [modelSearch, setModelSearch] = useState("");
  const modelDropdown = useCanvasFloatingDropdown();

  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } =
    useReactFlow();
  const fallbackTitle = `Img To Prompt #${displayId}`;
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle,
    updateNodeData,
  });
  const { onResizeStart, sizeStyle } = useCanvasNodeResize({
    id,
    size: {
      width: nodeData.width,
      height: nodeData.height,
    },
    defaultSize: DEFAULT_IMAGE_TO_PROMPT_NODE_SIZE,
    minSize: MIN_IMAGE_TO_PROMPT_NODE_SIZE,
  });
  const title = titleState.title;
  const runLifecycle = useCanvasNodeRunLifecycle();
  const isGenerating = runLifecycle.status === "running";
  const [streamingPrompt, setStreamingPrompt] = useState<string | null>(null);
  const runImageToPrompt = useCanvasImageToPromptRun({
    nodeId: id,
    runImageToPrompt: runtime.runImageToPrompt,
    runLifecycle,
    onDelta: setStreamingPrompt,
    onError: (message) => {
      setStreamingPrompt(null);
      toast.error(message);
    },
  });
  useEffect(() => {
    if (!isGenerating) {
      setStreamingPrompt(null);
    }
  }, [isGenerating]);
  const nodeStatus = buildNodeStatus({
    runStatus: runLifecycle.status,
    errorMessage: runLifecycle.errorMessage,
  });
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const isFrozen = data.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "imageToPrompt",
    data: data as Record<string, unknown>,
  });
  const imageReversePromptModels = runtime.aiModels.filter(
    modelOptionSupportsCanvasImageReversePrompt
  );
  const defaultAIModel = imageReversePromptModels[0] ?? null;
  const [selectedAIModelKey, setSelectedAIModelKey] = useState(
    nodeData.modelKey || defaultAIModel?.modelKey || ""
  );
  const selectedAIModel =
    imageReversePromptModels.find(
      (model) => model.modelKey === selectedAIModelKey
    ) ?? defaultAIModel;
  const filteredAIModels = imageReversePromptModels.filter((model) =>
    `${model.label} ${model.modelKey} ${model.providerLabel}`
      .toLowerCase()
      .includes(modelSearch.toLowerCase())
  );
  const activeInstruction = resolveImageToPromptInstruction({
    mode: instructionMode,
    customPrompt,
  });
  const displayedInstruction =
    instructionMode === "custom"
      ? customPrompt
      : DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION;
  const resolvedInputs = useImageToPromptResolvedInputs({
    nodeId: id,
    localSourceImage: sourceImage,
  });
  const isLowDetail = useCanvasLowDetailMode();
  const displayImage = resolvedInputs.displayImage;
  const initialSourceImage = useMemo(
    () =>
      getInitialImageToPromptSourceImage({
        sourceImage: nodeData.sourceImage,
        sourceImages: nodeData.sourceImages,
      }),
    [nodeData.sourceImage, nodeData.sourceImages]
  );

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
        type: "imageToPrompt",
        data: data as Record<string, unknown>,
      })
    );
  };

  const updateParameterData = (patch: Partial<ImageToPromptNodeData>) => {
    updateNodeData(id, patch);
  };

  const handleInstructionModeChange = (
    nextMode: ImageToPromptInstructionMode
  ) => {
    setInstructionMode(nextMode);

    if (nextMode === "custom" && !customPrompt) {
      setCustomPrompt(DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION);
      updateParameterData({
        instructionMode: nextMode,
        customPrompt: DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION,
      });
      return;
    }

    updateParameterData({ instructionMode: nextMode });
  };

  const handleCustomPromptChange = (value: string) => {
    setCustomPrompt(value);
    updateParameterData({ customPrompt: value });
  };

  const handleModelChange = (modelKey: string) => {
    setSelectedAIModelKey(modelKey);
    modelDropdown.close();
    updateParameterData({ modelKey });
  };

  useEffect(() => {
    setSourceImage(initialSourceImage);
  }, [initialSourceImage]);

  useEffect(() => {
    setGeneratedPrompt(nodeData.text || null);
  }, [nodeData.text]);

  useEffect(() => {
    setInstructionMode(
      normalizeImageToPromptInstructionMode(nodeData.instructionMode)
    );
  }, [nodeData.instructionMode]);

  useEffect(() => {
    setCustomPrompt(nodeData.customPrompt ?? "");
  }, [nodeData.customPrompt]);

  useEffect(() => {
    if (
      typeof nodeData.modelKey === "string" &&
      nodeData.modelKey !== selectedAIModelKey
    ) {
      setSelectedAIModelKey(nodeData.modelKey);
    }
  }, [nodeData.modelKey, selectedAIModelKey]);

  const { fileInputProps, openFilePicker } = useCanvasLocalImageSource({
    onResolved: async ({ dataUrl }) => {
      setSourceImage(dataUrl);
      setGeneratedPrompt(null);
      updateNodeData(id, {
        sourceImage: dataUrl,
        sourceImages: [dataUrl],
        text: null,
      });
    },
  });

  useEffect(() => {
    if (!selectedAIModelKey && defaultAIModel) {
      setSelectedAIModelKey(defaultAIModel.modelKey);
    }
  }, [defaultAIModel, selectedAIModelKey]);

  const handleCopy = () => {
    if (generatedPrompt) {
      navigator.clipboard.writeText(generatedPrompt);
      toast.success("Prompt copied to clipboard");
    }
  };

  const handleRemoveSourceImage = () => {
    setSourceImage(null);
    setGeneratedPrompt(null);
    updateNodeData(id, {
      sourceImage: null,
      sourceImages: [],
      text: null,
    });
  };

  const runner = useImageToPromptRunner({
    nodeId: id,
    localSourceImage: sourceImage,
    displayImage,
    instructionMode,
    customPrompt,
    activeInstruction,
    selectedModel: selectedAIModel,
    hasRunnableImageSource: resolvedInputs.hasRunnableImageSource,
    isRunning: isGenerating,
    isFrozen,
    runImageToPrompt,
    onGenerated: (result) => {
      setGeneratedPrompt(result);
    },
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    getEdges,
    getNodes,
    setEdges,
  });
  const { handleRunCurrentNode, handleRunToHere } = runner;

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "imageToPrompt", data: data as Record<string, unknown> },
        "text-in"
      );

      if (frozenOutput) return frozenOutput;

      return await handleRunToHere(context);
    });
  }, [data, handleRunCurrentNode, handleRunToHere, id]);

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
        matcher: CANVAS_ACTION_SHORTCUTS.copy.matcher,
        action: handleCopy,
        disabled: !generatedPrompt,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  const imageInputPreviewSlot = (
    <NodeMediaPreviewFrame
      data-canvas-node-image-to-prompt-preview=""
      className="h-full w-full bg-[#171717]"
    >
      <div className="group/image absolute inset-4">
        {displayImage ? (
          <div
            data-canvas-node-image-input-actions=""
            className={cn(
              "relative flex h-full w-full items-center justify-center overflow-hidden rounded-[22px] bg-[#111111]",
              CANVAS_NODE_RADIUS_CLASSES.inner
            )}
          >
            <OptimizedImage
              src={
                resolveCanvasLodImageSrc(displayImage, null, isLowDetail) ??
                displayImage
              }
              alt="Source"
              className="nodrag pointer-events-none h-full w-full object-contain p-3"
              draggable={false}
            />
            <CanvasImageNodeInputActions
              hasImage={Boolean(displayImage)}
              canReplace={!resolvedInputs.hasConnectedSourceImages}
              canRemove={Boolean(sourceImage) && !resolvedInputs.hasConnectedSourceImages}
              disabled={isGenerating}
              onUpload={openFilePicker}
              onReplace={openFilePicker}
              onRemove={handleRemoveSourceImage}
              removeAriaLabel="Remove source image"
              className="absolute right-2 top-2 opacity-0 transition-opacity group-hover/image:opacity-100"
            />
          </div>
        ) : (
          <button
            className={cn(
              "flex h-full w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-[22px] bg-[#171717] text-xs font-medium text-zinc-500 transition-colors hover:bg-[#171717]",
              CANVAS_NODE_RADIUS_CLASSES.inner
            )}
            onClick={openFilePicker}
            type="button"
          >
            <Upload size={18} className="text-zinc-500" />
            <NodeEmptyState label="Connect or upload an image" />
          </button>
        )}
      </div>
    </NodeMediaPreviewFrame>
  );

  const imageToPromptControlsSlot = (
    <NodePillControlGroup className="min-w-0 flex-1">
      <div className="relative min-w-0" ref={modelDropdown.triggerRef}>
        <NodePillSelect
          label={
            selectedAIModel?.label ??
            (imageReversePromptModels.length === 0 ? "配置模型 →" : "选择模型")
          }
          ariaLabel={`Model: ${
            selectedAIModel?.label ??
            (imageReversePromptModels.length === 0 ? "配置识图反推模型" : "选择模型")
          }`}
          onClick={() => {
            if (imageReversePromptModels.length === 0) {
              runtime.openProviderSettings("google");
              return;
            }
            modelDropdown.toggle();
          }}
          disabled={false}
          active={modelDropdown.isOpen}
          className={cn(
            "w-[136px] max-w-full",
            imageReversePromptModels.length === 0 &&
              "!text-amber-200 ring-1 ring-inset ring-amber-400/35 hover:!bg-amber-500/15"
          )}
        />

        {modelDropdown.isOpen &&
        modelDropdown.position &&
        typeof document !== "undefined"
          ? createPortal(
              <div
                ref={modelDropdown.menuRef}
                className="fixed z-[160] w-[256px]"
                style={{
                  left: modelDropdown.position.left,
                  top: modelDropdown.position.top,
                }}
              >
                <CanvasDropdown
                  className="rounded-[18px] border-[#303030] bg-[#1d1d1d] p-0"
                  contentClassName="overflow-y-auto"
                >
                  <div className="border-b border-zinc-800/80 p-2">
                    <input
                      type="text"
                      placeholder="Search"
                      className="nowheel nodrag w-full border-none bg-transparent px-2 py-1 text-xs text-zinc-300 placeholder:text-zinc-600 focus:outline-none"
                      autoFocus
                      value={modelSearch}
                      onChange={(event) => setModelSearch(event.target.value)}
                    />
                  </div>
                  <div
                    className="scrollbar-subtle nowheel flex flex-col gap-0.5 overflow-y-auto p-1.5"
                    style={{ maxHeight: modelDropdown.position.maxHeight }}
                  >
                    {filteredAIModels.length > 0 ? (
                      filteredAIModels.map((model) => (
                        <button
                          key={model.modelKey}
                          className={cn(
                            "mx-1.5 flex items-center gap-2.5 rounded-[14px] px-3 py-2 text-left transition-colors hover:bg-white/5",
                            selectedAIModel?.modelKey === model.modelKey
                              ? "bg-white/8"
                              : ""
                          )}
                          onClick={() => handleModelChange(model.modelKey)}
                          type="button"
                        >
                          <div className="flex h-6 w-6 items-center justify-center rounded bg-[#2a2a2c] text-indigo-400">
                            <Wand2 size={12} />
                          </div>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-medium text-zinc-300">
                              {model.label}
                            </span>
                            <span className="truncate text-[10px] text-zinc-500">
                              {model.providerLabel}
                            </span>
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="px-2 py-3 text-xs text-zinc-500">
                        No compatible models
                      </div>
                    )}
                  </div>
                </CanvasDropdown>
              </div>,
              document.body
            )
          : null}
      </div>

      <div className="flex min-w-0 items-center gap-2">
        {(["descriptive", "custom"] as const).map((mode) => (
          <button
            key={mode}
            className={cn(
              CANVAS_NODE_PILL_CLASSES.surface,
              CANVAS_NODE_PILL_CLASSES.interactive,
              "px-4 text-[14px]",
              instructionMode === mode
                ? CANVAS_NODE_PILL_CLASSES.active
                : CANVAS_NODE_PILL_CLASSES.inactive
            )}
            onClick={() => handleInstructionModeChange(mode)}
            type="button"
          >
            <span>{IMAGE_TO_PROMPT_MODE_LABELS[mode]}</span>
          </button>
        ))}
      </div>
    </NodePillControlGroup>
  );

  const imageToPromptInstructionSlot = (
    <div
      className={cn(
        "group/prompt pointer-events-auto relative mb-4 bg-[#111111] p-4 pr-12",
        CANVAS_NODE_RADIUS_CLASSES.inner
      )}
    >
      <textarea
        className={cn(
          "scrollbar-subtle nodrag block h-20 w-full resize-none border-0 bg-transparent p-0 text-[14px] leading-relaxed text-zinc-300 outline-none transition-colors placeholder:text-[#737373]",
          instructionMode === "descriptive"
            ? "cursor-default text-[#4f4f4f]"
            : "nowheel"
        )}
        value={displayedInstruction}
        onChange={(event) => handleCustomPromptChange(event.target.value)}
        placeholder={DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION}
        readOnly={instructionMode === "descriptive"}
        aria-readonly={instructionMode === "descriptive"}
      />
      <CanvasInlineCopyButton
        value={displayedInstruction}
        label="Copy instruction"
        className="bottom-auto right-4 top-4"
        buttonClassName={CANVAS_NODE_PILL_CLASSES.copyButton}
      />
    </div>
  );

  const imageToPromptOutputSlot = (
    <div
      className={cn(
        "scrollbar-subtle nowheel group/prompt relative flex h-full min-h-0 w-full overflow-y-auto bg-[#111111] p-4 pb-10 pr-12 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-zinc-300",
        CANVAS_NODE_RADIUS_CLASSES.inner
      )}
      data-canvas-node-image-to-prompt-output=""
    >
      {isGenerating && !streamingPrompt ? (
        <NodeLoadingState
          label={
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <Loader size={18} className="text-cyan-400 animate-spin" />
              <span>Analyzing image</span>
            </div>
          }
        />
      ) : isGenerating && streamingPrompt ? (
        <div>
          {streamingPrompt}
          <span
            aria-hidden="true"
            className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-cyan-300 align-middle"
          />
        </div>
      ) : runLifecycle.errorMessage ? (
        <div className="flex h-full items-center justify-center text-center text-xs leading-relaxed text-rose-300">
          {runLifecycle.errorMessage}
        </div>
      ) : generatedPrompt ? (
        <div>{generatedPrompt}</div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-center">
          <NodeEmptyState label="Generated prompt will appear here" />
        </div>
      )}
      <CanvasInlineCopyButton value={generatedPrompt ?? ""} label="Copy prompt" />
    </div>
  );

  return (
    <div
      className="pointer-events-auto relative group/node"
      data-testid="canvas-node-image-to-prompt"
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
          isRunning={isGenerating}
          onCancelRun={runLifecycle.cancelActiveRun}
          runDisabled={isGenerating}
          runChildren={
            isGenerating ? (
              <Loader size={14} className="animate-spin" />
            ) : (
              <Play size={14} fill="currentColor" />
            )
          }
          isFrozen={isFrozen}
          canFreeze={canFreeze}
          onToggleFreeze={handleToggleFreeze}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </NodeFloatingToolbar>

      <input {...fileInputProps} />

      <ReverseMediaNodeTemplate
        title={title}
        icon={Wand2}
        tone="utility"
        selected={selected}
        titlePlacement="outside"
        hideHeader
        borderless
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={Wand2}
            data-canvas-node-image-to-prompt-title=""
          />
        }
        className="overflow-visible !border-0 !bg-transparent outline-none"
        bodyClassName="overflow-visible"
        bodyTestId="canvas-node-image-to-prompt-body"
        status={nodeStatus}
        resizeControls={
          <CanvasResizeCorners
            variant="node"
            visible={selected}
            testIdPrefix="canvas-node-image-to-prompt-resize"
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
            />

            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="out"
              kind="text"
            />
          </>
        }
      >
        <div
          data-canvas-node-image-to-prompt-card=""
          style={sizeStyle}
          className={cn(
            "relative flex h-full w-full flex-col overflow-hidden rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
            selected
              ? "border-[var(--canvas-accent)]"
              : "border-[#2a2a2a]"
          )}
        >
          <div className="relative h-[156px] min-h-[156px] shrink-0">
            {imageInputPreviewSlot}
          </div>

          <div
            data-canvas-node-image-to-prompt-bottom=""
            className="flex min-h-0 flex-1 flex-col px-6 pb-5 pt-4"
          >
            {imageToPromptInstructionSlot}

            <div className="h-full min-h-0 flex-1">{imageToPromptOutputSlot}</div>

            <div
              data-canvas-node-image-to-prompt-controls=""
              className="pointer-events-auto mt-2 flex max-w-full shrink-0 flex-wrap items-start justify-between gap-3"
            >
              {imageToPromptControlsSlot}

              <NodePillRunButton
                isRunning={isGenerating}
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
      </ReverseMediaNodeTemplate>
    </div>
  );
}

export default React.memo(ImageToPromptNode);
