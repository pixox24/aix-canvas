import {
  createCanvasAIModelOption,
  type CanvasAIModelOption,
} from "@/lib/canvas-space/ai-model-options";
import type { MediaCapability } from "@/lib/media/types";
import type {
  FrontendModelConfig,
  FrontendModelField,
} from "@/lib/model-config";
import {
  buildCanonicalModelId,
  type AIModelCapability,
  type AIModelDescriptor,
  type AIProviderDefinition,
  type AIProviderId,
  type CanvasAISettings,
  type ProviderServerStatus,
} from "@/lib/ai/types";

export const AI_PROVIDER_DEFINITIONS: AIProviderDefinition[] = [
  {
    id: "openai",
    label: "OpenAI",
    shortLabel: "OpenAI",
    description: "GPT-4o 文本/视觉与 GPT Image / DALL-E 图像生成与编辑。",
    defaultBaseUrl: "https://api.openai.com/v1",
    supportsCustomBaseUrl: true,
    requiresBaseUrl: false,
    envKeyNames: ["OPENAI_API_KEY"],
    envBaseUrlName: "OPENAI_BASE_URL",
    capabilities: ["text", "vision", "image_generate", "image_edit"],
    keyPlaceholder: "sk-...",
  },
  {
    id: "google",
    label: "Google Gemini",
    shortLabel: "Gemini",
    description: "Gemini 2.5 / Gemini 3 文本、视觉理解与多模态生图/改图。",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    supportsCustomBaseUrl: true,
    requiresBaseUrl: false,
    envKeyNames: ["GOOGLE_GENERATIVE_AI_API_KEY"],
    envBaseUrlName: "GOOGLE_GENERATIVE_AI_BASE_URL",
    capabilities: ["text", "vision", "image_generate", "image_edit"],
    keyPlaceholder: "AIza...",
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    shortLabel: "Claude",
    description: "Claude 系列高质量提示词生成、翻译与多模态图生词。",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    supportsCustomBaseUrl: true,
    requiresBaseUrl: false,
    envKeyNames: ["ANTHROPIC_API_KEY"],
    envBaseUrlName: "ANTHROPIC_BASE_URL",
    capabilities: ["text", "vision"],
    keyPlaceholder: "sk-ant-...",
  },
  {
    id: "fal",
    label: "Fal.ai",
    shortLabel: "Fal",
    description: "极速 FLUX 生图/改图、Clarity 高清放大与 BiRefNet 智能抠图。",
    defaultBaseUrl: "https://fal.run",
    supportsCustomBaseUrl: true,
    requiresBaseUrl: false,
    envKeyNames: ["FAL_API_KEY", "FAL_KEY"],
    envBaseUrlName: "FAL_BASE_URL",
    capabilities: [
      "image_generate",
      "image_edit",
      "image_upscale",
      "background_removal",
    ],
    keyPlaceholder: "fal_key...",
  },
  {
    id: "replicate",
    label: "Replicate",
    shortLabel: "Replicate",
    description: "丰富开源 FLUX 生图/改图、Real-ESRGAN 放大与智能去背模型。",
    defaultBaseUrl: "https://api.replicate.com/v1",
    supportsCustomBaseUrl: true,
    requiresBaseUrl: false,
    envKeyNames: ["REPLICATE_API_TOKEN"],
    envBaseUrlName: "REPLICATE_BASE_URL",
    capabilities: [
      "image_generate",
      "image_edit",
      "image_upscale",
      "background_removal",
    ],
    keyPlaceholder: "r8_...",
  },
  {
    id: "openai-compatible",
    label: "OpenAI Compatible",
    shortLabel: "兼容中转",
    description:
      "支持 OpenRouter、SiliconFlow、DeepSeek、OneAPI、Ollama 及任意 OpenAI 协议中转站。",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    supportsCustomBaseUrl: true,
    requiresBaseUrl: true,
    envKeyNames: ["OPENAI_COMPATIBLE_API_KEY"],
    envBaseUrlName: "OPENAI_COMPATIBLE_BASE_URL",
    capabilities: [
      "text",
      "vision",
      "image_generate",
      "image_edit",
      "image_upscale",
      "background_removal",
    ],
    keyPlaceholder: "sk-or-... / 中转 Key",
  },
];

export const AI_PROVIDER_MAP = new Map<AIProviderId, AIProviderDefinition>(
  AI_PROVIDER_DEFINITIONS.map((def) => [def.id, def])
);

