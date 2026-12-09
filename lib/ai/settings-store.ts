"use client";

import {
  getLocalSetting,
  setLocalSetting,
} from "@/lib/local-store/indexeddb-adapter";
import {
  AI_PROVIDER_IDS,
  isAIModelCapability,
  isAIProviderId,
  parseCanonicalModelId,
  type AIProviderId,
  type CanvasAISettings,
  type CustomModelEntry,
  type ProviderByokEntry,
  type ProviderRequestOverride,
} from "@/lib/ai/types";

const AI_SETTINGS_STORAGE_KEY = "ai:provider-settings:v1";

export function createEmptyCanvasAISettings(): CanvasAISettings {
  return {
    version: 1,
    providers: {},
    customModels: [],
  };
}

export function normalizeCanvasAISettings(raw: unknown): CanvasAISettings {
  const empty = createEmptyCanvasAISettings();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return empty;
  }

  const record = raw as Record<string, unknown>;
  const providers: Partial<Record<AIProviderId, ProviderByokEntry>> = {};

  if (
    record.providers &&
    typeof record.providers === "object" &&
    !Array.isArray(record.providers)
  ) {
    const rawProviders = record.providers as Record<string, unknown>;
    for (const providerId of AI_PROVIDER_IDS) {
      const entry = rawProviders[providerId];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        continue;
      }
      const entryRecord = entry as Record<string, unknown>;
      const apiKey =
        typeof entryRecord.apiKey === "string"
          ? entryRecord.apiKey.trim()
          : "";
      const baseUrl =
        typeof entryRecord.baseUrl === "string"
          ? entryRecord.baseUrl.trim()
          : "";
      const enabled =
        typeof entryRecord.enabled === "boolean" ? entryRecord.enabled : true;

      if (apiKey || baseUrl || enabled === false) {
        providers[providerId] = {
          ...(apiKey ? { apiKey } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(enabled === false ? { enabled: false } : {}),
        };
      }
    }
  }

  const customModels: CustomModelEntry[] = [];
  if (Array.isArray(record.customModels)) {
    const seen = new Set<string>();
    for (const item of record.customModels) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const itemRec = item as Record<string, unknown>;
      if (!isAIProviderId(itemRec.providerId)) continue;
      const modelId =
        typeof itemRec.modelId === "string" ? itemRec.modelId.trim() : "";
      if (!modelId) continue;

      const capabilities = Array.isArray(itemRec.capabilities)
        ? itemRec.capabilities.filter(isAIModelCapability)
        : [];
      if (capabilities.length === 0) continue;

      const id = `${itemRec.providerId}:${modelId}`;
      if (seen.has(id)) continue;
      seen.add(id);

      customModels.push({
        id,
        providerId: itemRec.providerId,
        modelId,
        label:
          typeof itemRec.label === "string" && itemRec.label.trim()
            ? itemRec.label.trim()
            : modelId,
        capabilities,
      });
    }
  }

  return {
    version: 1,
    providers,
    customModels,
    ...(typeof record.defaultTextModelId === "string" &&
    record.defaultTextModelId.trim()
      ? { defaultTextModelId: record.defaultTextModelId.trim() }
      : {}),
    ...(typeof record.defaultVisionModelId === "string" &&
    record.defaultVisionModelId.trim()
      ? { defaultVisionModelId: record.defaultVisionModelId.trim() }
      : {}),
  };
}

type SettingsListener = (settings: CanvasAISettings) => void;
const listeners = new Set<SettingsListener>();

let cachedSettings: CanvasAISettings | null = null;

export function subscribeCanvasAISettings(listener: SettingsListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitSettings(settings: CanvasAISettings) {
  cachedSettings = settings;
  for (const listener of Array.from(listeners)) {
    try {
      listener(settings);
    } catch {
      // Isolate listener errors.
    }
  }
}

export function getCachedCanvasAISettings(): CanvasAISettings {
  return cachedSettings ?? createEmptyCanvasAISettings();
}

export async function loadCanvasAISettings(): Promise<CanvasAISettings> {
  try {
    const stored = await getLocalSetting<unknown>(AI_SETTINGS_STORAGE_KEY);
    const normalized = normalizeCanvasAISettings(stored);
    cachedSettings = normalized;
    return normalized;
  } catch {
    return getCachedCanvasAISettings();
  }
}

export async function saveCanvasAISettings(
  next: CanvasAISettings
): Promise<CanvasAISettings> {
  const normalized = normalizeCanvasAISettings(next);
  await setLocalSetting(AI_SETTINGS_STORAGE_KEY, normalized);
  emitSettings(normalized);
  return normalized;
}

/**
 * Extracts ONLY the single target provider's BYOK override for a given canonical modelRef,
 * so unrelated provider keys are never transmitted in API payloads.
 */
export function getProviderOverrideForModel(
  settings: CanvasAISettings,
  modelRef: string | null | undefined
): {
  providerId: AIProviderId | null;
  override: ProviderRequestOverride | undefined;
} {
  const parsed = parseCanonicalModelId(modelRef);
  if (!parsed) {
    return { providerId: null, override: undefined };
  }

  const entry = settings.providers[parsed.providerId];
  if (
    !entry ||
    entry.enabled === false ||
    (!entry.apiKey && !entry.baseUrl)
  ) {
    return { providerId: parsed.providerId, override: undefined };
  }

  return {
    providerId: parsed.providerId,
    override: {
      ...(entry.apiKey ? { apiKey: entry.apiKey } : {}),
      ...(entry.baseUrl ? { baseUrl: entry.baseUrl } : {}),
    },
  };
}
