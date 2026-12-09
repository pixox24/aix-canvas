export type CanvasAIModelOption = {
  id: string;
  modelKey: string;
  label: string;
  providerLabel: string;
  inputModalities?: string[];
  outputModes?: string[];
  supportedTaskKeys?: string[];
  supportsStructuredJson?: boolean;
};

export type CanvasAIModelSupportRecord = {
  status: string;
  accountStatus: string;
  platformStatus: string;
  inputModalitiesJson: string | null;
  outputModesJson: string | null;
  supportedTaskKeysJson: string | null;
  supportsStructuredJson: boolean;
};

export function parseCanvasAIStringArray(value: string | null) {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function modelSupportsCanvasImageReversePrompt(
  model: CanvasAIModelSupportRecord
) {
  if (
    model.status !== "active" ||
    model.accountStatus !== "active" ||
    model.platformStatus !== "active" ||
    !model.supportsStructuredJson
  ) {
    return false;
  }

  const inputModalities = parseCanvasAIStringArray(model.inputModalitiesJson);
  const outputModes = parseCanvasAIStringArray(model.outputModesJson);
  const supportedTaskKeys = parseCanvasAIStringArray(model.supportedTaskKeysJson);

  return (
    inputModalities.includes("image") &&
    outputModes.includes("json") &&
    (supportedTaskKeys.length === 0 ||
      supportedTaskKeys.includes("image_reverse_prompt"))
  );
}

export function modelSupportsCanvasPromptGenerate(
  model: CanvasAIModelSupportRecord
) {
  if (
    model.status !== "active" ||
    model.accountStatus !== "active" ||
    model.platformStatus !== "active" ||
    !model.supportsStructuredJson
  ) {
    return false;
  }

  const inputModalities = parseCanvasAIStringArray(model.inputModalitiesJson);
  const outputModes = parseCanvasAIStringArray(model.outputModesJson);
  const supportedTaskKeys = parseCanvasAIStringArray(model.supportedTaskKeysJson);

  return (
    inputModalities.includes("text") &&
    outputModes.includes("json") &&
    (supportedTaskKeys.length === 0 ||
      supportedTaskKeys.includes("canvas_prompt_generate"))
  );
}

export function modelOptionSupportsCanvasPromptGenerate(
  model: CanvasAIModelOption
) {
  return (
    model.supportsStructuredJson === true &&
    (model.inputModalities ?? []).includes("text") &&
    (model.outputModes ?? []).includes("json") &&
    ((model.supportedTaskKeys ?? []).length === 0 ||
      (model.supportedTaskKeys ?? []).includes("canvas_prompt_generate"))
  );
}

export function modelOptionSupportsCanvasTranslate(
  model: CanvasAIModelOption
) {
  return (
    (model.inputModalities ?? []).includes("text") &&
    ((model.supportedTaskKeys ?? []).length === 0 ||
      (model.supportedTaskKeys ?? []).includes("canvas_translate"))
  );
}

export function modelOptionSupportsCanvasImageReversePrompt(
  model: CanvasAIModelOption
) {
  return (
    model.supportsStructuredJson === true &&
    (model.inputModalities ?? []).includes("image") &&
    (model.outputModes ?? []).includes("json") &&
    ((model.supportedTaskKeys ?? []).length === 0 ||
      (model.supportedTaskKeys ?? []).includes("image_reverse_prompt"))
  );
}

export function createCanvasAIModelOption(model: {
  id: string;
  modelKey: string;
  displayName: string | null;
  platformName: string;
  platformKey: string;
  accountName: string;
  inputModalities?: string[];
  outputModes?: string[];
  supportedTaskKeys?: string[];
  supportsStructuredJson?: boolean;
}): CanvasAIModelOption {
  return {
    id: model.id,
    modelKey: model.modelKey,
    label: model.displayName?.trim() || model.modelKey,
    providerLabel: model.platformName || model.platformKey,
    inputModalities: model.inputModalities,
    outputModes: model.outputModes,
    supportedTaskKeys: model.supportedTaskKeys,
    supportsStructuredJson: model.supportsStructuredJson,
  };
}
