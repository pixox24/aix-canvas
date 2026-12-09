"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useReactFlow, useStore } from "@xyflow/react";
import { Dices, RotateCcw, X } from "lucide-react";
import { getCanvasNodeMenuItem } from "@/components/canvas-space/canvas-node-registry";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { filterCanvasModelsByUseCase } from "@/lib/canvas-space/model-capabilities";
import { getSystemFieldKind } from "@/lib/model-field-routing";
import { getPrimaryField, type FrontendModelField } from "@/lib/model-config";
import { CANVAS_RATIO_OPTIONS } from "@/lib/canvas-space/canvas-ratios";
import {
  type CanvasImageGeneratorNodeData,
  IMAGE_GENERATOR_COUNT_LIMITS,
  buildImageGeneratorDataPatch,
  clampImageGeneratorCount,
} from "@/lib/canvas-space/image-generator-schema";

type CanvasModelNodeData = {
  label?: string;
  prompt?: string;
  text?: string;
  image?: string;
  modelId?: string;
  modelKey?: string;
  ratio?: string;
  generationCount?: number;
  resolutionPreset?: string;
  fieldValues?: Record<string, string>;
  errorMessage?: string | null;
};

const RIGHT_PANEL_TEXT_COMMIT_DEBOUNCE_MS = 250;

type RightPanelNodeSnapshot = {
  id: string;
  type?: string;
  data: unknown;
} | null;

function areRightPanelNodeSnapshotsEqual(
  left: RightPanelNodeSnapshot,
  right: RightPanelNodeSnapshot
) {
  return (
    left?.id === right?.id &&
    left?.type === right?.type &&
    left?.data === right?.data
  );
}

function mergeCanvasModelNodeDataPatch(
  currentPatch: Partial<CanvasModelNodeData> | null,
  nextPatch: Partial<CanvasModelNodeData>
) {
  const mergedPatch: Partial<CanvasModelNodeData> = {
    ...(currentPatch ?? {}),
    ...nextPatch,
  };

  if (currentPatch?.fieldValues || nextPatch.fieldValues) {
    mergedPatch.fieldValues = {
      ...(currentPatch?.fieldValues ?? {}),
      ...(nextPatch.fieldValues ?? {}),
    };
  }

  return mergedPatch;
}

function shouldUseDraftFieldValue(field: FrontendModelField) {
  return field.fieldType !== "select" && field.fieldType !== "switch";
}

function generateRandomSeedString() {
  return String(Math.floor(Math.random() * 2_147_483_646) + 1);
}

