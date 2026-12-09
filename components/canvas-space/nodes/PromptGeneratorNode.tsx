"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Position, type NodeProps, useReactFlow } from "@xyflow/react";
import { Check, Copy, Sparkles, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { CanvasInlineCopyButton } from "@/components/canvas-space/CanvasInlineCopyButton";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import { TextGeneratorNodeTemplate } from "@/components/canvas-space/node-templates/TextGeneratorNodeTemplate";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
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
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import {
  NodePrimaryToolbarActions,
  NodeToolbarAction,
} from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import {
  usePromptGeneratorResolvedInputs,
} from "@/components/canvas-space/nodes/prompt-generator/usePromptGeneratorResolvedInputs";
import { usePromptGeneratorRunner } from "@/components/canvas-space/nodes/prompt-generator/usePromptGeneratorRunner";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { useCanvasPromptGenerateRun } from "@/components/canvas-space/node-runtime/useCanvasPromptGenerateRun";
import { CANVAS_NODE_PILL_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import CanvasResonanceLoader from "@/components/canvas-space/CanvasResonanceLoader";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import { modelOptionSupportsCanvasPromptGenerate } from "@/lib/canvas-space/ai-model-options";

function PromptGeneratorNode({
  data,
  selected,
  id,
}: NodeProps) {
  const nodeData = data as Record<string, unknown> & {
    label?: string;
    prompt?: string;
    text?: string | null;
    modelKey?: string;
    isFrozen?: boolean;
  };
  const runtime = useCanvasRuntime();
  const promptGenerateModels = useMemo(
    () =>
      runtime.aiModels.filter((model) =>
        modelOptionSupportsCanvasPromptGenerate(model)
      ),
    [runtime.aiModels]
  );
  const defaultPromptGenerateModel = promptGenerateModels[0] ?? null;
  const persistedModel =
    promptGenerateModels.find((model) => model.modelKey === nodeData.modelKey) ??
    defaultPromptGenerateModel;
  const [prompt, setPrompt] = useState((nodeData.prompt as string) || "");
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(
    (nodeData.text as string) || null
  );
  const [selectedModelKey, setSelectedModelKey] = useState(
    persistedModel?.modelKey ?? ""
  );
  const [isPromptFocused, setIsPromptFocused] = useState(false);
  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const [copied, setCopied] = useState(false);
  const modelDropdown = useCanvasFloatingDropdown();
  const selectedModel =
    promptGenerateModels.find((model) => model.modelKey === selectedModelKey) ??
    defaultPromptGenerateModel;

  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } = useReactFlow();
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle: `Prompt Gen #${displayId}`,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
  });
  const runLifecycle = useCanvasNodeRunLifecycle();
  const isGenerating = runLifecycle.status === "running";
  const [streamingPrompt, setStreamingPrompt] = useState<string | null>(null);
  const runPromptGenerate = useCanvasPromptGenerateRun({
    nodeId: id,
    runPromptGenerate: runtime.runPromptGenerate,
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
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "promptGenerator",
    data: nodeData,
  });
  const resolvedInputs = usePromptGeneratorResolvedInputs({
    nodeId: id,
    localPrompt: prompt,
  });
  const promptValue = resolvedInputs.promptDisplayValue;
  const shouldLockPromptWheel =
    isPromptFocused && resolvedInputs.isPromptEditable;
  const runner = usePromptGeneratorRunner({
    nodeId: id,
    localPrompt: prompt,
    resolvedPrompt: resolvedInputs.resolvedPrompt,
    promptSource: resolvedInputs.promptSource,
    selectedModelId: selectedModel?.modelKey ?? "",
    hasModel: Boolean(selectedModel),
    isRunning: isGenerating,
    isFrozen,
    runPromptGenerate,
    onGenerated: (result) => {
      setGeneratedPrompt(result);
      updateNodeData(id, { text: result });
    },
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    getEdges,
    getNodes,
    setEdges,
  });
  const { handleRunCurrentNode, handleRunToHere } = runner;

  const handleDelete = useCanvasNodeDelete(id, {
    onBeforeDelete: runLifecycle.cancelActiveRun,
  });

  useEffect(() => {
    if (!resolvedInputs.hasUpstreamText && typeof nodeData.prompt === "string") {
      setPrompt(nodeData.prompt);
    }
  }, [nodeData.prompt, resolvedInputs.hasUpstreamText]);

  useEffect(() => {
    if (
      typeof nodeData.modelKey === "string" &&
      nodeData.modelKey !== selectedModelKey
    ) {
      setSelectedModelKey(nodeData.modelKey);
    }
  }, [nodeData.modelKey, selectedModelKey]);

  useEffect(() => {
    if (!selectedModelKey && defaultPromptGenerateModel) {
      setSelectedModelKey(defaultPromptGenerateModel.modelKey);
    }
  }, [defaultPromptGenerateModel, selectedModelKey]);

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
        type: "promptGenerator",
        data: data as Record<string, unknown>,
      })
    );
  };

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "promptGenerator", data: nodeData },
        "text-in"
      );

      if (frozenOutput) return frozenOutput;

      return await handleRunToHere(context);
    });
  }, [nodeData, handleRunCurrentNode, handleRunToHere, id]);

  const handleCopy = () => {
    if (generatedPrompt) {
      navigator.clipboard.writeText(generatedPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.runCurrent.matcher,
        action: () => handleRunCurrentNode(),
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

  const promptOutputSlot = (
    <div
      data-canvas-node-prompt-generator-output=""
      className="relative flex min-h-[240px] w-full flex-1 flex-col overflow-hidden bg-zinc-950"
    >
      <AnimatePresence mode="wait">
        {isGenerating && !streamingPrompt ? (
          <motion.div
            key="generating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center overflow-hidden bg-zinc-950"
          >
            <CanvasResonanceLoader label="Generating" />
          </motion.div>
        ) : (isGenerating && streamingPrompt) || generatedPrompt ? (
          <motion.div
            key="generated"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="scrollbar-subtle group/prompt relative h-full w-full overflow-y-auto nowheel p-6 pb-12 pr-14 text-[15px] font-medium leading-relaxed text-zinc-200"
          >
            {isGenerating ? streamingPrompt : generatedPrompt}
            {isGenerating ? (
              <span
                aria-hidden="true"
                className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-zinc-300 align-middle"
              />
            ) : null}
            {!isGenerating ? (
              <CanvasInlineCopyButton
                value={generatedPrompt ?? ""}
                label="Copy prompt"
                className="bottom-auto right-4 top-4"
                buttonClassName={CANVAS_NODE_PILL_CLASSES.copyButton}
              />
            ) : null}
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            className="flex flex-1 items-center justify-center"
          >
            <NodeEmptyState label="No prompt yet" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  const promptInputSlot = (
    <div
      data-canvas-node-prompt-generator-bottom=""
      className="shrink-0 px-8 pb-5 pt-4"
    >
      <div className="group/prompt pointer-events-auto relative mb-7">
        <textarea
          className={cn(
            "scrollbar-subtle nodrag block h-16 w-full resize-none border-0 bg-transparent p-0 pr-10 text-[17px] font-medium leading-relaxed text-zinc-200 outline-none transition-colors placeholder:text-[#737373] disabled:cursor-not-allowed disabled:opacity-75",
            shouldLockPromptWheel && "nowheel"
          )}
          value={promptValue}
          onChange={(e) => {
            setPrompt(e.target.value);
            updateNodeData(id, { prompt: e.target.value });
          }}
          onFocus={() => setIsPromptFocused(true)}
          onBlur={() => setIsPromptFocused(false)}
          placeholder={
            resolvedInputs.hasUpstreamText
              ? "Receiving input from upstream..."
              : "Type a simple idea (e.g., 'a cat in space')..."
          }
          disabled={resolvedInputs.hasUpstreamText}
        />
        <CanvasInlineCopyButton
          value={promptValue}
          label="Copy prompt"
          className="bottom-auto right-4 top-0"
          buttonClassName={CANVAS_NODE_PILL_CLASSES.copyButton}
        />
      </div>

      <div
        data-canvas-node-prompt-generator-controls=""
        className="pointer-events-auto flex items-center justify-between gap-3"
      >
        <NodePillControlGroup className="flex-1">
          <div className="relative shrink-0" ref={modelDropdown.triggerRef}>
            <NodePillSelect
              label={
                selectedModel?.label ??
                (promptGenerateModels.length === 0 ? "配置模型 →" : "选择模型")
              }
              icon={Sparkles}
              iconClassName={
                promptGenerateModels.length === 0
                  ? "text-amber-300"
                  : "text-indigo-400"
              }
              ariaLabel={
                selectedModel?.label ??
                (promptGenerateModels.length === 0
                  ? "配置文本扩写模型"
                  : "选择模型")
              }
              onClick={() => {
                if (promptGenerateModels.length === 0) {
                  runtime.openProviderSettings("openai");
                  return;
                }
                modelDropdown.toggle();
              }}
              disabled={false}
              active={modelDropdown.isOpen}
              className={cn(
                "w-[180px]",
                promptGenerateModels.length === 0 &&
                  "!text-amber-200 ring-1 ring-inset ring-amber-400/35 hover:!bg-amber-500/15"
              )}
            />

            {modelDropdown.isOpen &&
            modelDropdown.position &&
            typeof document !== "undefined"
              ? createPortal(
                  <div
                    ref={modelDropdown.menuRef}
                    className="fixed z-[160] w-[232px]"
                    style={{
                      left: modelDropdown.position.left,
                      top: modelDropdown.position.top,
                    }}
                  >
                    <CanvasDropdown
                      className="rounded-[18px] border-[#303030] bg-[#1d1d1d]"
                      contentClassName="overflow-y-auto"
                    >
                      <div
                        style={{ maxHeight: modelDropdown.position.maxHeight }}
                      >
                        {promptGenerateModels.map((model) => (
                          <button
                            key={model.modelKey}
                            className={cn(
                              "mx-1.5 flex items-center gap-2.5 rounded-[14px] px-3 py-2 text-left transition-colors hover:bg-white/5",
                              selectedModel?.modelKey === model.modelKey
                                ? "bg-white/10 text-white"
                                : "text-zinc-400 hover:text-zinc-200"
                            )}
                            onClick={() => {
                              const modelKey = model.modelKey;
                              setSelectedModelKey(modelKey);
                              updateNodeData(id, { modelKey });
                              modelDropdown.close();
                            }}
                            type="button"
                          >
                            <Sparkles size={13} className="text-indigo-400" />
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-semibold">
                                {model.label}
                              </span>
                              <span className="truncate text-[10px] text-zinc-500">
                                {model.providerLabel}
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
        </NodePillControlGroup>

        <NodePillRunButton
          isRunning={isGenerating}
          canRun={runner.canRun}
          disabledReason={runner.disabledReason}
          onRun={() => handleRunToHere()}
          onCancel={runLifecycle.cancelActiveRun}
          runningLabel="Generating..."
          title={CANVAS_ACTION_SHORTCUTS.runToHere.description}
          ariaDisabled={isGenerating || !runner.canRun}
        />
      </div>
    </div>
  );

  return (
    <div
      className="pointer-events-auto relative"
      data-testid="canvas-node-prompt-generator"
    >
      <NodeFloatingToolbar
        isVisible={showNodeToolbar}
        offset={36}
        contentClassName="bg-zinc-900/90"
      >
        <NodePrimaryToolbarActions
          onRunCurrent={() => handleRunCurrentNode()}
          isRunning={isGenerating}
          onCancelRun={runLifecycle.cancelActiveRun}
          runDisabled={isGenerating}
          isFrozen={isFrozen}
          canFreeze={canFreeze}
          onToggleFreeze={handleToggleFreeze}
          extraActions={
            generatedPrompt ? (
              <NodeToolbarAction
                label={CANVAS_ACTION_SHORTCUTS.copy.label}
                shortcut={CANVAS_ACTION_SHORTCUTS.copy.key}
                onClick={handleCopy}
              >
                {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
              </NodeToolbarAction>
            ) : null
          }
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </NodeFloatingToolbar>

      <TextGeneratorNodeTemplate
        title={titleState.title}
        icon={Wand2}
        tone="generate"
        selected={selected}
        titlePlacement="outside"
        hideHeader
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={Wand2}
            data-canvas-node-prompt-generator-title=""
          />
        }
        className={cn(
          "h-[520px] w-[500px] overflow-visible rounded-[28px] !border-[2px] !bg-[#181818] outline-none transition-[border-color] duration-500",
          selected ? "!border-[var(--canvas-accent)]" : "!border-[#2a2a2a]"
        )}
        bodyClassName="flex min-h-0 flex-col overflow-hidden rounded-[26px] bg-[#181818]"
        bodyTestId="canvas-node-prompt-generator-body"
        handles={
          <>
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="text-in"
              kind="text"
            />

            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="out"
              kind="text"
            />
          </>
        }
        status={nodeStatus}
      >
        <div
          data-canvas-node-prompt-generator-card=""
          className="flex min-h-0 flex-1 flex-col"
        >
          {promptOutputSlot}
          {promptInputSlot}
        </div>
      </TextGeneratorNodeTemplate>
    </div>
  );
}

export default React.memo(PromptGeneratorNode);
