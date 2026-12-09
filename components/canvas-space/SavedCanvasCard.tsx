"use client";

import Link from "next/link";
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CopyPlus,
  Download,
  FileJson,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { CanvasAssetSummary } from "@/lib/canvas-space/canvas-asset-types";
import { getCanvasStorageAdapter } from "@/lib/canvas-space/storage-adapter";
import { validateInputResourceFile } from "@/lib/upload-validation";
import OptimizedImage from "@/components/shared/OptimizedImage";

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read cover image."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Failed to read cover image."));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SavedCanvasCard({
  asset,
  onAssetCreated,
  onAssetDeleted,
  onAssetRestored,
  onAssetUpdated,
}: {
  asset: CanvasAssetSummary;
  onAssetCreated?: (asset: CanvasAssetSummary) => void;
  onAssetDeleted?: (assetId: string) => void;
  onAssetRestored?: (asset: CanvasAssetSummary) => void;
  onAssetUpdated?: (asset: CanvasAssetSummary) => void;
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [renameValue, setRenameValue] = useState(asset.name);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUpdatingCover, setIsUpdatingCover] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isBusy =
    isRenaming || isDuplicating || isDeleting || isUpdatingCover || isExporting;

  useEffect(() => {
    setRenameValue(asset.name);
  }, [asset.name]);

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  async function renameCanvasAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = renameValue.trim();
    if (!name) {
      toast.error("请输入画板名称。");
      return;
    }

    if (name === asset.name) {
      setIsRenameOpen(false);
      return;
    }

    setIsRenaming(true);
    try {
      const updatedAsset = await getCanvasStorageAdapter().renameProject(
        asset.id,
        name
      );
      onAssetUpdated?.(updatedAsset);
      setIsRenameOpen(false);
      toast.success("画板已重命名。");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "重命名失败。");
    } finally {
      setIsRenaming(false);
    }
  }

  async function duplicateCanvasAsset() {
    setIsMenuOpen(false);
    setIsDuplicating(true);
    try {
      const createdAsset = await getCanvasStorageAdapter().duplicateProject(
        asset.id
      );
      onAssetCreated?.(createdAsset);
      toast.success("副本已创建。");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "创建副本失败。");
    } finally {
      setIsDuplicating(false);
    }
  }

  async function deleteCanvasAsset() {
    const deleteOptimistically = Boolean(onAssetDeleted);
    if (deleteOptimistically) {
      setIsDeleteOpen(false);
      onAssetDeleted?.(asset.id);
    } else {
      setIsDeleting(true);
    }

    try {
      await getCanvasStorageAdapter().deleteProject(asset.id);
      if (!deleteOptimistically) {
        onAssetDeleted?.(asset.id);
        setIsDeleteOpen(false);
      }
      toast.success("画板已删除。");
    } catch (error) {
      if (deleteOptimistically) {
        onAssetRestored?.(asset);
      }
      toast.error(error instanceof Error ? error.message : "删除失败。");
    } finally {
      if (!deleteOptimistically) {
        setIsDeleting(false);
      }
    }
  }

  async function exportCanvasAsset(mode: "zip" | "bundle" | "lightweight") {
    setIsMenuOpen(false);
    setIsExporting(true);
    try {
      const { filename, embeddedMediaCount } =
        await getCanvasStorageAdapter().exportProjectToFile(asset.id, mode);
      toast.success(
        mode === "lightweight"
          ? `已导出结构文件 ${filename}。`
          : `已导出便携压缩包 ${filename}（含 ${embeddedMediaCount} 张图片）。`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导出失败。");
    } finally {
      setIsExporting(false);
    }
  }

  async function updateCanvasCover(file: File) {
    setIsMenuOpen(false);
    setIsUpdatingCover(true);
    try {
      const validated = validateInputResourceFile(file);
      if (validated.kind !== "image") {
        throw new Error("封面仅支持 JPG、PNG、WEBP 或 GIF 图片格式。");
      }

      const imageDataUrl = await readFileAsDataUrl(file);
      const updatedAsset = await getCanvasStorageAdapter().updateProjectCover(
        asset.id,
        imageDataUrl
      );
      onAssetUpdated?.(updatedAsset);
      toast.success("封面已更新。");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "封面更新失败。");
    } finally {
      setIsUpdatingCover(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  return (
    <div className="group relative aspect-square overflow-hidden rounded-2xl border border-white/[0.1] bg-[#1a1a1c] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.55)] transition-all duration-200 hover:border-white/[0.2] hover:bg-[#1f1f22]">
      <Link
        href={`/editor?canvasAsset=${encodeURIComponent(asset.id)}`}
        className="flex h-full flex-col"
      >
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#151517]">
          {asset.thumbnailUrl ? (
            <>
              <OptimizedImage
                src={asset.thumbnailUrl}
                alt={asset.name}
                className="h-full w-full object-cover transition-all duration-500 group-hover:scale-105 group-hover:brightness-110"
              />
              <div className="pointer-events-none absolute inset-0 shadow-[inset_0_-40px_28px_-14px_rgba(0,0,0,0.6)]" />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#161616] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.01)]">
              <svg
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                className="text-[#2a2a2a]"
                aria-hidden="true"
              >
                <rect
                  x="2"
                  y="2"
                  width="28"
                  height="28"
                  rx="6"
                  stroke="currentColor"
                  strokeWidth="1"
                />
                <path
                  d="M2 22l7-7 5 5 7-7 9 9"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="10" cy="10" r="2" fill="currentColor" />
              </svg>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-0.5 border-t border-white/[0.06] px-3 pb-3 pt-2.5">
          <p className="truncate text-xs font-medium text-zinc-100">
            {asset.name}
          </p>
          <p className="text-[11px] text-zinc-400">
            {formatDate(asset.updatedAt)}
          </p>
        </div>
      </Link>

      <div ref={menuRef} className="absolute right-2 top-2 z-20">
        <button
          type="button"
          aria-label="管理画板"
          aria-expanded={isMenuOpen}
          disabled={isBusy}
          onClick={() => setIsMenuOpen((open) => !open)}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-black/45 text-[#d5d5d5] opacity-0 shadow-lg backdrop-blur transition-all duration-200 hover:border-white/[0.16] hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-60 group-hover:opacity-100"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <MoreHorizontal className="h-4 w-4" />
          )}
        </button>

        {isMenuOpen ? (
          <div className="absolute right-0 top-8 w-40 overflow-hidden rounded-xl border border-white/[0.08] bg-[#202020] p-1 shadow-2xl shadow-black/40">
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                setIsRenameOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] text-[#dcdcdc] transition-colors hover:bg-white/[0.06]"
            >
              <Pencil className="h-3.5 w-3.5 text-[#8a8a8a]" />
              重命名
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                fileInputRef.current?.click();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] text-[#dcdcdc] transition-colors hover:bg-white/[0.06]"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#8a8a8a]" />
              修改封面
            </button>
            <button
              type="button"
              onClick={() => void duplicateCanvasAsset()}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] text-[#dcdcdc] transition-colors hover:bg-white/[0.06]"
            >
              <CopyPlus className="h-3.5 w-3.5 text-[#8a8a8a]" />
              创建副本
            </button>
            <button
              type="button"
              onClick={() => void exportCanvasAsset("zip")}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] text-[#dcdcdc] transition-colors hover:bg-white/[0.06]"
            >
              <Download className="h-3.5 w-3.5 text-[#8a8a8a]" />
              导出便携包 (.zip)
            </button>
            <button
              type="button"
              onClick={() => void exportCanvasAsset("lightweight")}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] text-[#dcdcdc] transition-colors hover:bg-white/[0.06]"
            >
              <FileJson className="h-3.5 w-3.5 text-[#8a8a8a]" />
              导出结构 JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                setIsDeleteOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] text-[#ff8c8c] transition-colors hover:bg-[#ff5f5f]/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除
            </button>
          </div>
        ) : null}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) {
            void updateCanvasCover(file);
          }
        }}
      />

      {isRenameOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <form
            onSubmit={(event) => void renameCanvasAsset(event)}
            className="w-full max-w-[360px] rounded-2xl border border-white/[0.08] bg-[#202020] p-4 shadow-2xl shadow-black/50"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-[#f0f0f0]">重命名画板</p>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setIsRenameOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#888] transition-colors hover:bg-white/[0.06] hover:text-[#dcdcdc]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              autoFocus
              value={renameValue}
              maxLength={80}
              onChange={(event) => setRenameValue(event.target.value)}
              className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#151515] px-3 text-sm text-[#f0f0f0] outline-none transition-colors placeholder:text-[#555] focus:border-[#1ED961]/40"
              placeholder="请输入画板名称"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRenameOpen(false)}
                className="rounded-lg px-3 py-2 text-xs text-[#a0a0a0] transition-colors hover:bg-white/[0.05] hover:text-[#dcdcdc]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isRenaming}
                className="inline-flex min-w-[72px] items-center justify-center gap-1.5 rounded-lg bg-[#1ED961] px-3 py-2 text-xs font-medium text-black transition-colors hover:bg-[#35e172] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRenaming ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                保存
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {isDeleteOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-2xl border border-white/[0.08] bg-[#202020] p-4 shadow-2xl shadow-black/50">
            <p className="text-sm font-medium text-[#f0f0f0]">删除画板</p>
            <p className="mt-2 text-xs leading-5 text-[#9a9a9a]">
              删除后将从本地 IndexedDB 项目列表中永久移除，建议先导出便携包备份。
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeleteOpen(false)}
                className="rounded-lg px-3 py-2 text-xs text-[#a0a0a0] transition-colors hover:bg-white/[0.05] hover:text-[#dcdcdc]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void deleteCanvasAsset()}
                className="inline-flex min-w-[72px] items-center justify-center gap-1.5 rounded-lg bg-[#ff5f5f] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#ff7474] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                删除
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