export function getAIProviderDefinition(providerId: AIProviderId) {
  return AI_PROVIDER_MAP.get(providerId)!;
}

export const BUILTIN_AI_MODELS: AIModelDescriptor[] = [
  // OpenAI
  {
    id: buildCanonicalModelId("openai", "gpt-5.2"),
    providerId: "openai",
    modelId: "gpt-5.2",
    label: "GPT-5.2",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("openai", "gpt-4o-mini"),
    providerId: "openai",
    modelId: "gpt-4o-mini",
    label: "GPT-4o mini",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("openai", "gpt-4o"),
    providerId: "openai",
    modelId: "gpt-4o",
    label: "GPT-4o",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("openai", "gpt-image-1.5"),
    providerId: "openai",
    modelId: "gpt-image-1.5",
    label: "GPT Image 1.5",
    capabilities: ["image_generate", "image_edit"],
  },
  {
    id: buildCanonicalModelId("openai", "gpt-image-1"),
    providerId: "openai",
    modelId: "gpt-image-1",
    label: "GPT Image 1",
    capabilities: ["image_generate", "image_edit"],
  },
  {
    id: buildCanonicalModelId("openai", "dall-e-3"),
    providerId: "openai",
    modelId: "dall-e-3",
    label: "DALL·E 3",
    capabilities: ["image_generate"],
  },

  // Google Gemini
  {
    id: buildCanonicalModelId("google", "gemini-2.5-flash"),
    providerId: "google",
    modelId: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("google", "gemini-2.5-pro"),
    providerId: "google",
    modelId: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("google", "gemini-3.1-flash-image-preview"),
    providerId: "google",
    modelId: "gemini-3.1-flash-image-preview",
    label: "Gemini 3.1 Flash Image",
    capabilities: ["image_generate", "image_edit"],
  },
  {
    id: buildCanonicalModelId("google", "gemini-2.5-flash-image"),
    providerId: "google",
    modelId: "gemini-2.5-flash-image",
    label: "Gemini 2.5 Flash Image",
    capabilities: ["image_generate", "image_edit"],
  },
  {
    id: buildCanonicalModelId("google", "gemini-3-pro-image-preview"),
    providerId: "google",
    modelId: "gemini-3-pro-image-preview",
    label: "Gemini 3 Pro Image",
    capabilities: ["image_generate", "image_edit"],
  },

  // Anthropic
  {
    id: buildCanonicalModelId("anthropic", "claude-sonnet-4-6"),
    providerId: "anthropic",
    modelId: "claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("anthropic", "claude-sonnet-4-5"),
    providerId: "anthropic",
    modelId: "claude-sonnet-4-5",
    label: "Claude Sonnet 4.5",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("anthropic", "claude-3-5-haiku-latest"),
    providerId: "anthropic",
    modelId: "claude-3-5-haiku-latest",
    label: "Claude 3.5 Haiku",
    capabilities: ["text", "vision"],
  },

  // Fal
  {
    id: buildCanonicalModelId("fal", "fal-ai/flux-2-pro"),
    providerId: "fal",
    modelId: "fal-ai/flux-2-pro",
    label: "FLUX 2 Pro (Fal)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/flux/schnell"),
    providerId: "fal",
    modelId: "fal-ai/flux/schnell",
    label: "FLUX.1 Schnell (Fal)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/flux-pro/v1.1"),
    providerId: "fal",
    modelId: "fal-ai/flux-pro/v1.1",
    label: "FLUX 1.1 Pro (Fal)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/flux-pro/kontext/max"),
    providerId: "fal",
    modelId: "fal-ai/flux-pro/kontext/max",
    label: "FLUX Kontext Max (Fal)",
    capabilities: ["image_edit"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/flux-pro/kontext"),
    providerId: "fal",
    modelId: "fal-ai/flux-pro/kontext",
    label: "FLUX Kontext Pro (Fal)",
    capabilities: ["image_edit"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/ideogram/v3"),
    providerId: "fal",
    modelId: "fal-ai/ideogram/v3",
    label: "Ideogram v3 (Fal)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/recraft/v3"),
    providerId: "fal",
    modelId: "fal-ai/recraft/v3",
    label: "Recraft v3 (Fal)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/clarity-upscaler"),
    providerId: "fal",
    modelId: "fal-ai/clarity-upscaler",
    label: "Clarity Upscaler (Fal)",
    capabilities: ["image_upscale"],
    upscaleScales: ["2x", "4x"],
  },
  {
    id: buildCanonicalModelId("fal", "fal-ai/birefnet"),
    providerId: "fal",
    modelId: "fal-ai/birefnet",
    label: "BiRefNet 抠图 (Fal)",
    capabilities: ["background_removal"],
  },

  // Replicate
  {
    id: buildCanonicalModelId("replicate", "black-forest-labs/flux-1.1-pro"),
    providerId: "replicate",
    modelId: "black-forest-labs/flux-1.1-pro",
    label: "FLUX 1.1 Pro (Replicate)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("replicate", "recraft-ai/recraft-v3"),
    providerId: "replicate",
    modelId: "recraft-ai/recraft-v3",
    label: "Recraft v3 (Replicate)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("replicate", "black-forest-labs/flux-schnell"),
    providerId: "replicate",
    modelId: "black-forest-labs/flux-schnell",
    label: "FLUX.1 Schnell (Replicate)",
    capabilities: ["image_generate"],
  },
  {
    id: buildCanonicalModelId("replicate", "black-forest-labs/flux-kontext-pro"),
    providerId: "replicate",
    modelId: "black-forest-labs/flux-kontext-pro",
    label: "FLUX Kontext Pro (Replicate)",
    capabilities: ["image_edit"],
  },
  {
    id: buildCanonicalModelId("replicate", "nightmareai/real-esrgan"),
    providerId: "replicate",
    modelId: "nightmareai/real-esrgan",
    label: "Real-ESRGAN 放大 (Replicate)",
    capabilities: ["image_upscale"],
    upscaleScales: ["2x", "4x"],
  },
  {
    id: buildCanonicalModelId("replicate", "lucataco/remove-bg"),
    providerId: "replicate",
    modelId: "lucataco/remove-bg",
    label: "Remove BG 抠图 (Replicate)",
    capabilities: ["background_removal"],
  },

  // OpenAI Compatible (defaults useful for OpenRouter / OneAPI / SiliconFlow)
  {
    id: buildCanonicalModelId("openai-compatible", "gpt-4o-mini"),
    providerId: "openai-compatible",
    modelId: "gpt-4o-mini",
    label: "GPT-4o mini (兼容)",
    capabilities: ["text", "vision"],
  },
  {
    id: buildCanonicalModelId("openai-compatible", "gpt-image-1"),
    providerId: "openai-compatible",
    modelId: "gpt-image-1",
    label: "GPT Image 1 (兼容)",
    capabilities: ["image_generate", "image_edit"],
  },
];

