"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import MaterialAssetPreviewLightbox from "@/components/canvas-space/MaterialLibrary/MaterialAssetPreviewLightbox";
import { MaterialHistorySkeleton } from "@/components/canvas-space/MaterialLibrary/MaterialLibrarySkeletons";
import OptimizedImage from "@/components/shared/OptimizedImage";
import {
  filterLocalMaterialItems,
  groupLocalMaterialByTimeline,
  loadLocalMaterialFeed,
  removeLocalMaterialItem,
  type LocalMaterialItem,
} from "@/lib/local-store/material-library";
import { subscribeLocalMediaChanges } from "@/lib/local-store/media-store";
import { cn } from "@/lib/utils";

type HistorySourceFilter = "all" | "generated" | "tool_output";

export default function MaterialHistoryContent({
  onSelect,
  onRequestDelete,
}: {
  onSelect: (item: LocalMaterialItem) => void;
  onRequestDelete?: (item: LocalMaterialItem) => Promise<void> | void;
}) {
  const [items, setItems] = useState<LocalMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<HistorySourceFilter>("all");
  const [query, setQuery] = useState("");
  const [previewItem, setPreviewItem] = useState<LocalMaterialItem | null>(null);

  const loadFeed = useCallback(async () => {
    try {
      setError(null);
      const nextItems = await loadLocalMaterialFeed({
        sources: ["generated", "tool_output"],
      });
      setItems(nextItems);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "加载本地生成与编辑记录失败。"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadFeed();
    return subscribeLocalMediaChanges(() => {
      void loadFeed();
    });
  }, [loadFeed]);

  const handleDelete = useCallback(
    async (item: LocalMaterialItem) => {
      if (onRequestDelete) {
        await onRequestDelete(item);
        return;
      }
      try {
        await removeLocalMaterialItem(item.id);
        setItems((prev) => prev.filter((entry) => entry.id !== item.id));
        toast.success("已从本地素材库移除");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "删除素材失败。");
      }
    },
    [onRequestDelete]
  );

  const filteredItems = useMemo(
    () =>
      filterLocalMaterialItems(items, {
        sourceFilter,
        query,
      }),
    [items, query, sourceFilter]
  );

  const groups = useMemo(
    () => groupLocalMaterialByTimeline(filteredItems),
    [filteredItems]
  );

  return (
    <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-[12px] px-[20px] pt-[24px] pb-[16px] shrink-0">
        <h3 className="text-[18px] font-normal leading-[27px] text-[#f5f5f5] whitespace-nowrap">
          生成与编辑记录
        </h3>

        <div className="flex flex-wrap items-center gap-[10px] ml-auto">
          <div className="flex items-center gap-[4px]">
            {(
              [
                { value: "all" as HistorySourceFilter, label: "全部" },
                { value: "generated" as HistorySourceFilter, label: "AI 生成" },
                { value: "tool_output" as HistorySourceFilter, label: "修图输出" },
              ]
            ).map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setSourceFilter(filter.value)}
                className={cn(
                  "px-[12px] h-[28px] rounded-[6px] text-[11px] font-medium leading-[18px] transition-colors whitespace-nowrap",
                  sourceFilter === filter.value
                    ? "bg-[rgba(255,255,255,0.15)] text-[#f5f5f5]"
                    : "text-[#ababab] hover:bg-[rgba(255,255,255,0.06)] hover:text-[#e5e5e5]"
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#777]" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索提示词或文件名..."
              className="h-[28px] w-[180px] rounded-[6px] border border-white/[0.08] bg-[#1a1a1a] pl-8 pr-7 text-[11px] text-[#f0f0f0] outline-none placeholder:text-[#666] focus:border-white/[0.2]"
            />
            {query ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery("")}
                className="absolute right-2 text-[#777] hover:text-[#ddd]"
              >
                <X className="h-3 w-3" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto px-[24px] pb-[24px]">
        {loading ? (
          <MaterialHistorySkeleton />
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center gap-[12px] text-center">
            <p className="max-w-[320px] text-[13px] leading-[20px] text-[#ababab]">
              {error}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadFeed();
              }}
              className="h-[32px] rounded-[8px] bg-[#3c3c3c] px-[14px] text-[12px] font-medium text-[#f5f5f5] transition-colors hover:bg-[#4a4a4a]"
            >
              重试
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="text-sm text-[#ababab]">
              {items.length === 0
                ? "暂无本地生成或修图记录"
                : "没有匹配当前筛选条件的记录"}
            </p>
            <p className="mt-2 max-w-[360px] text-xs leading-5 text-[#666]">
              {items.length === 0
                ? "在画布中使用图片工具节点输出、或运行 AI 生图/改图后，结果会自动沉淀到这里供随时复用。"
                : "尝试切换分类筛选或清空搜索关键词。"}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-[16px]">
            {groups.map((group) => (
              <section key={group.key}>
                <div className="flex h-[32px] items-center justify-between">
                  <span className="text-[12px] font-medium text-[#999]">
                    {group.label}
                  </span>
                  <span className="text-[11px] text-[#666]">
                    {group.items.length} 项
                  </span>
                </div>

                <div
                  className="grid gap-[8px]"
                  style={{
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(135px, 1fr))",
                  }}
                >
                  {group.items.map((item) => {
                    const label =
                      item.prompt ||
                      item.fileName ||
                      item.modelName ||
                      "画布输出";

                    return (
                      <div
                        key={item.id}
                        className="group relative aspect-[135/135] overflow-hidden rounded-[16px] bg-[#1a1a1a] transition-all hover:ring-2 hover:ring-white/30"
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(item)}
                          title={`点击插入画布：${label}`}
                          className="block size-full focus:outline-none"
                        >
                          <OptimizedImage
                            src={item.thumbnailUrl}
                            alt={label}
                            className="size-full object-cover"
                            loading="lazy"
                            unoptimized
                          />
                        </button>

                        <div className="pointer-events-none absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-medium text-white/90 backdrop-blur-sm">
                          {item.source === "tool_output" ? "修图" : "AI"}
                        </div>

                        <div className="absolute right-1.5 top-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            aria-label="预览图片"
                            onClick={(event) => {
                              event.stopPropagation();
                              setPreviewItem(item);
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/85"
                          >
                            <Eye className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="删除素材"
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleDelete(item);
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-red-300 backdrop-blur-sm transition-colors hover:bg-red-500/80 hover:text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-[8px] opacity-0 transition-opacity group-hover:opacity-100">
                          <span className="block truncate text-[10px] leading-[14px] text-white">
                            {label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <MaterialAssetPreviewLightbox
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        onInsert={onSelect}
        onDelete={(item) => void handleDelete(item)}
      />
    </div>
  );
}
