"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, Loader2, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import MaterialAssetPreviewLightbox from "@/components/canvas-space/MaterialLibrary/MaterialAssetPreviewLightbox";
import { MaterialUploadSkeleton } from "@/components/canvas-space/MaterialLibrary/MaterialLibrarySkeletons";
import OptimizedImage from "@/components/shared/OptimizedImage";
import {
  filterLocalMaterialItems,
  loadLocalMaterialFeed,
  removeLocalMaterialItem,
  type LocalMaterialItem,
} from "@/lib/local-store/material-library";
import {
  saveMediaBlob,
  subscribeLocalMediaChanges,
} from "@/lib/local-store/media-store";
import {
  ALLOWED_IMAGE_INPUT_MIME_TYPES,
  MAX_IMAGE_INPUT_UPLOAD_BYTES,
  getAllowedUploadFormatsLabel,
  getInputUploadAccept,
  getInputUploadLimitLabel,
} from "@/lib/upload-validation";
import { cn } from "@/lib/utils";

const IMAGE_UPLOAD_ACCEPT = getInputUploadAccept("image");
const IMAGE_UPLOAD_FORMATS_LABEL = getAllowedUploadFormatsLabel("image");
const IMAGE_UPLOAD_LIMIT_LABEL = getInputUploadLimitLabel("image");

export default function MaterialUploadContent({
  onSelect,
  onRequestDelete,
}: {
  onSelect: (item: LocalMaterialItem) => void;
  onRequestDelete?: (item: LocalMaterialItem) => Promise<void> | void;
}) {
  const [items, setItems] = useState<LocalMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [previewItem, setPreviewItem] = useState<LocalMaterialItem | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadUploads = useCallback(async () => {
    try {
      setError(null);
      const nextItems = await loadLocalMaterialFeed({
        sources: ["upload"],
      });
      setItems(nextItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载本地上传列表失败。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadUploads();
    return subscribeLocalMediaChanges(() => {
      void loadUploads();
    });
  }, [loadUploads]);

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0 || uploading) return;

      setUploading(true);
      let savedCount = 0;
      try {
        for (const file of files) {
          if (file.size > MAX_IMAGE_INPUT_UPLOAD_BYTES) {
            toast.error(
              `${file.name} 超过大小限制（${IMAGE_UPLOAD_LIMIT_LABEL}）`
            );
            continue;
          }
          if (
            !(ALLOWED_IMAGE_INPUT_MIME_TYPES as readonly string[]).includes(
              file.type
            )
          ) {
            toast.error(
              `${file.name} 格式不支持（仅支持 ${IMAGE_UPLOAD_FORMATS_LABEL}）`
            );
            continue;
          }

          await saveMediaBlob({
            blob: file,
            fileName: file.name,
            source: "upload",
          });
          savedCount += 1;
        }

        if (savedCount > 0) {
          await loadUploads();
          toast.success(
            savedCount === 1
              ? "已保存到本地素材库"
              : `已保存 ${savedCount} 张图片到本地素材库`
          );
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "保存本地图片失败，请重试。"
        );
      } finally {
        setUploading(false);
      }
    },
    [loadUploads, uploading]
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.currentTarget.files;
      try {
        if (!files || files.length === 0) return;
        await handleUploadFiles(files);
      } finally {
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [handleUploadFiles]
  );

  const handleDelete = useCallback(
    async (item: LocalMaterialItem) => {
      if (onRequestDelete) {
        await onRequestDelete(item);
        return;
      }
      try {
        await removeLocalMaterialItem(item.id);
        setItems((prev) => prev.filter((entry) => entry.id !== item.id));
        toast.success("已从本地素材库删除");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "删除失败。");
      }
    },
    [onRequestDelete]
  );

  const filteredItems = useMemo(
    () => filterLocalMaterialItems(items, { query }),
    [items, query]
  );

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
  };

  return (
    <div
      className={cn(
        "relative flex flex-1 flex-col min-h-0 overflow-hidden transition-colors",
        isDraggingFiles && "ring-2 ring-inset ring-white/30 bg-[#2a2a2a]"
      )}
      onDragOver={(event) => {
        event.preventDefault();
        if (!isDraggingFiles) setIsDraggingFiles(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) {
          setIsDraggingFiles(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDraggingFiles(false);
        if (event.dataTransfer.files?.length) {
          void handleUploadFiles(event.dataTransfer.files);
        }
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center gap-[12px] px-[20px] pt-[24px] pb-[16px] shrink-0">
        <h3 className="text-[18px] font-normal leading-[27px] text-[#f5f5f5] whitespace-nowrap">
          本地上传
        </h3>

        <div className="flex items-center gap-[10px] ml-auto">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#777]" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索文件名..."
              className="h-[30px] w-[168px] rounded-[8px] border border-white/[0.08] bg-[#1a1a1a] pl-8 pr-7 text-[11px] text-[#f0f0f0] outline-none placeholder:text-[#666] focus:border-white/[0.2]"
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

          <input
            ref={inputRef}
            type="file"
            multiple
            accept={IMAGE_UPLOAD_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-[6px] h-[32px] px-[14px] rounded-[8px] bg-[#f5f5f5] text-[#1a1a1a] text-[12px] font-medium leading-[18px] transition-colors hover:bg-white disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-[14px] w-[14px] animate-spin" />
            ) : (
              <Upload className="h-[14px] w-[14px]" />
            )}
            {uploading ? "保存中..." : "导入图片"}
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-auto px-[24px] pb-[24px]">
        {loading ? (
          <MaterialUploadSkeleton />
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center gap-[12px] text-center">
            <p className="max-w-[320px] text-[13px] leading-[20px] text-[#ababab]">
              {error}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadUploads();
              }}
              className="h-[32px] rounded-[8px] bg-[#3c3c3c] px-[14px] text-[12px] font-medium text-[#f5f5f5] transition-colors hover:bg-[#4a4a4a]"
            >
              重试
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="text-sm text-[#ababab]">
              {items.length === 0 ? "暂无本地上传素材" : "没有匹配的文件名"}
            </p>
            <p className="mt-2 max-w-[360px] text-xs leading-5 text-[#666]">
              {items.length === 0
                ? "点击右上角导入图片、直接拖拽图片到此处，或在画布中拖入/上传图片，都会自动持久化到 IndexedDB 供所有画板复用。"
                : "请尝试其他关键词或清空搜索框。"}
            </p>
          </div>
        ) : (
          <div
            className="grid gap-[8px]"
            style={{
              gridTemplateColumns: "repeat(auto-fill, minmax(135px, 1fr))",
            }}
          >
            {filteredItems.map((item) => {
              const title = item.fileName || formatDate(item.createdAt);
              return (
                <div
                  key={item.id}
                  className="group relative aspect-[135/135] overflow-hidden rounded-[16px] bg-[#1a1a1a] transition-all hover:ring-2 hover:ring-white/30"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    title={`点击插入画布：${title}`}
                    className="block size-full focus:outline-none"
                  >
                    <OptimizedImage
                      src={item.thumbnailUrl}
                      alt={title}
                      className="size-full object-cover"
                      loading="lazy"
                      unoptimized
                    />
                  </button>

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
                      {title}
                    </span>
                  </div>
                </div>
              );
            })}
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