export function isProviderReady(
  providerId: AIProviderId,
  serverStatus: ProviderServerStatus | undefined,
  settings: CanvasAISettings
): boolean {
  const byok = settings.providers[providerId];
  if (byok?.enabled === false) {
    return false;
  }

  const def = getAIProviderDefinition(providerId);
  const hasKey = Boolean(byok?.apiKey?.trim() || serverStatus?.hasServerKey);
  if (!hasKey) {
    return false;
  }

  if (def.requiresBaseUrl) {
    return Boolean(byok?.baseUrl?.trim() || serverStatus?.hasServerBaseUrl);
  }

  return true;
}

function buildDefaultFieldsForImageModel(
  descriptor: AIModelDescriptor
): FrontendModelField[] {
  const fields: FrontendModelField[] = [];
  const isUpscale = descriptor.capabilities.includes("image_upscale");
  const isBgRemove = descriptor.capabilities.includes("background_removal");

  if (!isUpscale && !isBgRemove) {
    fields.push({
      id: `${descriptor.id}:prompt`,
      originalKey: "prompt",
      label: "提示词",
      fieldType: "prompt",
      defaultValue: "",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: false,
      isRecommended: true,
      placeholder: "描述画面内容...",
      helpText: null,
      options: [],
      sortOrder: 0,
    });
    fields.push({
      id: `${descriptor.id}:seed`,
      originalKey: "seed",
      label: "随机种子 (Seed)",
      fieldType: "number",
      defaultValue: "",
      minValue: 0,
      maxValue: 2147483647,
      visible: true,
      isAdvanced: true,
      isRecommended: false,
      placeholder: "留空随机，填入整数可复现画面",
      helpText: "部分支持 Seed 的模型（FLUX / Replicate / Gemini）将严格使用该种子。",
      options: [],
      sortOrder: 40,
    });
    fields.push({
      id: `${descriptor.id}:quality`,
      originalKey: "quality",
      label: "输出质量档位",
      fieldType: "select",
      defaultValue: "auto",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: true,
      isRecommended: false,
      placeholder: null,
      helpText: null,
      options: [
        { label: "自动默认", value: "auto" },
        { label: "标准 (Standard)", value: "standard" },
        { label: "高清精细 (High / 2K)", value: "high" },
      ],
      sortOrder: 45,
    });
    fields.push({
      id: `${descriptor.id}:negative_prompt`,
      originalKey: "negative_prompt",
      label: "负向提示词 (排除元素)",
      fieldType: "textarea",
      defaultValue: "",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: true,
      isRecommended: false,
      placeholder: "例如：模糊、畸形手指、水印、文字乱码...",
      helpText: null,
      options: [],
      sortOrder: 50,
    });
  }

  if (
    descriptor.capabilities.includes("image_edit") ||
    isUpscale ||
    isBgRemove
  ) {
    fields.push({
      id: `${descriptor.id}:image`,
      originalKey: "image",
      label: "输入图片",
      fieldType: "image_upload",
      defaultValue: "",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: false,
      isRecommended: false,
      placeholder: null,
      helpText: null,
      options: [],
      sortOrder: 10,
    });
  }

  if (isUpscale) {
    const scales = descriptor.upscaleScales ?? ["2x", "4x"];
    fields.push({
      id: `${descriptor.id}:scale`,
      originalKey: "scale",
      label: "放大倍率",
      fieldType: "select",
      defaultValue: scales[0] ?? "2x",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: false,
      isRecommended: false,
      placeholder: null,
      helpText: null,
      options: scales.map((scale) => ({ label: scale, value: scale })),
      sortOrder: 20,
    });
  }

  if (isBgRemove) {
    fields.push({
      id: `${descriptor.id}:background`,
      originalKey: "background",
      label: "Background",
      fieldType: "select",
      defaultValue: "Alpha",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: false,
      isRecommended: false,
      placeholder: null,
      helpText: null,
      options: [
        { label: "Alpha", value: "Alpha" },
        { label: "Color", value: "Color" },
      ],
      sortOrder: 20,
    });
    fields.push({
      id: `${descriptor.id}:background_color`,
      originalKey: "background_color",
      label: "Background Color",
      fieldType: "text",
      defaultValue: "#00d37a",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: false,
      isRecommended: false,
      placeholder: "#00d37a",
      helpText: null,
      options: [],
      sortOrder: 30,
    });
  }

  return fields;
}

