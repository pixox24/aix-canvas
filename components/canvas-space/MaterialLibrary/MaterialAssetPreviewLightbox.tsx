"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import OptimizedImage from "@/components/shared/OptimizedImage";
import {
  formatLocalBytesLabel,
  resolveLocalMaterialOriginalUrl,
  type LocalMaterialItem,
} from "@/lib/local-store/material-library";
import { parseIdbMediaUri } from "@/lib/local-store/types";

const SOURCE_LABELS: Record<LocalMaterialItem["source"], string> = {
  generated: "AI 生成",
  tool_output: "修图输出",
  upload: "本地上传",
  cover: "项目封面",
};

export default function MaterialAssetPreviewLightbox({
  item,
  onClose,
  onInsert,
  onDelete,
}: {
  item: LocalMaterialItem | null;
  onClose: () => void;
  onInsert: (item: LocalMaterialItem) => void;
  onDelete: (item: LocalMaterialItem) => void;
}) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!item) {
      setResolvedSrc(null);
      return;
    }

    if (!parseIdbMediaUri(item.imageUrl)) {
      setResolvedSrc(item.imageUrl);
      return;
    }

    let cancelled = false;
    setResolvedSrc(item.thumbnailUrl);
    void resolveLocalMaterialOriginalUrl(item)
      .then((fullUrl) => {
        if (!cancelled) {
          setResolvedSrc(fullUrl);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [item]);

  if (!item) return null;

  const title =
    item.prompt?.trim() ||
    item.fileName?.trim() ||
    item.modelName?.trim() ||
    "本地图片素材";

  const resolution =
    item.width && item.height ? `${item.width} × ${item.height}` : null;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      data-canvas-modal=""
    >
      <div
        className="relative flex max-h-[86vh] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#181818] shadow-2xl shadow-black/60"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#f5f5f5]">
              {title}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#888]">
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[#bdbdbd]">
                {SOURCE_LABELS[item.source]}
              </span>
              {item.modelName ? <span>{item.modelName}</span> : null}
              {resolution ? <span>{resolution}</span> : null}
              <span>{formatLocalBytesLabel(item.fileSizeBytes)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预览"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#999] transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-[280px] flex-1 items-center justify-center overflow-auto bg-[#101010] p-4">
          <OptimizedImage
            src={resolvedSrc || item.thumbnailUrl}
            alt={title}
            className="max-h-[60vh] w-auto max-w-full rounded-lg object-contain"
            unoptimized
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onDelete(item);
              onClose();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            从本地删除
          </button>

          <button
            type="button"
            onClick={() => {
              onInsert(item);
              onClose();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#f5f5f5] px-4 text-xs font-medium text-[#161616] transition-colors hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            插入画布
          </button>
        </div>
      </div>
    </div>
  );
}
