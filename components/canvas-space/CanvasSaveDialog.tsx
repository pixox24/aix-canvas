"use client";

import { Download, FileJson, Loader2, Save, X } from "lucide-react";

export type CanvasSaveDialogProps = {
  name: string;
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  hasSavedProject: boolean;
  isSavingProject: boolean;
  isExporting?: boolean;
  defaultName: string;
  onNameChange: (name: string) => void;
  onClose: () => void;
  onSave: () => void;
  onSaveAsNew: () => void;
  onExportBundle?: () => void;
  onExportLightweight?: () => void;
};

export default function CanvasSaveDialog({
  name,
  nodeCount,
  edgeCount,
  groupCount,
  hasSavedProject,
  isSavingProject,
  isExporting = false,
  defaultName,
  onNameChange,
  onClose,
  onSave,
  onSaveAsNew,
  onExportBundle,
  onExportLightweight,
}: CanvasSaveDialogProps) {
  const isBusy = isSavingProject || isExporting;

  return (
    <div
      data-canvas-modal=""
      className="pointer-events-auto fixed inset-0 z-[1000] flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-black/70"
        onClick={() => {
          if (!isBusy) onClose();
        }}
      />
      <section className="relative w-full max-w-[440px] rounded-xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl shadow-black/40">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              保存画板到本地项目
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              将节点、连线、分组、视口与高清图片持久化到浏览器 IndexedDB。
            </p>
          </div>
          <button
            type="button"
            aria-label="Close save dialog"
            disabled={isBusy}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mt-5 block text-xs font-medium text-zinc-400">
          画板名称
          <input
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            maxLength={80}
            disabled={isBusy}
            className="mt-2 h-10 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[var(--canvas-accent)] disabled:cursor-not-allowed disabled:opacity-70"
            placeholder={defaultName}
          />
        </label>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2">
            <p className="text-sm font-semibold text-zinc-100">{nodeCount}</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">节点</p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2">
            <p className="text-sm font-semibold text-zinc-100">{edgeCount}</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">连线</p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2">
            <p className="text-sm font-semibold text-zinc-100">{groupCount}</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">分组</p>
          </div>
        </div>

        {onExportBundle || onExportLightweight ? (
          <div className="mt-4 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3">
            <p className="text-[11px] font-medium text-zinc-400">
              离线导出备份
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {onExportBundle ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onExportBundle}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isExporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  便携包 (.canvas.zip)
                </button>
              ) : null}
              {onExportLightweight ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onExportLightweight}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  纯结构 (.json)
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-end gap-2">
          {hasSavedProject ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onSaveAsNew}
              className="h-9 rounded-lg border border-zinc-800 px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              另存为新画板
            </button>
          ) : null}
          <button
            type="button"
            disabled={isBusy}
            onClick={onSave}
            className="flex h-9 items-center gap-2 rounded-lg bg-[var(--canvas-accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--canvas-accent)]/90 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSavingProject ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {hasSavedProject ? "保存更新" : "保存"}
          </button>
        </div>
      </section>
    </div>
  );
}