function toFrontendImageModelConfigs(
  descriptor: AIModelDescriptor
): FrontendModelConfig[] {
  const def = getAIProviderDefinition(descriptor.providerId);
  const results: FrontendModelConfig[] = [];

  const hasGen = descriptor.capabilities.includes("image_generate");
  const hasEdit = descriptor.capabilities.includes("image_edit");
  const hasUpscale = descriptor.capabilities.includes("image_upscale");
  const hasRemoveBg = descriptor.capabilities.includes("background_removal");

  if (hasGen || hasEdit) {
    const executionCapabilities: MediaCapability[] = [];
    if (hasGen) executionCapabilities.push("image_generate");
    if (hasEdit) executionCapabilities.push("image_edit");

    results.push({
      id: descriptor.id,
      name: descriptor.label,
      description: `${def.shortLabel} · ${descriptor.modelId}`,
      coverImage: null,
      coverMediaType: "image",
      iconType: "lucide",
      iconValue: "sparkles",
      type: hasGen ? "text_to_image" : "image_to_image",
      category: hasEdit && !hasGen ? "image_editing" : "general",
      isFeatured: false,
      featuredRank: null,
      isNew: false,
      versionLabel: def.shortLabel,
      webAppId: null,
      executionStrategy: "media_job_async",
      executionCapability: executionCapabilities[0] ?? "image_generate",
      executionCapabilities,
      fields: buildDefaultFieldsForImageModel(descriptor),
    });
  }

  if (hasUpscale) {
    results.push({
      id: hasGen || hasEdit ? `${descriptor.id}#upscale` : descriptor.id,
      name: descriptor.label,
      description: `${def.shortLabel} · ${descriptor.modelId}`,
      coverImage: null,
      coverMediaType: "image",
      iconType: "lucide",
      iconValue: "sparkles",
      type: "image_upscale",
      category: "image_editing",
      isFeatured: false,
      featuredRank: null,
      isNew: false,
      versionLabel: def.shortLabel,
      webAppId: null,
      executionStrategy: "media_job_async",
      executionCapability: "image_edit",
      executionCapabilities: ["image_edit"],
      fields: buildDefaultFieldsForImageModel({
        ...descriptor,
        capabilities: ["image_upscale"],
      }),
    });
  }

  if (hasRemoveBg) {
    results.push({
      id:
        hasGen || hasEdit || hasUpscale
          ? `${descriptor.id}#remove-bg`
          : descriptor.id,
      name: descriptor.label,
      description: `${def.shortLabel} · ${descriptor.modelId}`,
      coverImage: null,
      coverMediaType: "image",
      iconType: "lucide",
      iconValue: "sparkles",
      type: "background_removal",
      category: "image_editing",
      isFeatured: false,
      featuredRank: null,
      isNew: false,
      versionLabel: def.shortLabel,
      webAppId: null,
      executionStrategy: "media_job_async",
      executionCapability: "image_edit",
      executionCapabilities: ["image_edit"],
      fields: buildDefaultFieldsForImageModel({
        ...descriptor,
        capabilities: ["background_removal"],
      }),
    });
  }

  return results;
}

