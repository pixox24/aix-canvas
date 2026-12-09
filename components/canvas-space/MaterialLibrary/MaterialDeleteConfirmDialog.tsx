"use client";

import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import type { LocalMaterialItem } from "@/lib/local-store/material-library";

export type MaterialDeleteReferenceSummary = {
  inCurrentCanvas: boolean;
  projectNames: string[];
  referencedInDrafts: boolean;
};

export default function MaterialDeleteConfirmDialog({
  item,
  references,
  isDeleting,
  onCancel,
  onConfirm,
}: {
  item: LocalMaterialItem | null;
  references: MaterialDeleteReferenceSummary | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!item) return null;

  const displayName =
    item.fileName?.trim() ||
    item.prompt?.trim()?.slice(0, 32) ||
    item.modelName?.trim() ||
    "该图片素材";

  const hasReferences = Boolean(
    references &&
      (references.inCurrentCanvas ||
        references.projectNames.length > 0 ||
        references.referencedInDrafts)
  );

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!isDeleting) onCancel();
      }}
      data-canvas-modal=""
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="material-delete-dialog-title"
        className="w-full max-w-[420px] rounded-2xl border border-white/[0.1] bg-[#1b1b1b] p-5 shadow-2xl shadow-black/70"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={
              hasReferences
                ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300"
                : "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-300"
            }
          >
            {hasReferences ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h4
              id="material-delete-dialog-title"
              className="text-sm font-medium text-[#f5f5f5]"
            >
              {hasReferences ? "该素材正在被画板引用" : "确认从本地素材库删除？"}
            </h4>
            <p className="mt-1.5 text-xs leading-5 text-[#a3a3a3]">
              即将永久删除「{displayName}」，删除后底层 IndexedDB 图片无法通过撤销恢复。
            </p>

            {hasReferences && references ? (
              <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2.5 text-xs leading-5 text-amber-200">
                {references.inCurrentCanvas ? (
                  <p>• 当前打开的画布节点正在使用此图片，删除后对应节点将被清空。</p>
                ) : null}
                {references.projectNames.length > 0 ? (
                  <p>
                    • 被 {references.projectNames.length} 个已保存画板引用：
                    {references.projectNames.slice(0, 3).join("、")}
                    {references.projectNames.length > 3 ? " 等" : ""}。
                  </p>
                ) : null}
                {references.referencedInDrafts &&
                !references.inCurrentCanvas &&
                references.projectNames.length === 0 ? (
                  <p>• 被未保存的本地画布草稿引用。</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="h-8 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-medium text-[#d4d4d4] transition-colors hover:bg-white/[0.08] disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-500/90 px-3.5 text-xs font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
          >
            {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {hasReferences ? "仍然删除" : "确认删除"}
          </button>
        </div>
      </div>
    </div>
  );
}
