import { generateImage } from "ai";
import { stripCapabilityVariantSuffix } from "@/lib/ai/catalog";
import {
  resolveServerImageInput,
  type DecodedImageInput,
} from "@/lib/ai/media-input";
import {
  resolveDynamicImageModel,
  resolveProviderCredentials,
} from "@/lib/ai/registry";
import { createSafeOutboundFetch } from "@/lib/ai/ssrf-guard";
import {
  parseCanonicalModelId,
  type AIProviderId,
  type CanvasImageTaskType,
  type ProviderRequestOverride,
} from "@/lib/ai/types";
import {
  CANVAS_RATIO_DIMENSIONS,
  isCanvasRatioId,
} from "@/lib/canvas-space/canvas-ratios";

export type ExecuteCanvasImageInput = {
  task: CanvasImageTaskType;
  modelRef: string;
  prompt?: string;
  aspectRatio?: string;
  sourceImages?: string[];
  fieldValues?: Record<string, string>;
  override?: ProviderRequestOverride | null;
  abortSignal?: AbortSignal;
};

export type ExecuteCanvasImageResult = {
  imageDataUrl: string;
  mediaType: string;
  providerId: AIProviderId;
  modelId: string;
};

const PINNED_REPLICATE_COMMUNITY_MODELS: Record<string, string> = {
  "nightmareai/real-esrgan":
    "nightmareai/real-esrgan:42fed1c4974146d4d2414e2be2c5277c7fcf05fcc3a73abf41610695738c1d7b",
  "lucataco/remove-bg":
    "lucataco/remove-bg:95fcc2a26d3899cd6cbb692160333e3ae31321cc5ffeebaeeb6da1342674e2d3",
};

function normalizeAspectRatio(
  value: string | undefined
): `${number}:${number}` | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+:\d+$/.test(trimmed)) {
    const [w, h] = trimmed.split(":").map(Number);
    if (w > 0 && h > 0) {
      return `${w}:${h}`;
    }
  }
  return undefined;
}

export function readRasterImageDimensions(
  bytes?: Uint8Array | null
): { width: number; height: number } | null {
  if (!bytes || bytes.byteLength < 24) {
    return null;
  }

  // PNG IHDR (bytes 16..23)
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  // GIF header (bytes 6..9 little-endian)
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint16(6, true);
    const height = view.getUint16(8, true);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  // WebP RIFF
  if (
    bytes.byteLength >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const chunk = String.fromCharCode(
      bytes[12]!,
      bytes[13]!,
      bytes[14]!,
      bytes[15]!
    );
    if (chunk === "VP8X") {
      const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
      const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }
  }

  // JPEG SOF0/SOF1/SOF2
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < bytes.byteLength) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1]!;
      if (marker === 0xff) {
        offset += 1;
        continue;
      }
      if (
        marker === 0xc0 ||
        marker === 0xc1 ||
        marker === 0xc2 ||
        marker === 0xc3
      ) {
        const height = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
        const width = (bytes[offset + 7]! << 8) | bytes[offset + 8]!;
        return width > 0 && height > 0 ? { width, height } : null;
      }
      if (offset + 3 >= bytes.byteLength) {
        break;
      }
      const segmentLength = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
      if (segmentLength < 2) {
        break;
      }
      offset += 2 + segmentLength;
    }
  }

  return null;
}

export function parseUpscaleScaleFactor(
  fieldValues?: Record<string, string>,
  sourceImageBytes?: Uint8Array | null
): number {
  let pixelTarget: number | null = null;

  if (fieldValues) {
    for (const [key, rawValue] of Object.entries(fieldValues)) {
      if (!/scale|factor|upscale|倍率/i.test(key)) continue;
      const match = /(\d+(?:\.\d+)?)/.exec(rawValue);
      if (!match) continue;
      const parsed = Number(match[1]);
      if (!Number.isFinite(parsed) || parsed <= 0) continue;
      if (parsed <= 8) {
        return parsed;
      }
      if (parsed >= 64) {
        pixelTarget = parsed;
      }
    }

    if (pixelTarget === null) {
      for (const [key, rawValue] of Object.entries(fieldValues)) {
        if (!/resolution|size|intconstant|primitiveint|尺寸|分辨率/i.test(key)) {
          continue;
        }
        const match = /(\d+(?:\.\d+)?)/.exec(rawValue);
        if (!match) continue;
        const parsed = Number(match[1]);
        if (Number.isFinite(parsed) && parsed >= 64) {
          pixelTarget = parsed;
          break;
        }
      }
    }
  }

  if (pixelTarget !== null) {
    const dims = readRasterImageDimensions(sourceImageBytes);
    const longestSide = dims ? Math.max(dims.width, dims.height) : 0;
    if (longestSide > 0 && pixelTarget > longestSide) {
      return Number(Math.min(8, Math.max(1, pixelTarget / longestSide)).toFixed(2));
    }
    return pixelTarget > 2560 ? 4 : 2;
  }

  return 2;
}