function toCanvasAIModelOption(
  descriptor: AIModelDescriptor
): CanvasAIModelOption | null {
  const hasText = descriptor.capabilities.includes("text");
  const hasVision = descriptor.capabilities.includes("vision");
  if (!hasText && !hasVision) {
    return null;
  }

  const def = getAIProviderDefinition(descriptor.providerId);
  const inputModalities: string[] = [];
  const supportedTaskKeys: string[] = [];

  if (hasText) {
    inputModalities.push("text");
    supportedTaskKeys.push("canvas_prompt_generate", "canvas_translate");
  }
  if (hasVision) {
    inputModalities.push("image");
    supportedTaskKeys.push("image_reverse_prompt");
  }

  return createCanvasAIModelOption({
    id: descriptor.id,
    modelKey: descriptor.id,
    displayName: descriptor.label,
    platformName: def.shortLabel,
    platformKey: def.id,
    accountName: def.shortLabel,
    inputModalities,
    outputModes: ["json", "text"],
    supportedTaskKeys,
    supportsStructuredJson: true,
  });
}

export function resolveCanvasActiveCatalog(
  serverStatuses: ProviderServerStatus[],
  settings: CanvasAISettings
): {
  configuredProviders: AIProviderId[];
  descriptors: AIModelDescriptor[];
  aiModels: CanvasAIModelOption[];
  models: FrontendModelConfig[];
} {
  const statusMap = new Map(
    serverStatuses.map((status) => [status.providerId, status])
  );

  const configuredProviders = AI_PROVIDER_DEFINITIONS.map((def) => def.id).filter(
    (providerId) => isProviderReady(providerId, statusMap.get(providerId), settings)
  );
  const configuredSet = new Set<AIProviderId>(configuredProviders);

  // Merge custom models first so user overrides take priority if same id.
  const mergedById = new Map<string, AIModelDescriptor>();
  for (const custom of settings.customModels) {
    if (!configuredSet.has(custom.providerId)) continue;
    const id = buildCanonicalModelId(custom.providerId, custom.modelId);
    mergedById.set(id, {
      id,
      providerId: custom.providerId,
      modelId: custom.modelId.trim(),
      label: custom.label.trim() || custom.modelId.trim(),
      capabilities: custom.capabilities,
      isCustom: true,
    });
  }

  for (const builtin of BUILTIN_AI_MODELS) {
    if (!configuredSet.has(builtin.providerId)) continue;
    if (!mergedById.has(builtin.id)) {
      mergedById.set(builtin.id, builtin);
    }
  }

  const descriptors = Array.from(mergedById.values());
  const aiModels = descriptors
    .map(toCanvasAIModelOption)
    .filter((item): item is CanvasAIModelOption => item !== null);
  const models = descriptors.flatMap(toFrontendImageModelConfigs);

  return {
    configuredProviders,
    descriptors,
    aiModels,
    models,
  };
}

export function stripCapabilityVariantSuffix(modelRef: string) {
  return modelRef.replace(/#(upscale|remove-bg)$/i, "");
}

export function getCapabilityLabel(capability: AIModelCapability) {
  switch (capability) {
    case "text":
      return "文本 / 提示词";
    case "vision":
      return "图生词 (视觉)";
    case "image_generate":
      return "文生图";
    case "image_edit":
      return "改图 / 编辑";
    case "image_upscale":
      return "高清放大";
    case "background_removal":
      return "智能抠图";
  }
}
