export const DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION =
  "Describe the content in this picture...";

export const IMAGE_TO_PROMPT_INSTRUCTION_MAX_LENGTH = 5000;

export type ImageToPromptInstructionMode = "descriptive" | "custom";

export const IMAGE_TO_PROMPT_MISSING_IMAGE_MESSAGE =
  "Add an image or connect an upstream image output.";

export const IMAGE_TO_PROMPT_MISSING_MODEL_MESSAGE =
  "No compatible image understanding model is available.";

export function normalizeImageToPromptInstructionMode(
  value: unknown
): ImageToPromptInstructionMode {
  return value === "custom" ? "custom" : "descriptive";
}

export function normalizeImageToPromptCustomPrompt(
  value: unknown,
  maxLength = IMAGE_TO_PROMPT_INSTRUCTION_MAX_LENGTH
) {
  if (typeof value !== "string") {
    return "";
  }

  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new Error(`Instruction prompt is too long. Maximum length is ${maxLength}.`);
  }

  return normalized;
}

export function resolveImageToPromptInstruction({
  mode,
  customPrompt,
}: {
  mode: ImageToPromptInstructionMode;
  customPrompt?: string | null;
}) {
  if (mode !== "custom") {
    return DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION;
  }

  return normalizeImageToPromptCustomPrompt(customPrompt) ||
    DEFAULT_IMAGE_TO_PROMPT_INSTRUCTION;
}

export function getImageToPromptRunBlockReason({
  image,
  hasModel,
}: {
  image?: string | null;
  hasModel: boolean;
}) {
  if (typeof image !== "string" || image.trim().length === 0) {
    return IMAGE_TO_PROMPT_MISSING_IMAGE_MESSAGE;
  }

  if (!hasModel) {
    return IMAGE_TO_PROMPT_MISSING_MODEL_MESSAGE;
  }

  return null;
}