export function normalizeEffectiveImageModelTarget(input: {
  providerId: AIProviderId;
  modelId: string;
  sourceCount: number;
}): {
  effectiveModelId: string;
  useFalMultipleImages: boolean;
  useReplicateKontextInputImage: boolean;
} {
  const trimmedModelId = input.modelId.trim();

  if (input.providerId === "google") {
    if (trimmedModelId === "imagen-3.0-generate-002") {
      return {
        effectiveModelId: "gemini-2.5-flash-image",
        useFalMultipleImages: false,
        useReplicateKontextInputImage: false,
      };
    }

    if (!trimmedModelId.startsWith("gemini-")) {
      throw new Error(
        `当前 Google Gemini SDK 仅支持 gemini-* 系列图像模型（如 gemini-2.5-flash-image 或 gemini-3-pro-image-preview），不支持 "${trimmedModelId}"。`
      );
    }

    return {
      effectiveModelId: trimmedModelId,
      useFalMultipleImages: false,
      useReplicateKontextInputImage: false,
    };
  }

  if (input.providerId === "fal") {
    let effectiveModelId = trimmedModelId;
    if (input.sourceCount > 1) {
      if (effectiveModelId === "fal-ai/flux-pro/kontext") {
        effectiveModelId = "fal-ai/flux-pro/kontext/multi";
      } else if (effectiveModelId === "fal-ai/flux-pro/kontext/max") {
        effectiveModelId = "fal-ai/flux-pro/kontext/max/multi";
      }
    }

    const useFalMultipleImages =
      input.sourceCount > 1 ||
      (input.sourceCount > 0 &&
        (/\/multi$/i.test(effectiveModelId) ||
          /\/flux-2\/edit$/i.test(effectiveModelId)));

    return {
      effectiveModelId,
      useFalMultipleImages,
      useReplicateKontextInputImage: false,
    };
  }

  if (input.providerId === "replicate") {
    const pinnedModelId =
      PINNED_REPLICATE_COMMUNITY_MODELS[trimmedModelId] ?? trimmedModelId;
    const baseName = pinnedModelId.split(":")[0] ?? pinnedModelId;
    const useReplicateKontextInputImage =
      input.sourceCount > 0 && /flux-kontext/i.test(baseName);

    return {
      effectiveModelId: pinnedModelId,
      useFalMultipleImages: false,
      useReplicateKontextInputImage,
    };
  }

  return {
    effectiveModelId: trimmedModelId,
    useFalMultipleImages: false,
    useReplicateKontextInputImage: false,
  };
}

