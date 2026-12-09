import { createAnthropic } from "@ai-sdk/anthropic";
import { createFal } from "@ai-sdk/fal";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createReplicate } from "@ai-sdk/replicate";
import {
  createProviderRegistry,
  type ImageModel,
  type LanguageModel,
} from "ai";
import { AI_PROVIDER_DEFINITIONS, getAIProviderDefinition } from "@/lib/ai/catalog";
import {
  assertSafeProviderBaseUrl,
  createSafeOutboundFetch,
  isBlockedPrivateHostname,
  isLocalProviderUrlsAllowed,
} from "@/lib/ai/ssrf-guard";
import type {
  AIProviderId,
  ProviderRequestOverride,
  ProviderServerStatus,
} from "@/lib/ai/types";

function readFirstNonEmptyEnv(keys: string[]): string | null {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) {
      return value;
    }
  }
  return null;
}

/**
 * Returns sanitized server-side .env readiness booleans.
 * Never returns raw API keys to the client.
 */
export function getServerProviderStatuses(): ProviderServerStatus[] {
  return AI_PROVIDER_DEFINITIONS.map((def) => ({
    providerId: def.id,
    hasServerKey: Boolean(readFirstNonEmptyEnv(def.envKeyNames)),
    hasServerBaseUrl: Boolean(readFirstNonEmptyEnv([def.envBaseUrlName])),
  }));
}

function isLocalTargetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return isBlockedPrivateHostname(parsed.hostname);
  } catch {
    return false;
  }
}

export async function resolveProviderCredentials(
  providerId: AIProviderId,
  override?: ProviderRequestOverride | null
): Promise<{
  apiKey: string;
  baseUrl?: string;
}> {
  const def = getAIProviderDefinition(providerId);
  const envKey = readFirstNonEmptyEnv(def.envKeyNames);
  const envBaseUrl = readFirstNonEmptyEnv([def.envBaseUrlName]);

  const overrideApiKey = override?.apiKey?.trim() || "";
  const overrideBaseUrl = override?.baseUrl?.trim() || "";
  const allowLocal = isLocalProviderUrlsAllowed();

  // Enforce atomic (apiKey, baseUrl) isolation:
  // 1. Never allow a caller-supplied `override.baseUrl` to borrow `envKey`.
  // 2. Never route a caller-supplied `override.apiKey` to `envBaseUrl`.
  let apiKey = "";
  let rawBaseUrl = "";

  if (overrideBaseUrl && !overrideApiKey) {
    if (
      providerId === "openai-compatible" &&
      allowLocal &&
      isLocalTargetUrl(overrideBaseUrl)
    ) {
      apiKey = "local-no-key";
      rawBaseUrl = overrideBaseUrl;
    } else {
      throw new Error(
        `自定义 ${def.label} Base URL 时必须同时填写对应的本地 API Key，出于安全策略不允许复用服务端默认密钥。`
      );
    }
  } else if (overrideApiKey) {
    apiKey = overrideApiKey;
    rawBaseUrl = overrideBaseUrl;
  } else {
    rawBaseUrl = envBaseUrl || "";
    if (envKey) {
      apiKey = envKey;
    } else if (
      providerId === "openai-compatible" &&
      allowLocal &&
      rawBaseUrl &&
      isLocalTargetUrl(rawBaseUrl)
    ) {
      apiKey = "local-no-key";
    }
  }

  if (!apiKey) {
    throw new Error(
      `尚未配置 ${def.label} 的 API Key。请在右上角「AI 设置」中填写本地 Key，或在服务端 .env 配置 ${def.envKeyNames[0]}。`
    );
  }

  let validatedBaseUrl: string | undefined;

  if (rawBaseUrl) {
    validatedBaseUrl = await assertSafeProviderBaseUrl(rawBaseUrl);
  } else if (def.requiresBaseUrl) {
    throw new Error(
      `${def.label} 需要配置 Base URL（例如 ${def.defaultBaseUrl}）。`
    );
  }

  return {
    apiKey,
    baseUrl: validatedBaseUrl,
  };
}

/**
 * Dynamically resolves a Vercel AI SDK LanguageModel via createProviderRegistry
 * using per-request BYOK override > .env default credentials and hardened SSRF fetch.
 */
