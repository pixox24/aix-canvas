"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileClock,
  HardDrive,
  History,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  AixCanvasMark,
  AixCanvasWordmark,
} from "@/components/layout/AixCanvasLogo";
import ChangelogModal from "@/components/layout/ChangelogModal";
import SavedCanvasCard from "@/components/canvas-space/SavedCanvasCard";
import StarterTemplatesGallery from "@/components/canvas-space/StarterTemplatesGallery";
import ProviderSettingsModal from "@/components/settings/ProviderSettingsModal";
import { resolveCanvasActiveCatalog } from "@/lib/ai/catalog";
import {
  createEmptyCanvasAISettings,
  loadCanvasAISettings,
  subscribeCanvasAISettings,
} from "@/lib/ai/settings-store";
import type { CanvasAISettings, ProviderServerStatus } from "@/lib/ai/types";
import type { CanvasAssetSummary } from "@/lib/canvas-space/canvas-asset-types";
import {
  buildCanvasStorageKey,
  parseCanvasState,
} from "@/lib/canvas-space/persistence";
import type { CanvasStarterTemplateId } from "@/lib/canvas-space/starter-templates";
import { getCanvasStorageAdapter } from "@/lib/canvas-space/storage-adapter";
import {
  deleteLocalDraftRecord,
  loadLocalDraftRecord,
  localBlobManager,
} from "@/lib/local-store";
import {
  formatLocalBytesLabel,
  loadLocalMaterialSummary,
} from "@/lib/local-store/material-library";
import { cn } from "@/lib/utils";

function sortAssetsByUpdatedAt(assets: CanvasAssetSummary[]) {
  return [...assets].sort(
    (left, right) =>
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
  );
}

function stripCanvasFileExtension(fileName: string) {
  return fileName
    .replace(/\.canvas\.zip$/i, "")
    .replace(/\.canvas\.bundle\.json$/i, "")
    .replace(/\.canvas\.json$/i, "")
    .replace(/\.(zip|json)$/i, "")
    .trim();
}