export function resolveImageGenerationSizing(input: {
  providerId: AIProviderId;
  modelId: string;
  aspectRatio?: string;
  task: CanvasImageTaskType;
}): {
  aspectRatio?: `${number}:${number}`;
  size?: `${number}x${number}`;
} {
  if (
    input.task === "image_upscale" ||
    input.task === "background_removal" ||
    !input.aspectRatio
  ) {
    return {};
  }

  const normalizedRatio = normalizeAspectRatio(input.aspectRatio);
  if (!normalizedRatio) {
    return {};
  }

  const [w, h] = normalizedRatio.split(":").map(Number) as [number, number];
  const isOpenAIStyleSizingModel =
    input.providerId === "openai" ||
    (input.providerId === "openai-compatible" &&
      /^(?:openai\/)?(?:dall-e|gpt-image)/i.test(input.modelId));

  if (isOpenAIStyleSizingModel) {
    if (/dall-e-2/i.test(input.modelId)) {
      return { size: "1024x1024" };
    }
    if (/dall-e-3/i.test(input.modelId)) {
      return {
        size:
          w === h ? "1024x1024" : w > h ? "1792x1024" : "1024x1792",
      };
    }
    return {
      size: w === h ? "1024x1024" : w > h ? "1536x1024" : "1024x1536",
    };
  }

  if (input.providerId === "openai-compatible") {
    if (isCanvasRatioId(normalizedRatio)) {
      const dims = CANVAS_RATIO_DIMENSIONS[normalizedRatio];
      return { size: `${dims.width}x${dims.height}` };
    }
    const ratio = w / h;
    const rawWidth = Math.sqrt(1024 * 1024 * ratio);
    const width = Math.max(256, Math.round(rawWidth / 64) * 64);
    const height = Math.max(256, Math.round(width / ratio / 64) * 64);
    return { size: `${width}x${height}` };
  }

  if (input.providerId === "google" || input.providerId === "replicate") {
    if (normalizedRatio === "1:2") {
      return { aspectRatio: "9:16" };
    }
    if (normalizedRatio === "2:1") {
      return {
        aspectRatio: input.providerId === "replicate" ? "21:9" : "16:9",
      };
    }
  }

  return { aspectRatio: normalizedRatio };
}

function encodeResolvedImageToDataUri(image: DecodedImageInput): string {
  const base64 = Buffer.from(
    image.bytes.buffer,
    image.bytes.byteOffset,
    image.bytes.byteLength
  ).toString("base64");
  return `data:${image.mediaType || "image/png"};base64,${base64}`;
}

async function resolveReplicateLatestVersionModelId(
  modelId: string,
  override?: ProviderRequestOverride | null,
  abortSignal?: AbortSignal
): Promise<string | null> {
  if (modelId.includes(":")) {
    return null;
  }

  const slashIndex = modelId.indexOf("/");
  if (slashIndex <= 0 || slashIndex >= modelId.length - 1) {
    return null;
  }

  const credentials = await resolveProviderCredentials("replicate", override);
  const effectiveBase = (
    credentials.baseUrl || "https://api.replicate.com/v1"
  ).replace(/\/+$/, "");
  const safeFetch = createSafeOutboundFetch();
  const response = await safeFetch(`${effectiveBase}/models/${modelId}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${credentials.apiKey}`,
      Accept: "application/json",
    },
    redirect: "error",
    signal: abortSignal,
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json().catch(() => null)) as {
    latest_version?: { id?: string };
  } | null;
  const versionId = payload?.latest_version?.id?.trim();
  return versionId ? `${modelId}:${versionId}` : null;
}

function isReplicateUnversionedNotFoundError(error: unknown): boolean {
  const statusCode =
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof (error as { statusCode?: unknown }).statusCode === "number"
      ? (error as { statusCode: number }).statusCode
      : null;
  if (statusCode === 404) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /404|not found|does not exist/i.test(message);
}