export async function resolveDynamicLanguageModel(
  providerId: AIProviderId,
  modelId: string,
  override?: ProviderRequestOverride | null
): Promise<LanguageModel> {
  const { apiKey, baseUrl } = await resolveProviderCredentials(
    providerId,
    override
  );
  const safeFetch = createSafeOutboundFetch();

  switch (providerId) {
    case "openai": {
      const registry = createProviderRegistry({
        openai: createOpenAI({
          apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.languageModel(`openai:${modelId}`);
    }

    case "google": {
      const registry = createProviderRegistry({
        google: createGoogleGenerativeAI({
          apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.languageModel(`google:${modelId}`);
    }

    case "anthropic": {
      const registry = createProviderRegistry({
        anthropic: createAnthropic({
          apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.languageModel(`anthropic:${modelId}`);
    }

    case "openai-compatible": {
      const registry = createProviderRegistry({
        "openai-compatible": createOpenAICompatible({
          name: "openai-compatible",
          apiKey,
          baseURL: baseUrl!,
          fetch: safeFetch,
        }),
      });
      return registry.languageModel(`openai-compatible:${modelId}`);
    }

    case "fal":
    case "replicate":
      throw new Error(
        `${getAIProviderDefinition(providerId).label} 当前仅用于图像/媒体生成任务，文本或图生词请选择 OpenAI / Gemini / Claude / 兼容中转。`
      );
  }
}

/**
 * Dynamically resolves a Vercel AI SDK ImageModel via createProviderRegistry
 * using per-request BYOK override > .env default credentials and hardened SSRF fetch.
 */
export async function resolveDynamicImageModel(
  providerId: AIProviderId,
  modelId: string,
  override?: ProviderRequestOverride | null
): Promise<ImageModel> {
  if (providerId === "anthropic") {
    throw new Error("Anthropic Claude 仅支持文本与视觉理解，不支持图像生成。");
  }

  const { apiKey, baseUrl } = await resolveProviderCredentials(
    providerId,
    override
  );
  const safeFetch = createSafeOutboundFetch();

  switch (providerId) {
    case "openai": {
      const registry = createProviderRegistry({
        openai: createOpenAI({
          apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.imageModel(`openai:${modelId}`);
    }

    case "google": {
      const registry = createProviderRegistry({
        google: createGoogleGenerativeAI({
          apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.imageModel(`google:${modelId}`);
    }

    case "fal": {
      const registry = createProviderRegistry({
        fal: createFal({
          apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.imageModel(`fal:${modelId}`);
    }

    case "replicate": {
      const registry = createProviderRegistry({
        replicate: createReplicate({
          apiToken: apiKey,
          fetch: safeFetch,
          ...(baseUrl ? { baseURL: baseUrl } : {}),
        }),
      });
      return registry.imageModel(`replicate:${modelId}`);
    }

    case "openai-compatible": {
      const registry = createProviderRegistry({
        "openai-compatible": createOpenAICompatible({
          name: "openai-compatible",
          apiKey,
          baseURL: baseUrl!,
          fetch: safeFetch,
        }),
      });
      return registry.imageModel(`openai-compatible:${modelId}`);
    }
  }
}

function inferOpenAICompatibleDefaultTextModel(
  baseUrl?: string | null,
  task?: "prompt_generate" | "translate" | "image_to_prompt"
): string {
  if (task === "image_to_prompt") {
    const envVision = readFirstNonEmptyEnv([
      "OPENAI_COMPATIBLE_DEFAULT_VISION_MODEL",
      "OPENAI_COMPATIBLE_DEFAULT_MODEL",
    ]);
    if (envVision) {
      return envVision;
    }
  } else {
    const envText = readFirstNonEmptyEnv([
      "OPENAI_COMPATIBLE_DEFAULT_TEXT_MODEL",
      "OPENAI_COMPATIBLE_DEFAULT_MODEL",
    ]);
    if (envText) {
      return envText;
    }
  }

  const normalized = (baseUrl ?? "").trim().toLowerCase();
  if (normalized.includes("api.deepseek.com")) {
    return "deepseek-chat";
  }
  if (normalized.includes("siliconflow.cn")) {
    return task === "image_to_prompt"
      ? "Qwen/Qwen2.5-VL-72B-Instruct"
      : "Qwen/Qwen2.5-7B-Instruct";
  }
  if (normalized.includes("openrouter.ai")) {
    return "openai/gpt-4o-mini";
  }
  return "gpt-4o-mini";
}

export function resolveFallbackTextModelRef(
  overrideProviderId?: AIProviderId | null,
  options?: {
    override?: ProviderRequestOverride | null;
    task?: "prompt_generate" | "translate" | "image_to_prompt";
  }
): { providerId: AIProviderId; modelId: string } | null {
  const preferredOrder: AIProviderId[] = overrideProviderId
    ? [overrideProviderId]
    : ["openai", "google", "anthropic", "openai-compatible"];

  const compatibleBaseUrl =
    options?.override?.baseUrl?.trim() ||
    readFirstNonEmptyEnv(["OPENAI_COMPATIBLE_BASE_URL"]);

  const defaultsByProvider: Partial<Record<AIProviderId, string>> = {
    openai: "gpt-4o-mini",
    google: "gemini-2.5-flash",
    anthropic: "claude-sonnet-4-5",
    "openai-compatible": inferOpenAICompatibleDefaultTextModel(
      compatibleBaseUrl,
      options?.task
    ),
  };

  for (const providerId of preferredOrder) {
    const def = getAIProviderDefinition(providerId);
    const hasKey = Boolean(readFirstNonEmptyEnv(def.envKeyNames));
    const hasBase =
      !def.requiresBaseUrl ||
      Boolean(readFirstNonEmptyEnv([def.envBaseUrlName]));
    const defaultModel = defaultsByProvider[providerId];
    if ((overrideProviderId || (hasKey && hasBase)) && defaultModel) {
      return { providerId, modelId: defaultModel };
    }
  }

  return null;
}
