import type { CanvasRatioId } from "@/lib/canvas-space/canvas-ratios";
import { normalizeCanvasRatio } from "@/lib/canvas-space/canvas-ratios";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";

export const IMAGE_GENERATOR_COUNT_LIMITS = {
  min: 1,
  max: 4,
} as const;

export type CanvasImageGeneratorNodeData = {
  type?: "image";
  sourceMode?: "generate";
  label?: string;
  prompt?: string;
  image?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  modelId?: string;
  ratio?: CanvasRatioId;
  generationCount?: number;
  fieldValues?: Record<string, string>;
  errorMessage?: string | null;
  width?: number | null;
  height?: number | null;
  isFrozen?: boolean;
  frozenOutput?: string | null;
  frozenOutputKind?: "image" | "text" | null;
};

export type NormalizedImageGeneratorNodeData = Required<
  Omit<CanvasImageGeneratorNodeData, "modelId" | "type" | "sourceMode">
> & {
  type: "image";
  sourceMode: "generate";
  modelId?: string;
};

export const DEFAULT_IMAGE_GENERATOR_NODE_DATA: NormalizedImageGeneratorNodeData =
  {
    type: "image",
    sourceMode: "generate",
    label: "Image",
    prompt: "",
    image: null,
    imageAsset: null,
    modelId: undefined,
    ratio: "1:1",
    generationCount: 1,
    fieldValues: {},
    errorMessage: null,
    width: null,
    height: null,
    isFrozen: false,
    frozenOutput: null,
    frozenOutputKind: null,
  };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeNullableString(value: unknown) {
  return typeof value === "string" || value === null ? value : null;
}

function normalizeNullableNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function clampImageGeneratorCount(value: unknown): number {
  const raw =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim().length > 0
        ? Number(value)
        : Number.NaN;
  const next = Number.isFinite(raw)
    ? Math.round(raw)
    : IMAGE_GENERATOR_COUNT_LIMITS.min;

  return Math.min(
    IMAGE_GENERATOR_COUNT_LIMITS.max,
    Math.max(IMAGE_GENERATOR_COUNT_LIMITS.min, next)
  );
}

function normalizeFieldValues(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
}

export function normalizeImageGeneratorNodeData(
  data: unknown
): NormalizedImageGeneratorNodeData {
  if (!isRecord(data)) {
    return { ...DEFAULT_IMAGE_GENERATOR_NODE_DATA, fieldValues: {} };
  }

  return {
    type: "image",
    sourceMode: "generate",
    label:
      typeof data.label === "string" && data.label.trim().length > 0
        ? data.label
        : DEFAULT_IMAGE_GENERATOR_NODE_DATA.label,
    prompt:
      typeof data.prompt === "string"
        ? data.prompt
        : DEFAULT_IMAGE_GENERATOR_NODE_DATA.prompt,
    image: normalizeNullableString(data.image),
    imageAsset: isRecord(data.imageAsset)
      ? (data.imageAsset as CanvasImageAssetRef)
      : null,
    modelId:
      typeof data.modelId === "string" && data.modelId.trim().length > 0
        ? data.modelId
        : undefined,
    ratio: normalizeCanvasRatio(data.ratio),
    generationCount: clampImageGeneratorCount(data.generationCount),
    fieldValues: normalizeFieldValues(data.fieldValues),
    errorMessage:
      typeof data.errorMessage === "string" || data.errorMessage === null
        ? data.errorMessage
        : null,
    width: normalizeNullableNumber(data.width),
    height: normalizeNullableNumber(data.height),
    isFrozen: data.isFrozen === true,
    frozenOutput:
      typeof data.frozenOutput === "string" || data.frozenOutput === null
        ? data.frozenOutput
        : null,
    frozenOutputKind:
      data.frozenOutputKind === "image" ||
      data.frozenOutputKind === "text" ||
      data.frozenOutputKind === null
        ? data.frozenOutputKind
        : null,
  };
}

export function buildImageGeneratorDataPatch(
  patch: Partial<CanvasImageGeneratorNodeData>
): Partial<CanvasImageGeneratorNodeData> {
  const cleaned: Partial<CanvasImageGeneratorNodeData> = {};

  for (const key of Object.keys(patch) as (keyof CanvasImageGeneratorNodeData)[]) {
    const value = patch[key];
    if (value === undefined) {
      continue;
    }

    if (key === "generationCount") {
      cleaned.generationCount = clampImageGeneratorCount(value);
      continue;
    }

    if (key === "ratio") {
      cleaned.ratio = normalizeCanvasRatio(value);
      continue;
    }

    if (key === "fieldValues") {
      cleaned.fieldValues = normalizeFieldValues(value);
      continue;
    }

    (cleaned as Record<string, unknown>)[key] = value;
  }

  return cleaned;
}
