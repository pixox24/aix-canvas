"use client";

import type {
  CanvasImageRunInput,
  CanvasImageToPromptInput,
  CanvasPromptGenerateInput,
  CanvasRunResult,
  CanvasTranslateInput,
} from "@/components/canvas-space/runtime/types";
import { stripCapabilityVariantSuffix } from "@/lib/ai/catalog";
import {
  getCachedCanvasAISettings,
  getProviderOverrideForModel,
  loadCanvasAISettings,
} from "@/lib/ai/settings-store";
import type { CanvasImageTaskType } from "@/lib/ai/types";
import {
  modelOptionSupportsCanvasImageReversePrompt,
  modelOptionSupportsCanvasPromptGenerate,
  modelOptionSupportsCanvasTranslate,
  type CanvasAIModelOption,
} from "@/lib/canvas-space/ai-model-options";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import {
  blobToDataUrl,
  getMediaBlobRecord,
  saveMediaDataUrl,
} from "@/lib/local-store/media-store";
import { parseIdbMediaUri } from "@/lib/local-store/types";

let activeClientAIModels: readonly CanvasAIModelOption[] = [];

export function setActiveClientAIModels(
  models: readonly CanvasAIModelOption[]
): void {
  activeClientAIModels = models;
}

async function readApiJson<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as
    | (T & {
        error?: string | { message?: string };
      })
    | null;

  if (!response.ok || !payload) {
    const error =
      typeof payload?.error === "string"
        ? payload.error
        : typeof payload?.error?.message === "string"
          ? payload.error.message
          : null;
    throw new Error(
      error ?? `AI 接口请求失败（HTTP ${response.status}）。`
    );
  }

  return payload;
}

/**
 * Converts browser-only `idb://media/<id>` or `blob:` URLs into `data:image/...;base64,...`
 * before posting to Next.js API routes. Remote `https://` URLs pass through unchanged.
 */
async function prepareClientImageForApi(source: string): Promise<string> {
  const trimmed = source.trim();
  if (!trimmed) {
    throw new Error("缺少输入图片。");
  }

  if (trimmed.toLowerCase().startsWith("data:image/")) {
    return trimmed;
  }

  const parsedIdb = parseIdbMediaUri(trimmed);
  if (parsedIdb) {
    const record = await getMediaBlobRecord(parsedIdb.mediaId);
    if (!record?.blob) {
      throw new Error("未在本地 IndexedDB 中找到该输入图片。");
    }
    return blobToDataUrl(record.blob);
  }

  const managed = localBlobManager.lookupManagedObjectUrl(trimmed);
  if (managed) {
    const record = await getMediaBlobRecord(managed.mediaId);
    if (record?.blob) {
      return blobToDataUrl(record.blob);
    }
  }

  if (trimmed.toLowerCase().startsWith("blob:")) {
    const response = await fetch(trimmed);
    if (!response.ok) {
      throw new Error("无法读取本地浏览器图片数据。");
    }
    const blob = await response.blob();
    return blobToDataUrl(blob);
  }

  return trimmed;
}

async function getLatestAISettings() {
  const cached = getCachedCanvasAISettings();
  if (
    Object.keys(cached.providers).length > 0 ||
    cached.customModels.length > 0
  ) {
    return cached;
  }
  return loadCanvasAISettings();
}

function inferImageTask(input: CanvasImageRunInput): CanvasImageTaskType {
  if (
    input.model.type === "image_upscale" ||
    input.model.type === "image_upscale_restore"
  ) {
    return "image_upscale";
  }
  if (input.model.type === "background_removal") {
    return "background_removal";
  }
  return input.capability;
}

