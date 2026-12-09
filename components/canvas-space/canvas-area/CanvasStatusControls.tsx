"use client";

import { History, Play, SlidersHorizontal, Square } from "lucide-react";
import { AlertCircle, CheckCircle2, Loader2, Save } from "@/components/ui/icons";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import type { CanvasBatchRunProgress } from "@/components/canvas-space/canvas-area/useCanvasNodeSequenceRunner";
import { cn } from "@/lib/utils";
import type { LocalDraftStatus } from "./canvas-geometry-helpers";

export function CanvasStatusControls({
  isLoadingCloudAsset,
  localDraftStatus,
  localDraftStatusLabel,
  localDraftSavedTime,
  hasCloudAsset,
  hasRunnableNodes = false,
  batchRunState,
  onRunAll,
  onStopRun,
  onOpenChangelog,
  onOpenSaveDialog,
}: {
  isLoadingCloudAsset: boolean;
  localDraftStatus: LocalDraftStatus;
  localDraftStatusLabel: string | null;
  localDraftSavedTime: string | null;
  hasCloudAsset: boolean;
  hasRunnableNodes?: boolean;
  batchRunState?: CanvasBatchRunProgress;
  onRunAll?: () => void;
  onStopRun?: () => void;
  onOpenChangelog?: () => void;
  onOpenSaveDialog: () => void;
}) {
  const {
    configuredProvidersCount,
    isAIConfigReady,
    openProviderSettings,
  } = useCanvasRuntime();
  const hasProviders = configuredProvidersCount > 0;
  const isBatchRunning = Boolean(batchRunState?.isRunning);

  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-30 flex items-center gap-1.5 sm:right-4 sm:top-4 sm:gap-2">
      {isLoadingCloudAsset ? (
        <div className="flex h-9 items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/88 px-2.5 text-xs text-zinc-300 backdrop-blur-md sm:px-3">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span className="hidden sm:inline">加载中...</span>
        </div>
      ) : null}

      {/* Global DAG Batch Run Progress / Run-All Trigger */}
      {isBatchRunning && batchRunState ? (
        <div className="flex h-9 items-center gap-2 rounded-lg border border-emerald-500/35 bg-zinc-950/92 pl-2.5 pr-1.5 text-xs text-zinc-100 shadow-lg shadow-black/25 backdrop-blur-md">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-400" />
          <span className="tabular-nums">
            运行中 {batchRunState.completed}/{batchRunState.total}
            {batchRunState.totalLayers > 1 ? (
              <span className="ml-1 hidden text-zinc-400 md:inline">
                · 第 {batchRunState.currentLayer}/{batchRunState.totalLayers} 层
                {batchRunState.runningNodeIds.length > 1
                  ? ` (${batchRunState.runningNodeIds.length} 并发)`
                  : ""}
              </span>
            ) : null}
          </span>
          {onStopRun ? (
            <button
              type="button"
              onClick={onStopRun}
              title="中止当前工作流队列"
              className="inline-flex h-6 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2 text-[11px] font-medium text-rose-200 transition-colors hover:bg-rose-500/25 hover:text-white"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              停止
            </button>
          ) : null}
        </div>
      ) : hasRunnableNodes && onRunAll ? (
        <button
          type="button"
          onClick={onRunAll}
          title="按 DAG 拓扑分层并发运行整张画布 (⌘Enter)"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-zinc-950/88 px-2.5 text-xs font-medium text-zinc-200 shadow-lg shadow-black/20 backdrop-blur-md transition-colors hover:border-white/[0.24] hover:bg-zinc-900 hover:text-white sm:px-3"
        >
          <Play className="h-3.5 w-3.5 fill-current text-emerald-400" />
          <span className="hidden lg:inline">运行全图</span>
        </button>
      ) : null}

      {localDraftStatusLabel ? (
        <div
          aria-live="polite"
          title={
            localDraftSavedTime
              ? `${localDraftStatusLabel} · ${localDraftSavedTime}`
              : localDraftStatusLabel
          }
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-lg border bg-zinc-950/88 px-2.5 text-xs shadow-lg shadow-black/20 backdrop-blur-md sm:gap-2 sm:px-3",
            localDraftStatus === "error"
              ? "border-red-500/40 text-red-200"
              : "border-zinc-800 text-zinc-300"
          )}
        >
          {localDraftStatus === "saving" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : localDraftStatus === "error" ? (
            <AlertCircle className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          )}
          <span className="hidden xl:inline">{localDraftStatusLabel}</span>
          {localDraftStatus === "saved" && localDraftSavedTime ? (
            <span className="hidden text-zinc-500 2xl:inline">
              {localDraftSavedTime}
            </span>
          ) : null}
        </div>
      ) : null}

      {onOpenChangelog ? (
        <button
          type="button"
          onClick={onOpenChangelog}
          title="查看 Aix画布 功能总览与更新历史"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/88 px-2.5 text-xs font-medium text-zinc-200 shadow-lg shadow-black/20 backdrop-blur-md transition-colors hover:border-zinc-700 hover:text-white sm:px-3"
        >
          <History className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <span className="hidden md:inline">更新历史</span>
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => openProviderSettings()}
        title="配置 AI 服务商与模型"
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-lg shadow-black/20 backdrop-blur-md transition-colors sm:gap-2 sm:px-3",
          hasProviders
            ? "border-zinc-800 bg-zinc-950/88 text-zinc-200 hover:border-zinc-700 hover:text-white"
            : "border-amber-500/35 bg-amber-500/12 text-amber-200 hover:border-amber-400/55 hover:bg-amber-500/18"
        )}
      >
        <span
          className={cn(
            "h-2 w-2 shrink-0 rounded-full",
            !isAIConfigReady
              ? "bg-zinc-500"
              : hasProviders
                ? "bg-emerald-400"
                : "bg-amber-400"
          )}
        />
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden md:inline">
          {hasProviders ? `AI 设置 (${configuredProvidersCount})` : "配置模型"}
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenSaveDialog}
        title={hasCloudAsset ? "保存版本" : "保存画板"}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/92 px-2.5 text-xs font-medium text-zinc-100 shadow-lg shadow-black/20 backdrop-blur-md transition-colors hover:border-zinc-600 hover:bg-zinc-800 sm:gap-2 sm:px-3"
      >
        <Save className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">
          {hasCloudAsset ? "保存更新" : "保存画板"}
        </span>
      </button>
    </div>
  );
}