export async function executeCanvasImageTask(
  input: ExecuteCanvasImageInput
): Promise<ExecuteCanvasImageResult> {
  const cleanedRef = stripCapabilityVariantSuffix(input.modelRef);
  const parsedModel = parseCanonicalModelId(cleanedRef);
  if (!parsedModel) {
    throw new Error(
      "尚未选择有效的图像模型。请点击右上角「AI 设置」配置图像 Provider（如 OpenAI、Gemini、Fal、Replicate 或兼容中转）。"
    );
  }

  const { providerId, modelId } = parsedModel;
  const trimmedPrompt = input.prompt?.trim() ?? "";
  const sourceList = (input.sourceImages ?? [])
    .map((item) => item.trim())
    .filter(Boolean);

  const resolvedImages: DecodedImageInput[] =
    sourceList.length > 0
      ? await Promise.all(
          sourceList.map((src) =>
            resolveServerImageInput(src, input.abortSignal)
          )
        )
      : [];
  const decodedImages = resolvedImages.map((item) => item.bytes);

  if (
    (input.task === "image_edit" ||
      input.task === "image_upscale" ||
      input.task === "background_removal") &&
    decodedImages.length === 0
  ) {
    throw new Error("当前任务需要至少一张输入图片。");
  }

  if (input.task === "image_generate" && !trimmedPrompt) {
    throw new Error("请输入提示词后再生成图片。");
  }

  const target = normalizeEffectiveImageModelTarget({
    providerId,
    modelId,
    sourceCount: decodedImages.length,
  });

  const sizing = resolveImageGenerationSizing({
    providerId,
    modelId: target.effectiveModelId,
    aspectRatio: input.aspectRatio,
    task: input.task,
  });

  const scaleFactor =
    input.task === "image_upscale"
      ? parseUpscaleScaleFactor(input.fieldValues, decodedImages[0])
      : null;

  const rawSeed = input.fieldValues?.seed?.trim();
  const parsedSeed =
    rawSeed && /^\d+$/.test(rawSeed)
      ? Math.min(2_147_483_647, Number.parseInt(rawSeed, 10))
      : undefined;
  const negativePrompt = input.fieldValues?.negative_prompt?.trim() || "";
  const qualityChoice = input.fieldValues?.quality?.trim() || "";

  const providerOptions: Record<
    string,
    Record<string, string | number | boolean>
  > = {};

  if (providerId === "fal") {
    const falOpts: Record<string, string | number | boolean> = {};
    if (scaleFactor !== null) {
      falOpts.upscale_factor = scaleFactor;
    }
    if (target.useFalMultipleImages) {
      falOpts.useMultipleImages = true;
    }
    if (negativePrompt) {
      falOpts.negative_prompt = negativePrompt;
    }
    if (Object.keys(falOpts).length > 0) {
      providerOptions.fal = falOpts;
    }
  } else if (providerId === "replicate") {
    const replicateOpts: Record<string, string | number | boolean> = {};
    if (scaleFactor !== null) {
      replicateOpts.scale = scaleFactor;
    }
    if (target.useReplicateKontextInputImage && resolvedImages[0]) {
      replicateOpts.input_image = encodeResolvedImageToDataUri(
        resolvedImages[0]
      );
    }
    if (negativePrompt) {
      replicateOpts.negative_prompt = negativePrompt;
    }
    if (Object.keys(replicateOpts).length > 0) {
      providerOptions.replicate = replicateOpts;
    }
  } else if (providerId === "openai" && qualityChoice && qualityChoice !== "auto") {
    providerOptions.openai = {
      quality: qualityChoice === "high" ? "high" : "medium",
    };
  }

  const effectivePromptText =
    negativePrompt && providerId !== "fal" && providerId !== "replicate"
      ? trimmedPrompt
        ? `${trimmedPrompt}\n\nAvoid: ${negativePrompt}`
        : trimmedPrompt
      : trimmedPrompt;

  const generatePrompt = target.useReplicateKontextInputImage
    ? effectivePromptText
    : decodedImages.length > 0
      ? {
          images: decodedImages,
          ...(effectivePromptText ? { text: effectivePromptText } : {}),
        }
      : effectivePromptText;

  const invokeGenerate = async (targetModelId: string) => {
    const model = await resolveDynamicImageModel(
      providerId,
      targetModelId,
      input.override
    );
    return generateImage({
      model,
      prompt: generatePrompt,
      ...(parsedSeed !== undefined ? { seed: parsedSeed } : {}),
      ...(sizing.aspectRatio ? { aspectRatio: sizing.aspectRatio } : {}),
      ...(sizing.size ? { size: sizing.size } : {}),
      ...(Object.keys(providerOptions).length > 0 ? { providerOptions } : {}),
      abortSignal: input.abortSignal,
    });
  };

  let finalModelId = target.effectiveModelId;
  let result;
  try {
    result = await invokeGenerate(finalModelId);
  } catch (error) {
    if (
      providerId === "replicate" &&
      !finalModelId.includes(":") &&
      !input.abortSignal?.aborted &&
      isReplicateUnversionedNotFoundError(error)
    ) {
      const versionedModelId = await resolveReplicateLatestVersionModelId(
        finalModelId,
        input.override,
        input.abortSignal
      ).catch(() => null);
      if (versionedModelId) {
        finalModelId = versionedModelId;
        result = await invokeGenerate(finalModelId);
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }

  const generated = result.image;
  if (!generated?.base64) {
    throw new Error("图像模型未返回有效图片数据。");
  }

  const mediaType = generated.mediaType || "image/png";
  return {
    imageDataUrl: `data:${mediaType};base64,${generated.base64}`,
    mediaType,
    providerId,
    modelId: finalModelId,
  };
}