function inferClientCompatibleDefaultModel(
  baseUrl: string | undefined,
  task: "prompt_generate" | "translate" | "image_to_prompt"
) {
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

function pickDefaultClientTextModelRef(
  task: "prompt_generate" | "translate" | "image_to_prompt",
  preferredKey?: string | null
) {
  if (preferredKey?.trim()) {
    return preferredKey.trim();
  }

  const settings = getCachedCanvasAISettings();
  if (task === "image_to_prompt" && settings.defaultVisionModelId) {
    return settings.defaultVisionModelId;
  }
  if (settings.defaultTextModelId) {
    return settings.defaultTextModelId;
  }

  if (activeClientAIModels.length > 0) {
    const matchingActiveModel = activeClientAIModels.find((option) =>
      task === "image_to_prompt"
        ? modelOptionSupportsCanvasImageReversePrompt(option)
        : task === "translate"
          ? modelOptionSupportsCanvasTranslate(option)
          : modelOptionSupportsCanvasPromptGenerate(option)
    );
    if (matchingActiveModel?.modelKey) {
      return matchingActiveModel.modelKey;
    }
  }

  // Prefer the first BYOK-configured text-capable provider if present.
  const textProviders = [
    ["openai", "gpt-4o-mini"],
    ["google", "gemini-2.5-flash"],
    ["anthropic", "claude-sonnet-4-5"],
    ["openai-compatible", "gpt-4o-mini"],
  ] as const;

  for (const [providerId, defaultModel] of textProviders) {
    const byok = settings.providers[providerId];
    if (byok?.enabled !== false && byok?.apiKey) {
      if (providerId === "openai-compatible" && !byok.baseUrl) {
        continue;
      }
      const customForProvider = settings.customModels.find(
        (m) =>
          m.providerId === providerId &&
          m.capabilities.includes(task === "image_to_prompt" ? "vision" : "text")
      );
      if (customForProvider) {
        return customForProvider.id;
      }
      const resolvedDefault =
        providerId === "openai-compatible"
          ? inferClientCompatibleDefaultModel(byok.baseUrl, task)
          : defaultModel;
      return `${providerId}:${resolvedDefault}`;
    }
  }

  return null;
}

async function compositeBackgroundColorIfNeeded(
  imageDataUrl: string,
  fieldValues?: Record<string, string>
): Promise<string> {
  if (
    typeof document === "undefined" ||
    fieldValues?.background !== "Color"
  ) {
    return imageDataUrl;
  }

  const fillColor = fieldValues.background_color?.trim() || "#00d37a";
  if (!/^#[0-9a-f]{3,8}$/i.test(fillColor)) {
    return imageDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (width <= 0 || height <= 0) {
        resolve(imageDataUrl);
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(imageDataUrl);
        return;
      }
      ctx.fillStyle = fillColor;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const composited = canvas.toDataURL("image/png");
      canvas.width = 0;
      canvas.height = 0;
      resolve(composited);
    };
    img.onerror = () => resolve(imageDataUrl);
    img.src = imageDataUrl;
  });
}

export async function runCanvasImageModel(
  input: CanvasImageRunInput
): Promise<CanvasRunResult> {
  const settings = await getLatestAISettings();
  const task = inferImageTask(input);
  const canonicalRef = stripCapabilityVariantSuffix(input.model.id);
  const { override } = getProviderOverrideForModel(settings, canonicalRef);

  const rawSources =
    input.sourceImages && input.sourceImages.length > 0
      ? input.sourceImages
      : input.sourceImage
        ? [input.sourceImage]
        : [];

  const preparedSources = await Promise.all(
    rawSources
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => prepareClientImageForApi(item))
  );

  const payload = await readApiJson<{
    success: boolean;
    error?: string;
    data?: {
      imageDataUrl: string;
      mediaType: string;
      providerId: string;
      modelId: string;
    };
  }>(
    await fetch("/api/ai/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task,
        modelRef: canonicalRef,
        prompt: input.prompt,
        aspectRatio: input.ratio,
        sourceImages: preparedSources,
        fieldValues: input.fieldValues,
        ...(override ? { override } : {}),
      }),
      signal: input.signal,
    })
  );

  if (!payload.success || !payload.data?.imageDataUrl) {
    throw new Error(payload.error ?? "图像模型未返回有效图片。");
  }

  const finalImageDataUrl =
    task === "background_removal"
      ? await compositeBackgroundColorIfNeeded(
          payload.data.imageDataUrl,
          input.fieldValues
        )
      : payload.data.imageDataUrl;

  // Persist immediately into IndexedDB `media_blobs` so generated images never expire
  // and immediately appear in the Local Material Library.
  const saved = await saveMediaDataUrl({
    dataUrl: finalImageDataUrl,
    fileName: `${input.model.name}-${Date.now()}.png`,
    source: "generated",
    prompt: input.prompt?.trim() || null,
    modelName: input.model.name,
  });

  return {
    kind: "image",
    imageUrl: saved.imageUrl,
    thumbnailUrl: saved.thumbnailUrl,
    generationId: null,
    imageAsset: saved.imageAsset,
  };
}

