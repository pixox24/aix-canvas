"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  AI_PROVIDER_DEFINITIONS,
  BUILTIN_AI_MODELS,
  getCapabilityLabel,
  isProviderReady,
} from "@/lib/ai/catalog";
import {
  createEmptyCanvasAISettings,
  saveCanvasAISettings,
} from "@/lib/ai/settings-store";
import {
  AI_MODEL_CAPABILITIES,
  buildCanonicalModelId,
  type AIModelCapability,
  type AIProviderId,
  type CanvasAISettings,
  type ProviderServerStatus,
} from "@/lib/ai/types";
import { cn } from "@/lib/utils";

const COMPATIBLE_PRESETS = [
  { label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1" },
  { label: "SiliconFlow", baseUrl: "https://api.siliconflow.cn/v1" },
  { label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1" },
  { label: "Ollama (本机)", baseUrl: "http://127.0.0.1:11434/v1" },
];

type TestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "ok"; latencyMs: number }
  | { status: "error"; message: string };

export default function ProviderSettingsModal({
  open,
  initialProviderId,
  onClose,
  serverStatuses,
  settings,
  onSettingsSaved,
}: {
  open: boolean;
  initialProviderId?: AIProviderId;
  onClose: () => void;
  serverStatuses: ProviderServerStatus[];
  settings: CanvasAISettings;
  onSettingsSaved?: (next: CanvasAISettings) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [activeProviderId, setActiveProviderId] =
    useState<AIProviderId>("openai");
  const [draft, setDraft] = useState<CanvasAISettings>(() =>
    createEmptyCanvasAISettings()
  );
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testStates, setTestStates] = useState<
    Partial<Record<AIProviderId, TestState>>
  >({});

  // Custom model creation inputs
  const [customModelId, setCustomModelId] = useState("");
  const [customModelLabel, setCustomModelLabel] = useState("");
  const [customModelCaps, setCustomModelCaps] = useState<AIModelCapability[]>([
    "text",
  ]);
  const [discoveredModels, setDiscoveredModels] = useState<
    Array<{
      modelId: string;
      label: string;
      suggestedCapabilities: AIModelCapability[];
    }>
  >([]);
  const [isDiscoveringModels, setIsDiscoveringModels] = useState(false);
  const [discoveredSearch, setDiscoveredSearch] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (initialProviderId) {
      setActiveProviderId(initialProviderId);
    }
    setDraft(JSON.parse(JSON.stringify(settings)) as CanvasAISettings);
    setShowApiKey(false);
    setTestStates({});
    setCustomModelId("");
    setCustomModelLabel("");
    setDiscoveredModels([]);
    setDiscoveredSearch("");
  }, [initialProviderId, open, settings]);

  useEffect(() => {
    setDiscoveredModels([]);
    setDiscoveredSearch("");
  }, [activeProviderId]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose, open]);

  const statusMap = useMemo(
    () => new Map(serverStatuses.map((item) => [item.providerId, item])),
    [serverStatuses]
  );

  const activeDef = useMemo(
    () =>
      AI_PROVIDER_DEFINITIONS.find((def) => def.id === activeProviderId) ??
      AI_PROVIDER_DEFINITIONS[0]!,
    [activeProviderId]
  );

  const activeServerStatus = statusMap.get(activeProviderId);
  const activeEntry = draft.providers[activeProviderId] ?? {};
  const activeTestState = testStates[activeProviderId] ?? { status: "idle" };

  const builtinModelsForProvider = useMemo(
    () => BUILTIN_AI_MODELS.filter((m) => m.providerId === activeProviderId),
    [activeProviderId]
  );

  const customModelsForProvider = useMemo(
    () => draft.customModels.filter((m) => m.providerId === activeProviderId),
    [activeProviderId, draft.customModels]
  );

  function updateProviderEntry(
    patch: Partial<{ apiKey: string; baseUrl: string; enabled: boolean }>
  ) {
    setDraft((prev) => ({
      ...prev,
      providers: {
        ...prev.providers,
        [activeProviderId]: {
          ...(prev.providers[activeProviderId] ?? {}),
          ...patch,
        },
      },
    }));
    setTestStates((prev) => ({
      ...prev,
      [activeProviderId]: { status: "idle" },
    }));
  }

  function toggleCustomCapability(cap: AIModelCapability) {
    setCustomModelCaps((prev) =>
      prev.includes(cap) ? prev.filter((item) => item !== cap) : [...prev, cap]
    );
  }

  function handleAddCustomModel() {
    const modelId = customModelId.trim();
    if (!modelId) {
      toast.error("请输入模型 ID（例如 flux-pro 或 deepseek-chat）。");
      return;
    }
    if (customModelCaps.length === 0) {
      toast.error("请至少勾选一项模型能力。");
      return;
    }

    const canonicalId = buildCanonicalModelId(activeProviderId, modelId);
    setDraft((prev) => ({
      ...prev,
      customModels: [
        ...prev.customModels.filter((item) => item.id !== canonicalId),
        {
          id: canonicalId,
          providerId: activeProviderId,
          modelId,
          label: customModelLabel.trim() || modelId,
          capabilities: [...customModelCaps],
        },
      ],
    }));
    setCustomModelId("");
    setCustomModelLabel("");
    toast.success(`已添加自定义模型 ${modelId}（点击底部保存生效）。`);
  }

  function handleRemoveCustomModel(id: string) {
    setDraft((prev) => ({
      ...prev,
      customModels: prev.customModels.filter((item) => item.id !== id),
    }));
  }

  async function handleDiscoverProviderModels() {
    if (isDiscoveringModels) return;
    setIsDiscoveringModels(true);
    try {
      const response = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: activeProviderId,
          override: {
            ...(activeEntry.apiKey?.trim()
              ? { apiKey: activeEntry.apiKey.trim() }
              : {}),
            ...(activeEntry.baseUrl?.trim()
              ? { baseUrl: activeEntry.baseUrl.trim() }
              : {}),
          },
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        data?: {
          models?: Array<{
            modelId: string;
            label: string;
            suggestedCapabilities: AIModelCapability[];
          }>;
        };
      } | null;

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "拉取可用模型列表失败。");
      }

      const list = payload.data?.models ?? [];
      setDiscoveredModels(list);
      setDiscoveredSearch("");
      if (list.length === 0) {
        toast.info("该服务商未返回可导入的模型列表。");
      } else {
        toast.success(`已拉取 ${list.length} 个可用模型，可搜索并一键添加。`);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "拉取可用模型列表失败。"
      );
    } finally {
      setIsDiscoveringModels(false);
    }
  }

  function handleQuickImportDiscoveredModel(item: {
    modelId: string;
    label: string;
    suggestedCapabilities: AIModelCapability[];
  }) {
    const canonicalId = buildCanonicalModelId(activeProviderId, item.modelId);
    setDraft((prev) => ({
      ...prev,
      customModels: [
        ...prev.customModels.filter((existing) => existing.id !== canonicalId),
        {
          id: canonicalId,
          providerId: activeProviderId,
          modelId: item.modelId,
          label: item.label || item.modelId,
          capabilities:
            item.suggestedCapabilities.length > 0
              ? item.suggestedCapabilities
              : ["text"],
        },
      ],
    }));
    toast.success(`已导入模型 ${item.modelId}（点击底部保存生效）。`);
  }

  async function handleTestConnection() {
    setTestStates((prev) => ({
      ...prev,
      [activeProviderId]: { status: "testing" },
    }));

    try {
      const response = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: activeProviderId,
          override: {
            ...(activeEntry.apiKey?.trim()
              ? { apiKey: activeEntry.apiKey.trim() }
              : {}),
            ...(activeEntry.baseUrl?.trim()
              ? { baseUrl: activeEntry.baseUrl.trim() }
              : {}),
          },
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        data?: { latencyMs?: number };
      } | null;

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "连通性测试失败。");
      }

      setTestStates((prev) => ({
        ...prev,
        [activeProviderId]: {
          status: "ok",
          latencyMs: payload.data?.latencyMs ?? 0,
        },
      }));
    } catch (error) {
      setTestStates((prev) => ({
        ...prev,
        [activeProviderId]: {
          status: "error",
          message:
            error instanceof Error ? error.message : "连通性测试失败。",
        },
      }));
    }
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const saved = await saveCanvasAISettings(draft);
      onSettingsSaved?.(saved);
      toast.success("AI Provider 配置已保存并实时生效。");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存配置失败。");
    } finally {
      setIsSaving(false);
    }
  }

  if (!mounted || !open) return null;

  return createPortal(
    <div
      data-canvas-modal=""
      className="fixed inset-0 z-[1100] flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={() => {
          if (!isSaving) onClose();
        }}
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label="AI Provider 设置"
        className="relative flex max-h-[86vh] w-full max-w-[860px] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#141414] shadow-2xl shadow-black/60"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#1ED961]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                AI Provider 与模型设置（Vercel AI SDK）
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                优先使用本地 BYOK 密钥覆盖，留空时自动回退服务端 `.env` 默认配置。
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭设置"
            disabled={isSaving}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left Provider Rail */}
          <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#181818] p-3 md:w-[220px] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
            {AI_PROVIDER_DEFINITIONS.map((def) => {
              const serverStatus = statusMap.get(def.id);
              const byok = draft.providers[def.id];
              const ready = isProviderReady(def.id, serverStatus, draft);
              const hasLocalKey = Boolean(byok?.apiKey?.trim());
              const hasEnvKey = Boolean(serverStatus?.hasServerKey);
              const active = def.id === activeProviderId;

              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => {
                    setActiveProviderId(def.id);
                    setShowApiKey(false);
                    setCustomModelCaps(
                      def.capabilities.includes("text")
                        ? ["text"]
                        : [def.capabilities[0] ?? "image_generate"]
                    );
                  }}
                  className={cn(
                    "flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors md:w-full",
                    active
                      ? "bg-white/[0.1] text-white"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{def.label}</p>
                    <p className="mt-0.5 text-[10px] text-zinc-500">
                      {hasLocalKey
                        ? "BYOK 本地覆盖"
                        : hasEnvKey
                          ? ".env 默认就绪"
                          : "未配置"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0 rounded-full",
                      ready
                        ? hasLocalKey
                          ? "bg-[#1ED961]"
                          : "bg-teal-400"
                        : "bg-zinc-700"
                    )}
                  />
                </button>
              );
            })}
          </aside>

          {/* Right Configuration Panel */}
          <div className="min-w-0 flex-1 overflow-y-auto p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {activeDef.label}
                </h3>
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {activeDef.description}
                </p>
              </div>

              <button
                type="button"
                disabled={activeTestState.status === "testing"}
                onClick={() => void handleTestConnection()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {activeTestState.status === "testing" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wifi className="h-3.5 w-3.5" />
                )}
                测试连通性
              </button>
            </div>

            {/* Capability Badges */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeDef.capabilities.map((cap) => (
                <span
                  key={cap}
                  className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-400"
                >
                  {getCapabilityLabel(cap)}
                </span>
              ))}
            </div>

            {/* Server .env Status Banner */}
            {activeServerStatus?.hasServerKey ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-teal-500/20 bg-teal-500/10 px-3 py-2 text-xs text-teal-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-teal-400" />
                <span>
                  服务端 `.env` 已配置默认密钥（{activeDef.envKeyNames[0]}
                  ），下方留空即可直接使用，填写则会以本地 BYOK 覆盖。
                </span>
              </div>
            ) : null}

            {/* Test Result Banner */}
            {activeTestState.status === "ok" ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  连接成功（响应耗时 {activeTestState.latencyMs} ms）。
                </span>
              </div>
            ) : activeTestState.status === "error" ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{activeTestState.message}</span>
              </div>
            ) : null}

            {/* API Key Input */}
            <div className="mt-4 space-y-3.5">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">
                    API Key（仅保存在本机浏览器 IndexedDB）
                  </label>
                  {activeEntry.apiKey ? (
                    <button
                      type="button"
                      onClick={() => updateProviderEntry({ apiKey: "" })}
                      className="text-[11px] text-zinc-500 hover:text-zinc-300"
                    >
                      清空本地 Key
                    </button>
                  ) : null}
                </div>
                <div className="relative mt-1.5">
                  <input
                    type={showApiKey ? "text" : "password"}
                    value={activeEntry.apiKey ?? ""}
                    onChange={(event) =>
                      updateProviderEntry({ apiKey: event.target.value })
                    }
                    placeholder={
                      activeServerStatus?.hasServerKey
                        ? "已由服务端 .env 提供，留空即可使用（填写以覆盖）"
                        : activeDef.keyPlaceholder
                    }
                    autoComplete="off"
                    className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-900/90 pl-3 pr-10 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#1ED961]/50"
                  />
                  <button
                    type="button"
                    aria-label={showApiKey ? "隐藏密钥" : "显示密钥"}
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                  >
                    {showApiKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Base URL Input */}
              {activeDef.supportsCustomBaseUrl ? (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-300">
                      Base URL{" "}
                      {activeDef.requiresBaseUrl ? (
                        <span className="text-amber-400">（必填）</span>
                      ) : (
                        <span className="text-zinc-500">（可选，中转代理用）</span>
                      )}
                    </label>
                  </div>
                  <input
                    type="url"
                    value={activeEntry.baseUrl ?? ""}
                    onChange={(event) =>
                      updateProviderEntry({ baseUrl: event.target.value })
                    }
                    placeholder={activeDef.defaultBaseUrl}
                    className="mt-1.5 h-10 w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#1ED961]/50"
                  />

                  {activeProviderId === "openai-compatible" ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-zinc-500">
                        常用端点：
                      </span>
                      {COMPATIBLE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            updateProviderEntry({ baseUrl: preset.baseUrl })
                          }
                          className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Built-in + Custom Model Catalog */}
            <div className="mt-6 border-t border-white/[0.06] pt-5">
              <h4 className="text-xs font-semibold text-zinc-200">
                内置可用模型（{builtinModelsForProvider.length}）
              </h4>
              <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                {builtinModelsForProvider.map((model) => (
                  <div
                    key={model.id}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                  >
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {model.label}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
                      {model.modelId}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {model.capabilities.map((cap) => (
                        <span
                          key={cap}
                          className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] text-zinc-400"
                        >
                          {getCapabilityLabel(cap)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Custom Models Section */}
              <div className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-zinc-200">
                    自定义模型（{customModelsForProvider.length}）
                  </h4>
                  {activeProviderId !== "fal" &&
                  activeProviderId !== "replicate" ? (
                    <button
                      type="button"
                      disabled={isDiscoveringModels}
                      onClick={() => void handleDiscoverProviderModels()}
                      className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/[0.2] hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isDiscoveringModels ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      {isDiscoveringModels ? "拉取中..." : "一键拉取可用模型"}
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">
                  可一键从服务商 `/models` 接口拉取并勾选导入，或手动添加任意 Model ID。
                </p>

                {discoveredModels.length > 0 ? (
                  <div className="mt-2.5 rounded-xl border border-white/[0.1] bg-zinc-950/80 p-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="search"
                        value={discoveredSearch}
                        onChange={(event) =>
                          setDiscoveredSearch(event.target.value)
                        }
                        placeholder={`搜索已拉取的 ${discoveredModels.length} 个模型...`}
                        className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-8 pr-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-zinc-600"
                      />
                    </div>
                    <div className="scrollbar-subtle mt-2 max-h-40 space-y-1 overflow-y-auto pr-0.5">
                      {discoveredModels
                        .filter((item) => {
                          const q = discoveredSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            item.modelId.toLowerCase().includes(q) ||
                            item.label.toLowerCase().includes(q)
                          );
                        })
                        .slice(0, 60)
                        .map((item) => {
                          const canonicalId = buildCanonicalModelId(
                            activeProviderId,
                            item.modelId
                          );
                          const alreadyAdded =
                            customModelsForProvider.some(
                              (m) => m.id === canonicalId
                            ) ||
                            builtinModelsForProvider.some(
                              (m) => m.id === canonicalId
                            );
                          return (
                            <div
                              key={item.modelId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-1.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-mono text-[11px] text-zinc-200">
                                  {item.modelId}
                                </p>
                                <p className="truncate text-[10px] text-zinc-500">
                                  建议能力：
                                  {item.suggestedCapabilities
                                    .map(getCapabilityLabel)
                                    .join(" / ")}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={alreadyAdded}
                                onClick={() =>
                                  handleQuickImportDiscoveredModel(item)
                                }
                                className={cn(
                                  "shrink-0 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors",
                                  alreadyAdded
                                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300 opacity-80"
                                    : "border-white/[0.12] bg-white/[0.06] text-zinc-100 hover:bg-white/[0.12]"
                                )}
                              >
                                {alreadyAdded ? "已在列表" : "+ 添加"}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ) : null}

                {customModelsForProvider.length > 0 ? (
                  <div className="mt-2.5 space-y-1.5">
                    {customModelsForProvider.map((model) => (
                      <div
                        key={model.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-zinc-900/70 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-zinc-100">
                            {model.label}
                          </p>
                          <p className="truncate font-mono text-[10px] text-zinc-500">
                            {model.modelId} ·{" "}
                            {model.capabilities
                              .map(getCapabilityLabel)
                              .join(" / ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`移除 ${model.label}`}
                          onClick={() => handleRemoveCustomModel(model.id)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Add Custom Model Form */}
                <div className="mt-3 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/60 p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={customModelId}
                      onChange={(event) => setCustomModelId(event.target.value)}
                      placeholder="Model ID（如 google/gemini-2.5-flash）"
                      className="h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-zinc-600"
                    />
                    <input
                      type="text"
                      value={customModelLabel}
                      onChange={(event) =>
                        setCustomModelLabel(event.target.value)
                      }
                      placeholder="显示名称（可选）"
                      className="h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-zinc-600"
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {AI_MODEL_CAPABILITIES.map((cap) => {
                      const selected = customModelCaps.includes(cap);
                      return (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => toggleCustomCapability(cap)}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[10px] font-medium transition-colors",
                            selected
                              ? "border-[#1ED961]/40 bg-[#1ED961]/15 text-[#8ff3b1]"
                              : "border-zinc-800 bg-zinc-900 text-zinc-500 hover:text-zinc-300"
                          )}
                        >
                          {getCapabilityLabel(cap)}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={handleAddCustomModel}
                      className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.14]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      添加模型
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-[#161616] px-5 py-3.5">
          <p className="text-[11px] text-zinc-500">
            所有 BYOK 密钥仅存于本机 IndexedDB，通过无状态 Next.js API 代理转发。
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="h-9 rounded-lg border border-zinc-800 px-3.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1ED961] px-4 text-xs font-semibold text-black transition-colors hover:bg-[#35e172] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              保存配置
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
}
