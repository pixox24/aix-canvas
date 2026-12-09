"use client";

import { createPortal } from "react-dom";
import { Settings } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { CanvasInlineCopyButton } from "@/components/canvas-space/CanvasInlineCopyButton";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { CANVAS_NODE_PILL_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import {
  NodePillControlGroup,
  NodePillIconButton,
  NodePillRunButton,
  NodePillSelect,
  NodePillStepper,
} from "@/components/canvas-space/node-runtime/NodePillControls";
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import { useOptionalCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import type { FrontendModelConfig } from "@/lib/model-config";
import type { CanvasRatioId } from "@/lib/canvas-space/canvas-ratios";
import { IMAGE_GENERATOR_COUNT_LIMITS } from "@/lib/canvas-space/image-generator-schema";
import { cn } from "@/lib/utils";

export type ImageGeneratorRatioOption = {
  id: CanvasRatioId;
  label: string;
  icon: LucideIcon;
  iconClassName: string;
};

export function ImageGeneratorControls({
  promptValue,
  copyValue,
  promptEditable,
  promptPlaceholder,
  shouldLockPromptWheel,
  onPromptChange,
  onPromptFocus,
  onPromptBlur,
  generationCount,
  onGenerationCountChange,
  imageModels,
  filteredModels,
  selectedModel,
  modelSearch,
  onModelSearchChange,
  onModelChange,
  ratioOptions,
  selectedRatio,
  onRatioChange,
  propertiesOpen,
  onToggleProperties,
  isRunning,
  canRun,
  disabledReason,
  onRun,
  onCancel,
}: {
  promptValue: string;
  copyValue: string;
  promptEditable: boolean;
  promptPlaceholder: string;
  shouldLockPromptWheel: boolean;
  onPromptChange: (value: string) => void;
  onPromptFocus: () => void;
  onPromptBlur: () => void;
  generationCount: number;
  onGenerationCountChange: (value: number) => void;
  imageModels: FrontendModelConfig[];
  filteredModels: FrontendModelConfig[];
  selectedModel: FrontendModelConfig | null;
  modelSearch: string;
  onModelSearchChange: (value: string) => void;
  onModelChange: (modelId: string) => void;
  ratioOptions: ImageGeneratorRatioOption[];
  selectedRatio: ImageGeneratorRatioOption;
  onRatioChange: (ratio: ImageGeneratorRatioOption) => void;
  propertiesOpen: boolean;
  onToggleProperties: () => void;
  isRunning: boolean;
  canRun: boolean;
  disabledReason: string | null;
  onRun: () => void;
  onCancel?: () => void;
}) {
  const runtime = useOptionalCanvasRuntime();
  const modelDropdown = useCanvasFloatingDropdown();
  const ratioDropdown = useCanvasFloatingDropdown();

  return (
    <div
      data-canvas-node-image-pilot-bottom=""
      className="shrink-0 px-8 pb-5 pt-4"
    >
      <div className="group/prompt pointer-events-auto relative mb-7">
        <textarea
          className={cn(
            "scrollbar-subtle nodrag nowheel block h-16 w-full resize-none border-0 bg-transparent p-0 pr-10 text-[17px] font-medium leading-relaxed text-zinc-200 outline-none placeholder:text-[#737373] disabled:cursor-not-allowed disabled:opacity-75",
            shouldLockPromptWheel && "nowheel"
          )}
          value={promptValue}
          onChange={(event) => onPromptChange(event.target.value)}
          onFocus={onPromptFocus}
          onBlur={onPromptBlur}
          placeholder={promptPlaceholder}
          disabled={!promptEditable}
        />
        <CanvasInlineCopyButton
          value={copyValue}
          label="Copy prompt"
          className="bottom-auto right-4 top-0"
          buttonClassName={CANVAS_NODE_PILL_CLASSES.copyButton}
        />
      </div>

      <div
        data-canvas-node-image-pilot-controls=""
        className="pointer-events-auto flex items-center justify-between gap-3"
      >
        <NodePillControlGroup className="flex-1">
          <NodePillStepper
            valueLabel={`x${generationCount}`}
            decrementLabel="Decrease generation count"
            incrementLabel="Increase generation count"
            canDecrement={
              generationCount > IMAGE_GENERATOR_COUNT_LIMITS.min
            }
            canIncrement={
              generationCount < IMAGE_GENERATOR_COUNT_LIMITS.max
            }
            onDecrement={() => onGenerationCountChange(generationCount - 1)}
            onIncrement={() => onGenerationCountChange(generationCount + 1)}
            tooltip="Number of generations"
            className="w-[96px]"
          />

          <div className="relative" ref={modelDropdown.triggerRef}>
            <NodePillSelect
              label={
                selectedModel?.name ??
                (imageModels.length === 0 ? "配置模型 →" : "选择模型")
              }
              ariaLabel={
                selectedModel?.name ??
                (imageModels.length === 0 ? "配置 AI 生图模型" : "选择模型")
              }
              onClick={() => {
                if (imageModels.length === 0) {
                  runtime?.openProviderSettings("openai");
                  return;
                }
                modelDropdown.toggle();
                ratioDropdown.close();
              }}
              disabled={imageModels.length === 0 && !runtime}
              active={modelDropdown.isOpen}
              className={cn(
                "w-[148px]",
                imageModels.length === 0 &&
                  runtime &&
                  "!text-amber-200 ring-1 ring-inset ring-amber-400/35 hover:!bg-amber-500/15"
              )}
            />

            {modelDropdown.isOpen &&
            modelDropdown.position &&
            typeof document !== "undefined"
              ? createPortal(
                  <div
                    ref={modelDropdown.menuRef}
                    className="fixed z-[160] w-[264px]"
                    style={{
                      left: modelDropdown.position.left,
                      top: modelDropdown.position.top,
                    }}
                  >
                    <CanvasDropdown
                      className="rounded-[18px] border-[#303030] bg-[#1d1d1d] p-0"
                      contentClassName="overflow-y-auto"
                    >
                      <div className="p-2.5">
                        <input
                          type="text"
                          placeholder="Search"
                          className="nowheel nodrag w-full border-none bg-transparent px-2 py-1 text-sm font-semibold text-zinc-200 placeholder:text-[#737373] focus:outline-none"
                          autoFocus
                          value={modelSearch}
                          onChange={(event) =>
                            onModelSearchChange(event.target.value)
                          }
                        />
                      </div>
                      <div className="h-px bg-[#2a2a2a]" />
                      <div
                        style={{ maxHeight: modelDropdown.position.maxHeight }}
                      >
                        {filteredModels.map((model) => (
                          <button
                            key={model.id}
                            type="button"
                            className={cn(
                              CANVAS_NODE_PILL_CLASSES.dropdownItem,
                              selectedModel?.id === model.id
                                ? CANVAS_NODE_PILL_CLASSES.dropdownItemActive
                                : CANVAS_NODE_PILL_CLASSES.dropdownItemInactive
                            )}
                            onClick={() => {
                              onModelChange(model.id);
                              modelDropdown.close();
                            }}
                          >
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-semibold text-zinc-100">
                                {model.name}
                              </span>
                              <span className="text-[11px] text-zinc-500">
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

          <div className="relative" ref={ratioDropdown.triggerRef}>
            <NodePillSelect
              label={selectedRatio.label}
              icon={selectedRatio.icon}
              iconClassName={cn(selectedRatio.iconClassName, "text-zinc-300")}
              ariaLabel={`Ratio ${selectedRatio.label}`}
              onClick={() => {
                ratioDropdown.toggle();
                modelDropdown.close();
              }}
              active={ratioDropdown.isOpen}
              className="w-[116px]"
            />

            {ratioDropdown.isOpen &&
            ratioDropdown.position &&
            typeof document !== "undefined"
              ? createPortal(
                  <div
                    ref={ratioDropdown.menuRef}
                    className="fixed z-[160] w-[132px]"
                    style={{
                      left: ratioDropdown.position.left,
                      top: ratioDropdown.position.top,
                    }}
                  >
                    <CanvasDropdown
                      className="rounded-[18px] border-[#303030] bg-[#1d1d1d]"
                      contentClassName="overflow-y-auto"
                    >
                      <div
                        style={{ maxHeight: ratioDropdown.position.maxHeight }}
                      >
                        {ratioOptions.map((ratio) => (
                          <button
                            key={ratio.id}
                            type="button"
                            className={cn(
                              CANVAS_NODE_PILL_CLASSES.dropdownItem,
                              "gap-3",
                              selectedRatio.id === ratio.id
                                ? CANVAS_NODE_PILL_CLASSES.dropdownItemActive
                                : CANVAS_NODE_PILL_CLASSES.dropdownItemInactive
                            )}
                            onClick={() => {
                              onRatioChange(ratio);
                              ratioDropdown.close();
                            }}
                          >
                            <ratio.icon
                              size={12}
                              className={ratio.iconClassName}
                            />
                            <span className="text-sm font-bold">
                              {ratio.label}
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

          <NodePillIconButton
            icon={Settings}
            ariaLabel="Toggle properties"
            active={propertiesOpen}
            onClick={onToggleProperties}
          />
        </NodePillControlGroup>

        <NodePillRunButton
          isRunning={isRunning}
          canRun={canRun}
          disabledReason={disabledReason}
          onRun={onRun}
          onCancel={onCancel}
          title={CANVAS_ACTION_SHORTCUTS.runToHere.description}
        />
      </div>
    </div>
  );
}