async function readTextApiResponse(
  response: Response,
  fallbackError: string,
  onDelta?: (accumulatedText: string) => void
): Promise<string> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";

  if (response.ok && contentType.includes("application/x-ndjson") && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalText = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex = buffer.indexOf("\n");
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        if (line) {
          const event = JSON.parse(line) as {
            type?: string;
            text?: string;
            error?: string;
          };
          if (event.type === "error") {
            throw new Error(event.error || fallbackError);
          }
          if (event.type === "delta" && typeof event.text === "string") {
            finalText = event.text;
            onDelta?.(event.text);
          }
          if (event.type === "done" && typeof event.text === "string") {
            finalText = event.text;
            onDelta?.(event.text);
          }
        }
        newlineIndex = buffer.indexOf("\n");
      }
    }

    const trailing = buffer.trim();
    if (trailing) {
      const event = JSON.parse(trailing) as {
        type?: string;
        text?: string;
        error?: string;
      };
      if (event.type === "error") {
        throw new Error(event.error || fallbackError);
      }
      if (typeof event.text === "string") {
        finalText = event.text;
        onDelta?.(event.text);
      }
    }

    if (!finalText.trim()) {
      throw new Error(fallbackError);
    }
    return finalText.trim();
  }

  const payload = await readApiJson<{
    success: boolean;
    error?: string;
    data?: { text: string };
  }>(response);

  if (!payload.success || !payload.data?.text) {
    throw new Error(payload.error ?? fallbackError);
  }

  onDelta?.(payload.data.text);
  return payload.data.text;
}

export async function runCanvasPromptGenerate(
  input: CanvasPromptGenerateInput
): Promise<CanvasRunResult> {
  const settings = await getLatestAISettings();
  const modelRef = pickDefaultClientTextModelRef(
    "prompt_generate",
    input.modelKey
  );
  const { override, providerId } = getProviderOverrideForModel(
    settings,
    modelRef
  );

  const response = await fetch("/api/ai/text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      task: "prompt_generate",
      modelRef,
      prompt: input.prompt,
      ...(input.onDelta ? { stream: true } : {}),
      ...(override ? { override } : {}),
      ...(providerId ? { overrideProviderId: providerId } : {}),
    }),
    signal: input.signal,
  });

  const text = await readTextApiResponse(
    response,
    "提示词生成失败。",
    input.onDelta
  );

  return { kind: "text", text };
}

export async function runCanvasTranslate(
  input: CanvasTranslateInput
): Promise<CanvasRunResult> {
  const settings = await getLatestAISettings();
  const modelRef = pickDefaultClientTextModelRef("translate", null);
  const { override, providerId } = getProviderOverrideForModel(
    settings,
    modelRef
  );

  const response = await fetch("/api/ai/text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      task: "translate",
      modelRef,
      text: input.text,
      ...(input.onDelta ? { stream: true } : {}),
      ...(override ? { override } : {}),
      ...(providerId ? { overrideProviderId: providerId } : {}),
    }),
    signal: input.signal,
  });

  const text = await readTextApiResponse(
    response,
    "文本翻译失败。",
    input.onDelta
  );

  return { kind: "text", text };
}

export async function runCanvasImageToPrompt(
  input: CanvasImageToPromptInput
): Promise<CanvasRunResult> {
  const settings = await getLatestAISettings();
  const modelRef = pickDefaultClientTextModelRef(
    "image_to_prompt",
    input.modelKey
  );
  const { override, providerId } = getProviderOverrideForModel(
    settings,
    modelRef
  );
  const preparedImage = await prepareClientImageForApi(input.image);

  const response = await fetch("/api/ai/text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      task: "image_to_prompt",
      modelRef,
      image: preparedImage,
      instructionPrompt: input.instructionPrompt,
      ...(input.onDelta ? { stream: true } : {}),
      ...(override ? { override } : {}),
      ...(providerId ? { overrideProviderId: providerId } : {}),
    }),
    signal: input.signal,
  });

  const text = await readTextApiResponse(
    response,
    "图生词失败。",
    input.onDelta
  );

  return { kind: "text", text };
}