export default function CanvasHomePageClient({
  initialCanvasAssets = [],
}: {
  initialCanvasAssets?: CanvasAssetSummary[];
}) {
  const router = useRouter();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [savedCanvasAssets, setSavedCanvasAssets] =
    useState<CanvasAssetSummary[]>(initialCanvasAssets);
  const [searchQuery, setSearchQuery] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [serverStatuses, setServerStatuses] = useState<ProviderServerStatus[]>(
    []
  );
  const [aiSettings, setAISettings] = useState<CanvasAISettings>(() =>
    createEmptyCanvasAISettings()
  );
  const [unsavedScratchpad, setUnsavedScratchpad] = useState<{
    nodeCount: number;
    updatedAt: string;
  } | null>(null);
  const [storageBytes, setStorageBytes] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    void Promise.all([
      fetch("/api/ai/config", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (payload: { data?: { providers?: ProviderServerStatus[] } } | null) =>
            payload?.data?.providers ?? []
        )
        .catch(() => [] as ProviderServerStatus[]),
      loadCanvasAISettings(),
      loadLocalMaterialSummary().catch(() => null),
    ]).then(([providers, localSettings, materialSummary]) => {
      if (cancelled) return;
      setServerStatuses(providers);
      setAISettings(localSettings);
      if (materialSummary) {
        setStorageBytes(materialSummary.totalBytes);
      }
    });

    const unsub = subscribeCanvasAISettings((next) => setAISettings(next));
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const configuredProvidersCount = resolveCanvasActiveCatalog(
    serverStatuses,
    aiSettings
  ).configuredProviders.length;

  useEffect(() => {
    let cancelled = false;
    const blobScope = localBlobManager.createScope();
    const scratchpadKey = buildCanvasStorageKey(null);

    void getCanvasStorageAdapter()
      .listProjects()
      .then((projects) => {
        if (!cancelled) {
          for (const project of projects) {
            blobScope.retain(project.thumbnailObjectKey);
          }
          setSavedCanvasAssets(sortAssetsByUpdatedAt(projects));
        }
      })
      .catch(() => {
        // Keep current list on storage read failure.
      });

    void loadLocalDraftRecord(scratchpadKey)
      .then((idbDraft) => {
        if (cancelled) return;
        const lsState =
          typeof window !== "undefined"
            ? parseCanvasState(window.localStorage.getItem(scratchpadKey))
            : null;
        const state = idbDraft?.state ?? lsState;
        const updatedAt = idbDraft?.updatedAt ?? lsState?.savedAt ?? "";
        const nodeCount = state?.nodes?.length ?? 0;
        if (state && (nodeCount > 0 || (state.groups?.length ?? 0) > 0)) {
          setUnsavedScratchpad({ nodeCount, updatedAt });
        } else {
          setUnsavedScratchpad(null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      blobScope.release();
    };
  }, []);

  const filteredAssets = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) {
      return savedCanvasAssets;
    }
    return savedCanvasAssets.filter((asset) =>
      asset.name.toLowerCase().includes(trimmed)
    );
  }, [savedCanvasAssets, searchQuery]);

  async function handleDiscardScratchpad() {
    const scratchpadKey = buildCanvasStorageKey(null);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(scratchpadKey);
      } catch {
        // Ignore localStorage access failure.
      }
    }
    await deleteLocalDraftRecord(scratchpadKey).catch(() => {});
    setUnsavedScratchpad(null);
    toast.success("已丢弃未保存的临时草稿。");
  }

  function handleAssetUpdated(nextAsset: CanvasAssetSummary) {
    setSavedCanvasAssets((currentAssets) =>
      sortAssetsByUpdatedAt(
        currentAssets.map((asset) =>
          asset.id === nextAsset.id ? nextAsset : asset
        )
      )
    );
  }

  function handleAssetCreated(nextAsset: CanvasAssetSummary) {
    setSavedCanvasAssets((currentAssets) =>
      sortAssetsByUpdatedAt([
        nextAsset,
        ...currentAssets.filter((asset) => asset.id !== nextAsset.id),
      ])
    );
  }

  function handleAssetDeleted(assetId: string) {
    setSavedCanvasAssets((currentAssets) =>
      currentAssets.filter((asset) => asset.id !== assetId)
    );
  }

  function handleAssetRestored(restoredAsset: CanvasAssetSummary) {
    setSavedCanvasAssets((currentAssets) =>
      sortAssetsByUpdatedAt([
        restoredAsset,
        ...currentAssets.filter((asset) => asset.id !== restoredAsset.id),
      ])
    );
  }

  function handleOpenStarterTemplate(templateId: CanvasStarterTemplateId) {
    router.push(`/editor?new=1&template=${encodeURIComponent(templateId)}`);
  }

  async function handleImportFile(file: File) {
    if (isImporting) return;
    setIsImporting(true);
    try {
      const { asset, importedMediaCount } =
        await getCanvasStorageAdapter().importProjectFromFile(file, {
          fallbackName: stripCanvasFileExtension(file.name) || "导入的画板",
        });

      handleAssetCreated(asset);
      toast.success(
        importedMediaCount > 0
          ? `已导入画板「${asset.name}」（含 ${importedMediaCount} 张内嵌图片）。`
          : `已导入画板「${asset.name}」。`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "导入画板失败，请检查文件格式。"
      );
    } finally {
      setIsImporting(false);
      if (importInputRef.current) {
        importInputRef.current.value = "";
      }
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-panel">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <AixCanvasMark size={36} />
          <div>
            <h1 className="text-base leading-tight">
              <AixCanvasWordmark />
            </h1>
            <p className="text-xs text-zinc-400">
              本地优先 AI 空间节点画布 · 数据离线保存在当前浏览器
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {storageBytes !== null ? (
            <span
              title="所有项目与高清原图均保存在本机浏览器中"
              className="hidden items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-400 md:inline-flex"
            >
              <HardDrive className="h-3.5 w-3.5 text-zinc-500" />
              本机素材 {formatLocalBytesLabel(storageBytes)}
            </span>
          ) : null}

          <input
            ref={importInputRef}
            type="file"
            accept=".zip,.json,application/zip,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) {
                void handleImportFile(file);
              }
            }}
          />

          <button
            type="button"
            onClick={() => setIsChangelogOpen(true)}
            title="查看 Aix画布 功能总览与版本更新历史"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-white"
          >
            <History className="h-3.5 w-3.5 text-zinc-400" />
            更新历史
          </button>

          <button
            type="button"
            disabled={isImporting}
            onClick={() => importInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isImporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {isImporting ? "导入中..." : "导入画板"}
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
              configuredProvidersCount > 0
                ? "border-white/[0.1] bg-white/[0.04] text-zinc-200 hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-white"
                : "border-amber-500/35 bg-amber-500/12 text-amber-200 hover:border-amber-400/55 hover:bg-amber-500/18"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                configuredProvidersCount > 0 ? "bg-emerald-400" : "bg-amber-400"
              )}
            />
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {configuredProvidersCount > 0
              ? `AI 设置 (${configuredProvidersCount})`
              : "配置 AI 模型"}
          </button>

          <button
            type="button"
            onClick={() => router.push("/editor?new=1")}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#4f46e5] px-3.5 text-xs font-semibold text-white shadow-lg shadow-indigo-950/40 transition-colors hover:bg-[#4338ca]"
          >
            <Plus className="h-4 w-4" />
            新建画板
          </button>
        </div>
      </header>

      <section className="flex flex-1 flex-col overflow-y-auto px-5 py-5 sm:px-6">
        {unsavedScratchpad ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.09] px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-amber-100">
              <FileClock className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                检测到一份未命名本地草稿（含 {unsavedScratchpad.nodeCount}{" "}
                个节点），可随时恢复编辑或另存为正式画板。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDiscardScratchpad()}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.12] bg-black/30 px-2.5 text-xs text-zinc-200 transition-colors hover:bg-black/50 hover:text-white"
              >
                <Trash2 className="h-3 w-3" />
                丢弃草稿
              </button>
              <button
                type="button"
                onClick={() => router.push("/editor?resume=1")}
                className="inline-flex h-7 items-center rounded-lg bg-amber-400 px-3 text-xs font-semibold text-[#141414] transition-colors hover:bg-amber-300"
              >
                继续编辑
              </button>
            </div>
          </div>
        ) : null}

        {/* Starter Workflows */}
        <StarterTemplatesGallery
          onSelectTemplate={handleOpenStarterTemplate}
        />

        {/* Boards Section */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-zinc-200">我的画板</h2>
            <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] text-zinc-300">
              {savedCanvasAssets.length}
            </span>
          </div>

          {savedCanvasAssets.length > 0 ? (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="搜索画板名称..."
                aria-label="搜索画板名称"
                className="h-8 w-full rounded-lg border border-white/[0.1] bg-[#161618] pl-8 pr-3 text-xs text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-[var(--canvas-accent)]"
              />
            </div>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
          <button
            type="button"
            onClick={() => router.push("/editor?new=1")}
            aria-label="新建画板"
            title="新建空白画板"
            className="group flex aspect-square flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-white/[0.14] bg-[#18181b] transition-colors duration-200 hover:border-indigo-400/55 hover:bg-[#1e1e24]"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.1] bg-[#222227] transition-colors duration-200 group-hover:border-indigo-400/45 group-hover:bg-indigo-500/15">
              <Plus className="h-5 w-5 text-zinc-300 transition-colors duration-200 group-hover:text-indigo-200" />
            </span>
            <span className="text-xs font-medium text-zinc-300 group-hover:text-zinc-100">
              新建空白画板
            </span>
          </button>

          {filteredAssets.map((asset) => (
            <SavedCanvasCard
              key={asset.id}
              asset={asset}
              onAssetCreated={handleAssetCreated}
              onAssetDeleted={handleAssetDeleted}
              onAssetRestored={handleAssetRestored}
              onAssetUpdated={handleAssetUpdated}
            />
          ))}
        </div>

        {savedCanvasAssets.length > 0 && filteredAssets.length === 0 ? (
          <div className="mt-8 rounded-xl border border-white/[0.07] bg-[#18181a] py-10 text-center text-xs text-zinc-400">
            未找到匹配「{searchQuery}」的画板
          </div>
        ) : null}
      </section>

      <ProviderSettingsModal
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        serverStatuses={serverStatuses}
        settings={aiSettings}
        onSettingsSaved={setAISettings}
      />

      <ChangelogModal
        open={isChangelogOpen}
        onClose={() => setIsChangelogOpen(false)}
      />
    </div>
  );
}
