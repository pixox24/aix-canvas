"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  runCanvasImageModel,
  runCanvasImageToPrompt,
  runCanvasPromptGenerate,
  runCanvasTranslate,
  setActiveClientAIModels,
} from "@/components/canvas-space/runtime/api-client";
import type { CanvasRuntime } from "@/components/canvas-space/runtime/types";
import ProviderSettingsModal from "@/components/settings/ProviderSettingsModal";
import { resolveCanvasActiveCatalog } from "@/lib/ai/catalog";
import {
  createEmptyCanvasAISettings,
  loadCanvasAISettings,
  subscribeCanvasAISettings,
} from "@/lib/ai/settings-store";
import type {
  AIProviderId,
  CanvasAISettings,
  ProviderServerStatus,
} from "@/lib/ai/types";
import type { CanvasAIModelOption } from "@/lib/canvas-space/ai-model-options";
import type { FrontendModelConfig } from "@/lib/model-config";

const CanvasRuntimeContext = createContext<CanvasRuntime | null>(null);

export function CanvasRuntimeProvider({
  children,
  aiModels: initialAIModels,
  models: initialModels,
  userId,
}: {
  children: ReactNode;
  aiModels: CanvasAIModelOption[];
  models: FrontendModelConfig[];
  userId: string | null;
}) {
  const [serverStatuses, setServerStatuses] = useState<ProviderServerStatus[]>(
    []
  );
  const [settings, setSettings] = useState<CanvasAISettings>(() =>
    createEmptyCanvasAISettings()
  );
  const [isAIConfigReady, setIsAIConfigReady] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [preferredProviderId, setPreferredProviderId] =
    useState<AIProviderId | null>(null);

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
    ]).then(([providers, localSettings]) => {
      if (cancelled) return;
      setServerStatuses(providers);
      setSettings(localSettings);
      setIsAIConfigReady(true);
    });

    const unsubscribe = subscribeCanvasAISettings((nextSettings) => {
      setSettings(nextSettings);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const catalog = useMemo(
    () => resolveCanvasActiveCatalog(serverStatuses, settings),
    [serverStatuses, settings]
  );

  const mergedModels = useMemo(() => {
    if (catalog.models.length > 0) {
      return catalog.models;
    }
    return initialModels;
  }, [catalog.models, initialModels]);

  const mergedAIModels = useMemo(() => {
    if (catalog.aiModels.length > 0) {
      return catalog.aiModels;
    }
    return initialAIModels;
  }, [catalog.aiModels, initialAIModels]);

  useEffect(() => {
    setActiveClientAIModels(mergedAIModels);
  }, [mergedAIModels]);

  const openProviderSettings = useCallback((providerId?: AIProviderId) => {
    setPreferredProviderId(
      typeof providerId === "string" ? providerId : null
    );
    setIsSettingsOpen(true);
  }, []);

  const value = useMemo<CanvasRuntime>(
    () => ({
      userId,
      models: mergedModels,
      aiModels: mergedAIModels,
      configuredProvidersCount: catalog.configuredProviders.length,
      isAIConfigReady,
      openProviderSettings,
      runImageModel: runCanvasImageModel,
      runPromptGenerate: runCanvasPromptGenerate,
      runTranslate: runCanvasTranslate,
      runImageToPrompt: runCanvasImageToPrompt,
    }),
    [
      catalog.configuredProviders.length,
      isAIConfigReady,
      mergedAIModels,
      mergedModels,
      openProviderSettings,
      userId,
    ]
  );

  return (
    <CanvasRuntimeContext.Provider value={value}>
      {children}
      <ProviderSettingsModal
        open={isSettingsOpen}
        initialProviderId={preferredProviderId ?? undefined}
        onClose={() => {
          setIsSettingsOpen(false);
          setPreferredProviderId(null);
        }}
        serverStatuses={serverStatuses}
        settings={settings}
        onSettingsSaved={setSettings}
      />
    </CanvasRuntimeContext.Provider>
  );
}

export function useOptionalCanvasRuntime() {
  return useContext(CanvasRuntimeContext);
}

export function useCanvasRuntime() {
  const runtime = useContext(CanvasRuntimeContext);
  if (!runtime) {
    throw new Error(
      "useCanvasRuntime must be used inside CanvasRuntimeProvider."
    );
  }

  return runtime;
}
