export const AI_PROVIDER_IDS = [
  "openai",
  "google",
  "anthropic",
  "fal",
  "replicate",
  "openai-compatible",
] as const;

export type AIProviderId = (typeof AI_PROVIDER_IDS)[number];

export const AI_MODEL_CAPABILITIES = [
  "text",
  "vision",
  "image_generate",
  "image_edit",
  "image_upscale",
  "background_removal",
] as const;

export type AIModelCapability = (typeof AI_MODEL_CAPABILITIES)[number];

export type AIProviderDefinition = {
  id: AIProviderId;
  label: string;
  shortLabel: string;
  description: string;
  defaultBaseUrl: string;
  supportsCustomBaseUrl: boolean;
  requiresBaseUrl: boolean;
  envKeyNames: string[];
  envBaseUrlName: string;
  capabilities: AIModelCapability[];
  keyPlaceholder: string;
};

export type AIModelDescriptor = {
  id: string; // canonical `providerId:modelId`
  providerId: AIProviderId;
  modelId: string;
  label: string;
  capabilities: AIModelCapability[];
  isCustom?: boolean;
  upscaleScales?: string[];
};

export type ProviderServerStatus = {
  providerId: AIProviderId;
  hasServerKey: boolean;
  hasServerBaseUrl: boolean;
};

export type ProviderByokEntry = {
  apiKey?: string;
  baseUrl?: string;
  enabled?: boolean;
};

export type CustomModelEntry = {
  id: string; // canonical `providerId:modelId`
  providerId: AIProviderId;
  modelId: string;
  label: string;
  capabilities: AIModelCapability[];
};

export type CanvasAISettings = {
  version: 1;
  providers: Partial<Record<AIProviderId, ProviderByokEntry>>;
  customModels: CustomModelEntry[];
  defaultTextModelId?: string;
  defaultVisionModelId?: string;
};

export type ProviderRequestOverride = {
  apiKey?: string;
  baseUrl?: string;
};

export type CanvasTextTaskType =
  | "prompt_generate"
  | "translate"
  | "image_to_prompt";

export type CanvasImageTaskType =
  | "image_generate"
  | "image_edit"
  | "image_upscale"
  | "background_removal";

export function isAIProviderId(value: unknown): value is AIProviderId {
  return (
    typeof value === "string" &&
    (AI_PROVIDER_IDS as readonly string[]).includes(value)
  );
}

export function isAIModelCapability(value: unknown): value is AIModelCapability {
  return (
    typeof value === "string" &&
    (AI_MODEL_CAPABILITIES as readonly string[]).includes(value)
  );
}

export function buildCanonicalModelId(
  providerId: AIProviderId,
  modelId: string
) {
  return `${providerId}:${modelId.trim()}`;
}

export function parseCanonicalModelId(
  value: string | null | undefined
): { providerId: AIProviderId; modelId: string } | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  const separatorIndex = trimmed.indexOf(":");
  if (separatorIndex <= 0) {
    return null;
  }

  const providerPart = trimmed.slice(0, separatorIndex).trim();
  const modelPart = trimmed.slice(separatorIndex + 1).trim();
  if (!isAIProviderId(providerPart) || !modelPart) {
    return null;
  }

  return {
    providerId: providerPart,
    modelId: modelPart,
  };
}
