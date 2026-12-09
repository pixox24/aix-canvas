export const IMAGE_UPSCALE_PRESET_RESOLUTIONS = {
  "2K": 1920,
  "4K": 3840,
} as const;

export type ImageUpscalePreset = keyof typeof IMAGE_UPSCALE_PRESET_RESOLUTIONS;
export type ImageUpscaleResolutionMode = "preset" | "custom";

export const IMAGE_UPSCALE_DEFAULT_PRESET: ImageUpscalePreset = "2K";
export const IMAGE_UPSCALE_MAX_RESOLUTION = 4096;

export type ImageUpscaleResolutionInput = {
  mode: ImageUpscaleResolutionMode;
  preset: ImageUpscalePreset;
  customValue: string;
  sourceLongestSide?: number | null;
};

export type ImageUpscaleResolutionResult =
  | { ok: true; value: number }
  | { ok: false; message: string };

export function isImageUpscalePreset(value: string): value is ImageUpscalePreset {
  return value === "2K" || value === "4K";
}

function readInteger(value: string) {
  if (!/^\d+$/.test(value.trim())) {
    return null;
  }

  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function resolveImageUpscaleResolution(
  input: ImageUpscaleResolutionInput
): ImageUpscaleResolutionResult {
  if (input.mode !== "custom") {
    return {
      ok: true,
      value:
        IMAGE_UPSCALE_PRESET_RESOLUTIONS[input.preset] ??
        IMAGE_UPSCALE_PRESET_RESOLUTIONS[IMAGE_UPSCALE_DEFAULT_PRESET],
    };
  }

  const value = readInteger(input.customValue);
  if (value === null) {
    return {
      ok: false,
      message: "Custom resolution must be a whole number.",
    };
  }

  const sourceLongestSide =
    typeof input.sourceLongestSide === "number" &&
    Number.isFinite(input.sourceLongestSide) &&
    input.sourceLongestSide > 0
      ? Math.ceil(input.sourceLongestSide)
      : null;

  if (sourceLongestSide !== null && value < sourceLongestSide) {
    return {
      ok: false,
      message: `Custom resolution must be at least ${sourceLongestSide}px, the source image's longest side.`,
    };
  }

  if (value > IMAGE_UPSCALE_MAX_RESOLUTION) {
    return {
      ok: false,
      message: `Custom resolution must be less than or equal to ${IMAGE_UPSCALE_MAX_RESOLUTION}px.`,
    };
  }

  return { ok: true, value };
}

export function computeImageUpscaleScaleFactor(input: {
  mode: ImageUpscaleResolutionMode;
  preset: ImageUpscalePreset;
  targetResolution: number;
  sourceLongestSide?: number | null;
}): number {
  const presetFallback = input.preset === "4K" ? 4 : 2;
  const sourceLongest =
    typeof input.sourceLongestSide === "number" &&
    Number.isFinite(input.sourceLongestSide) &&
    input.sourceLongestSide > 0
      ? input.sourceLongestSide
      : null;

  if (sourceLongest !== null && input.targetResolution > sourceLongest) {
    const ratio = input.targetResolution / sourceLongest;
    const clamped = Math.min(8, Math.max(1, ratio));
    return Number(clamped.toFixed(2));
  }

  if (input.mode === "custom") {
    return input.targetResolution > 2560 ? 4 : 2;
  }

  return presetFallback;
}

function normalizedKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

export function looksLikeImageUpscaleResolutionField(input: {
  originalKey: string;
  label: string;
  fieldType: string;
}) {
  const key = normalizedKey(input.originalKey);
  const label = normalizedKey(input.label);

  return (
    input.fieldType === "number" ||
    input.fieldType === "slider" ||
    input.fieldType === "select"
  ) && (
    key.includes("intconstantvalue") ||
    key.includes("primitiveintvalue") ||
    key.includes("resolution") ||
    key.includes("size") ||
    key.includes("scale") ||
    key.includes("upscale") ||
    key.includes("factor") ||
    label.includes("resolution") ||
    label.includes("size") ||
    label.includes("scale") ||
    label.includes("upscale") ||
    label.includes("输出尺寸") ||
    label.includes("分辨率") ||
    label.includes("倍率")
  );
}