function FieldControl({
  field,
  value,
  onChange,
  onCommit,
}: {
  field: FrontendModelField;
  value: string;
  onChange: (value: string) => void;
  onCommit?: () => void;
}) {
  if (field.fieldType === "select") {
    return (
      <select
        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none focus:border-[var(--canvas-accent)]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  if (field.fieldType === "switch") {
    return (
      <label className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200">
        <span>{value === "true" ? "开启" : "关闭"}</span>
        <input
          className="h-4 w-4 accent-[var(--canvas-accent)]"
          type="checkbox"
          checked={value === "true"}
          onChange={(event) => onChange(String(event.target.checked))}
        />
      </label>
    );
  }

  if (field.fieldType === "slider") {
    const min = field.minValue ?? 0;
    const max = field.maxValue ?? 100;
    const numericVal = Number.isFinite(Number(value)) ? Number(value) : min;
    return (
      <div className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
        <input
          type="range"
          min={min}
          max={max}
          step={max <= 1 ? 0.05 : 1}
          value={numericVal}
          onChange={(event) => onChange(event.target.value)}
          onMouseUp={onCommit}
          onTouchEnd={onCommit}
          className="nodrag h-1.5 flex-1 cursor-pointer accent-zinc-100"
        />
        <span className="w-10 text-right font-mono text-[11px] tabular-nums text-zinc-300">
          {numericVal}
        </span>
      </div>
    );
  }

  if (field.originalKey === "seed") {
    return (
      <div className="flex items-center gap-1.5">
        <input
          className="nowheel nodrag min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--canvas-accent)]"
          type="number"
          min={0}
          max={2147483647}
          value={value}
          placeholder={field.placeholder ?? "留空自动随机"}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onCommit}
        />
        <button
          type="button"
          title="随机生成一个锁定种子"
          aria-label="随机生成种子"
          onClick={() => {
            onChange(generateRandomSeedString());
            onCommit?.();
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
        >
          <Dices className="h-3.5 w-3.5" />
        </button>
        {value ? (
          <button
            type="button"
            title="清空种子（恢复每次随机）"
            aria-label="清空种子"
            onClick={() => {
              onChange("");
              onCommit?.();
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    );
  }

  if (field.fieldType === "textarea") {
    return (
      <textarea
        className="scrollbar-subtle nowheel nodrag h-20 w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--canvas-accent)]"
        value={value}
        placeholder={field.placeholder ?? undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
      />
    );
  }

  return (
    <input
      className="nowheel nodrag w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--canvas-accent)]"
      type={field.fieldType === "number" ? "number" : "text"}
      value={value}
      placeholder={field.placeholder ?? undefined}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onCommit}
    />
  );
}

export default function RightPanel({
  nodeId,
  onClose,
}: {
  nodeId: string;
  onClose: () => void;
}) {
  const runtime = useCanvasRuntime();
  const { updateNodeData } = useReactFlow();
  const node = useStore((state): RightPanelNodeSnapshot => {
    const userNode =
      state.nodeLookup.get(nodeId)?.internals.userNode ?? null;

    return userNode
      ? {
          id: userNode.id,
          type: userNode.type,
          data: userNode.data,
        }
      : null;
  }, areRightPanelNodeSnapshotsEqual);

  const data = (node?.data ?? {}) as CanvasModelNodeData;
  const nodeType = node?.type ?? "";
  const isImageGenOrEdit = nodeType === "image" || nodeType === "imageEdit";
  const isTextLikeNode =
    nodeType === "text" ||
    nodeType === "stickyNote" ||
    nodeType === "promptGenerator";
  const nodeMeta = getCanvasNodeMenuItem(nodeType);

  const capability = nodeType === "imageEdit" ? "image_edit" : "image_generate";
  const models = filterCanvasModelsByUseCase(runtime.models, capability);
  const selectedModel =
    models.find((model) => model.id === data.modelId) ?? models[0] ?? null;
  const selectedModelId = selectedModel?.id ?? data.modelId ?? "";
  const primaryField = selectedModel ? getPrimaryField(selectedModel.fields) : null;
  const fieldValues = useMemo(() => data.fieldValues ?? {}, [data.fieldValues]);
  const [draftLabel, setDraftLabel] = useState(() => data.label ?? "");
  const [draftPrompt, setDraftPrompt] = useState(
    () => (isTextLikeNode ? data.text ?? data.prompt ?? "" : data.prompt ?? "")
  );
  const [draftFieldValues, setDraftFieldValues] =
    useState<Record<string, string>>(() => fieldValues);
  const pendingDraftPatchRef =
    useRef<Partial<CanvasModelNodeData> | null>(null);
  const draftCommitTimerRef = useRef<number | null>(null);

  const dynamicFields =
    selectedModel?.fields.filter(
      (field) =>
        field.visible &&
        field.fieldType !== "image_upload" &&
        field.fieldType !== "hidden" &&
        field.id !== primaryField?.id &&
        field.originalKey !== primaryField?.originalKey &&
        getSystemFieldKind(field) !== "ratio"
    ) ?? [];

  const updateData = useCallback(
    (patch: Partial<CanvasModelNodeData>) => {
      const cleaned =
        node?.type === "image"
          ? buildImageGeneratorDataPatch(
              patch as Partial<CanvasImageGeneratorNodeData>
            )
          : patch;
      updateNodeData(nodeId, { ...cleaned, errorMessage: null });
    },
    [node?.type, nodeId, updateNodeData]
  );

  const clearPendingDraftCommit = useCallback(() => {
    if (draftCommitTimerRef.current !== null) {
      window.clearTimeout(draftCommitTimerRef.current);
      draftCommitTimerRef.current = null;
    }
  }, []);

  const flushPendingDraftCommit = useCallback(() => {
    const pendingPatch = pendingDraftPatchRef.current;
    pendingDraftPatchRef.current = null;
    clearPendingDraftCommit();

    if (!pendingPatch) {
      return;
    }

    updateData(pendingPatch);
  }, [clearPendingDraftCommit, updateData]);

  const scheduleDraftCommit = useCallback(
    (patch: Partial<CanvasModelNodeData>) => {
      pendingDraftPatchRef.current = mergeCanvasModelNodeDataPatch(
        pendingDraftPatchRef.current,
        patch
      );
      clearPendingDraftCommit();
      draftCommitTimerRef.current = window.setTimeout(
        flushPendingDraftCommit,
        RIGHT_PANEL_TEXT_COMMIT_DEBOUNCE_MS
      );
    },
    [clearPendingDraftCommit, flushPendingDraftCommit]
  );

  useEffect(() => {
    if (!pendingDraftPatchRef.current || !("label" in pendingDraftPatchRef.current)) {
      setDraftLabel(data.label ?? "");
    }
  }, [data.label, nodeId]);

  useEffect(() => {
    if (
      !pendingDraftPatchRef.current ||
      (!("prompt" in pendingDraftPatchRef.current) &&
        !("text" in pendingDraftPatchRef.current))
    ) {
      setDraftPrompt(
        isTextLikeNode ? data.text ?? data.prompt ?? "" : data.prompt ?? ""
      );
    }
  }, [data.prompt, data.text, isTextLikeNode, nodeId]);

  useEffect(() => {
    if (!pendingDraftPatchRef.current?.fieldValues) {
      setDraftFieldValues(fieldValues);
    }
  }, [fieldValues, nodeId]);

  useEffect(
    () => () => {
      flushPendingDraftCommit();
    },
    [flushPendingDraftCommit]
  );

  return (
    <div className="flex max-h-[calc(100dvh-7rem)] w-72 flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/92 text-sm shadow-2xl shadow-black/40 backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3.5">
        <div>
          <h3 className="text-xs font-semibold tracking-tight text-white">
            属性检查器
          </h3>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {nodeMeta?.label ?? nodeType ?? "画布节点"}
          </p>
        </div>
        <button
          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
          onClick={onClose}
          aria-label="关闭属性检查器"
          type="button"
        >
          <X size={15} />
        </button>
      </div>

      <div className="scrollbar-subtle flex flex-col gap-4 overflow-y-auto p-4">
        {/* Universal Node Title */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[11px] font-medium text-zinc-400">
            节点名称
          </label>
          <input
            type="text"
            value={draftLabel}
            placeholder={nodeMeta?.label ?? "输入节点名称"}
            onChange={(event) => {
              const next = event.target.value;
              setDraftLabel(next);
              scheduleDraftCommit({ label: next });
            }}
            onBlur={flushPendingDraftCommit}
            className="nowheel nodrag w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--canvas-accent)]"
          />
        </div>

        {/* Image Generator / Image Edit controls */}
        {isImageGenOrEdit ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-zinc-400">
                AI 图像模型
              </label>
              {models.length === 0 ? (
                <button
                  type="button"
                  onClick={() => runtime.openProviderSettings()}
                  className="flex w-full items-center justify-between rounded-lg border border-dashed border-zinc-700 bg-zinc-950 px-3 py-2.5 text-left text-xs text-zinc-300 transition-colors hover:border-[var(--canvas-accent)] hover:text-white"
                >
                  <span>尚未配置可用图像模型</span>
                  <span className="text-[11px] font-medium text-[var(--canvas-accent)]">
                    去设置
                  </span>
                </button>
              ) : (
                <select
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-200 outline-none focus:border-[var(--canvas-accent)]"
                  value={selectedModelId}
                  onChange={(event) =>
                    updateData({ modelId: event.target.value })
                  }
                >
                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-zinc-400">
                提示词
              </label>
              <textarea
                className="scrollbar-subtle nowheel nodrag h-24 w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--canvas-accent)]"
                value={draftPrompt}
                placeholder={
                  primaryField?.placeholder ?? "描述你想要生成的画面与光影细节..."
                }
                onChange={(event) => {
                  const nextPrompt = event.target.value;
                  setDraftPrompt(nextPrompt);
                  scheduleDraftCommit({ prompt: nextPrompt });
                }}
                onBlur={flushPendingDraftCommit}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-medium text-zinc-400">
                  画幅比例
                </label>
                <select
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none focus:border-[var(--canvas-accent)]"
                  value={data.ratio ?? "1:1"}
                  onChange={(event) => updateData({ ratio: event.target.value })}
                >
                  {CANVAS_RATIO_OPTIONS.map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}
                    </option>
                  ))}
                </select>
              </div>

              {nodeType === "image" && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-zinc-400">
                    生成数量
                  </label>
                  <input
                    className="nowheel nodrag w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none focus:border-[var(--canvas-accent)]"
                    min={IMAGE_GENERATOR_COUNT_LIMITS.min}
                    max={IMAGE_GENERATOR_COUNT_LIMITS.max}
                    type="number"
                    value={data.generationCount ?? 1}
                    onChange={(event) =>
                      updateData({
                        generationCount: clampImageGeneratorCount(
                          event.target.value
                        ),
                      })
                    }
                  />
                </div>
              )}
            </div>

            {dynamicFields.map((field) => {
              const shouldUseDraft = shouldUseDraftFieldValue(field);
              const committedFieldValue =
                fieldValues[field.originalKey] ?? field.defaultValue ?? "";
              const draftFieldValue =
                draftFieldValues[field.originalKey] ?? committedFieldValue;

              return (
                <div key={field.id} className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-zinc-400">
                    {field.label}
                  </label>
                  <FieldControl
                    field={field}
                    value={shouldUseDraft ? draftFieldValue : committedFieldValue}
                    onChange={(value) => {
                      if (!shouldUseDraft) {
                        updateData({
                          fieldValues: {
                            ...fieldValues,
                            [field.originalKey]: value,
                          },
                        });
                        return;
                      }

                      const nextFieldValues = {
                        ...draftFieldValues,
                        [field.originalKey]: value,
                      };
                      setDraftFieldValues(nextFieldValues);
                      scheduleDraftCommit({
                        fieldValues: {
                          ...fieldValues,
                          ...nextFieldValues,
                        },
                      });
                    }}
                    onCommit={
                      shouldUseDraft ? flushPendingDraftCommit : undefined
                    }
                  />
                  {field.helpText && (
                    <p className="text-[10px] leading-relaxed text-zinc-500">
                      {field.helpText}
                    </p>
                  )}
                </div>
              );
            })}
          </>
        ) : isTextLikeNode ? (
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-zinc-400">
              {nodeType === "stickyNote" ? "便签正文" : "文本 / 提示词内容"}
            </label>
            <textarea
              className="scrollbar-subtle nowheel nodrag h-36 w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--canvas-accent)]"
              value={draftPrompt}
              placeholder="输入文本或提示词内容..."
              onChange={(event) => {
                const next = event.target.value;
                setDraftPrompt(next);
                scheduleDraftCommit(
                  nodeType === "promptGenerator"
                    ? { prompt: next }
                    : { text: next, prompt: next }
                );
              }}
              onBlur={flushPendingDraftCommit}
            />
          </div>
        ) : (
          <p className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-[11px] leading-relaxed text-zinc-400">
            当前节点的核心参数可直接在其画布卡片底部控制栏中实时调整。
          </p>
        )}

        {data.errorMessage && (
          <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-200">
            {data.errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
