"use client";

import { createPortal } from "react-dom";
import { Settings, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import CanvasDropdown from "@/components/canvas-space/CanvasDropdown";
import { CanvasInlineCopyButton } from "@/components/canvas-space/CanvasInlineCopyButton";
import { CANVAS_NODE_PILL_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import {
  NodePillControlGroup,
  NodePillIconButton,
  NodePillRunButton,
  NodePillSelect,
} from "@/components/canvas-space/node-runtime/NodePillControls";
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import { useOptionalCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { resolveCanvasLodImageSrc } from "@/components/canvas-space/useCanvasViewportLod";
import type { CanvasOrderedImageInputItem } from "@/lib/canvas-space/run-modes";
import type { FrontendModelConfig } from "@/lib/model-config";
import { cn } from "@/lib/utils";
import OptimizedImage from "@/components/shared/OptimizedImage";

export type ImageEditRatioOption = {
  id: string;
  label: string;
  icon: LucideIcon;
  iconClassName: string;
};

export function ImageEditControls({
  connectedImageInputItems,
  connectedInputTrayHeight,
  promptValue,
  hasUpstreamText,
  shouldLockPromptWheel,
  onPromptChange,
  onPromptFocus,
  onPromptBlur,
  imageModels,
  selectedModel,
  modelSearch,
  onModelSearchChange,
  onModelChange,
  selectedRatio,
  ratios,
  onRatioChange,
  propertiesOpen,
  onToggleProperties,
  isGenerating,
  canRun,
  disabledReason,
  onRun,
  onCancel,
}: {
  connectedImageInputItems: readonly CanvasOrderedImageInputItem[];
  connectedInputTrayHeight: number;
  promptValue: string;
  hasUpstreamText: boolean;
  shouldLockPromptWheel: boolean;
  onPromptChange: (value: string) => void;
  onPromptFocus: () => void;
  onPromptBlur: () => void;
  imageModels: readonly FrontendModelConfig[];
  selectedModel: FrontendModelConfig | null;
  modelSearch: string;
  onModelSearchChange: (value: string) => void;
  onModelChange: (modelId: string) => void;
  selectedRatio: ImageEditRatioOption;
  ratios: readonly ImageEditRatioOption[];
  onRatioChange: (ratio: ImageEditRatioOption) => void;
  propertiesOpen: boolean;
  onToggleProperties: () => void;
  isGenerating: boolean;
  canRun: boolean;
  disabledReason: string | null;
  onRun: () => void;
  onCancel?: () => void;
}) {
  const runtime = useOptionalCanvasRuntime();
  const filteredModels = imageModels.filter((model) =>
    model.name.toLowerCase().includes(modelSearch.toLowerCase())
  );
  const modelDropdown = useCanvasFloatingDropdown();
  const ratioDropdown = useCanvasFloatingDropdown();
  const hasConnectedImageInputs = connectedImageInputItems.length > 0;

  return (
    <div
      data-canvas-node-image-edit-bottom=""
      className="shrink-0 px-8 pb-5 pt-4"
    >
      <div className="group/prompt pointer-events-auto relative mb-7">
        <motion.div
          data-image-edit-input-tray
          initial={false}
          animate={{
            height: hasConnectedImageInputs ? connectedInputTrayHeight : 0,
            opacity: hasConnectedImageInputs ? 1 : 0,
          }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="overflow-hidden"
          aria-hidden={!hasConnectedImageInputs}
        >
          <AnimatePresence initial={false}>
            {hasConnectedImageInputs ? (
              <motion.div
                key="connected-image-inputs"
                data-image-edit-input-strip
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="nodrag nopan nowheel scrollbar-subtle flex h-9 max-w-[calc(100%-3.75rem)] items-center gap-1.5 overflow-x-auto overflow-y-hidden py-0.5 pr-2"
                onPointerDownCapture={(event) => event.stopPropagation()}
                onWheelCapture={(event) => event.stopPropagation()}
              >
                {connectedImageInputItems.map((item, index) => {
                  const sourceLabel = item.sourceNodeLabel ?? item.sourceNodeId;
                  const stackLabel =
                    item.stackIndex !== null
                      ? `${sourceLabel} - ${item.stackIndex + 1}/${item.stackCount}`
                      : sourceLabel;

                  return (
                    <div
                      key={`${item.sourceEdgeId}-${item.stackIndex ?? "single"}-${index}`}
                      aria-label={`Input image ${index + 1}`}
                      title={stackLabel}
                      className="group/input-thumb relative h-8 w-8 shrink-0 overflow-hidden rounded border border-white/10 bg-zinc-900"
                    >
                      <OptimizedImage
                        src={
                          resolveCanvasLodImageSrc(
                            item.imageSrc,
                            item.imageAsset,
                            true
                          ) ?? item.imageSrc
                        }
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute left-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-sm bg-black/70 px-0.5 text-[9px] font-semibold leading-none text-zinc-100">
                        {index + 1}
                      </span>
                    </div>
                  );
                })}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
        <div className="relative">
          <textarea
            className={cn(
              "scrollbar-subtle nodrag block h-16 w-full resize-none border-0 bg-transparent p-0 pr-10 text-[17px] font-medium leading-relaxed text-zinc-200 outline-none transition-colors placeholder:text-[#737373] disabled:cursor-not-allowed disabled:opacity-75",
              shouldLockPromptWheel && "nowheel"
            )}
            value={promptValue}
            onChange={(event) => onPromptChange(event.target.value)}
            onFocus={onPromptFocus}
            onBlur={onPromptBlur}
            placeholder={
              hasUpstreamText
                ? "Receiving instruction from upstream..."
                : "E.g., Turn the background to winter, make the cat wear sunglasses..."
            }
            disabled={hasUpstreamText}
          />
          <CanvasInlineCopyButton
            value={promptValue}
            label="Copy prompt"
            className="bottom-auto right-4 top-0"
            buttonClassName={CANVAS_NODE_PILL_CLASSES.copyButton}
          />
        </div>
      </div>

      <div
        data-canvas-node-image-edit-controls=""
        className="pointer-events-auto flex items-center justify-between gap-3"
      >
        <NodePillControlGroup className="flex-1">
          <div className="relative" ref={modelDropdown.triggerRef}>
            <NodePillSelect
              label={
                selectedModel?.name ??
                (imageModels.length === 0 ? "配置模型 →" : "选择模型")
              }
              ariaLabel={
                selectedModel?.name ??
                (imageModels.length === 0 ? "配置 AI 改图模型" : "选择模型")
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
                        {ratios.map((ratio) => (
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
          isRunning={isGenerating}
          canRun={canRun}
          disabledReason={disabledReason}
          onRun={onRun}
          onCancel={onCancel}
          runningLabel="Editing..."
          title={CANVAS_ACTION_SHORTCUTS.runToHere.description}
          ariaDisabled={isGenerating || !canRun}
        />
      </div>
    </div>
  );
}
