import type { FrontendModelConfig } from "@/lib/model-config";
import type { MediaCapability } from "@/lib/media/types";
import type { ModelTemplateType } from "@/lib/model-templates";

export type CanvasModelUseCase =
  | "image_generate"
  | "image_edit"
  | "image_upscale"
  | "background_removal";

export function modelSupportsCanvasCapability(
  model: Pick<
    FrontendModelConfig,
    | "category"
    | "executionCapability"
    | "executionCapabilities"
    | "executionStrategy"
    | "fields"
    | "type"
    | "webAppId"
  >,
  capability: MediaCapability
) {
  if (model.executionStrategy === "media_job_async") {
    if (
      Array.isArray(model.executionCapabilities) &&
      model.executionCapabilities.length > 0
    ) {
      return model.executionCapabilities.includes(capability);
    }
    return model.executionCapability === capability;
  }

  if (model.executionStrategy !== "legacy_generate" || model.webAppId === null) {
    return false;
  }

  const isEditLike = modelLooksImageEditLike(model);

  if (capability === "image_edit") {
    return isEditLike;
  }

  if (capability === "image_generate") {
    return !isEditLike;
  }

  return false;
}

export function filterCanvasModelsByCapability(
  models: FrontendModelConfig[],
  capability: MediaCapability
) {
  return models.filter((model) => modelSupportsCanvasCapability(model, capability));
}

export function getDefaultCanvasModelId(
  models: FrontendModelConfig[],
  capability: MediaCapability
) {
  return filterCanvasModelsByCapability(models, capability)[0]?.id ?? "";
}

export function modelSupportsCanvasUseCase(
  model: Pick<
    FrontendModelConfig,
    | "category"
    | "executionCapability"
    | "executionCapabilities"
    | "executionStrategy"
    | "fields"
    | "type"
    | "webAppId"
  >,
  useCase: CanvasModelUseCase
) {
  if (useCase === "image_upscale") {
    return (
      modelSupportsCanvasCapability(model, "image_edit") &&
      IMAGE_UPSCALE_MODEL_TYPES.has(model.type)
    );
  }

  if (useCase === "background_removal") {
    return (
      modelSupportsCanvasCapability(model, "image_edit") &&
      model.type === "background_removal"
    );
  }

  if (useCase === "image_edit") {
    return (
      modelSupportsCanvasCapability(model, "image_edit") &&
      !TOOL_ONLY_IMAGE_EDIT_MODEL_TYPES.has(model.type)
    );
  }

  return (
    modelSupportsCanvasCapability(model, "image_generate") &&
    !TOOL_ONLY_IMAGE_EDIT_MODEL_TYPES.has(model.type)
  );
}

export function filterCanvasModelsByUseCase(
  models: FrontendModelConfig[],
  useCase: CanvasModelUseCase
) {
  return models.filter((model) => modelSupportsCanvasUseCase(model, useCase));
}

export function getDefaultCanvasModelIdByUseCase(
  models: FrontendModelConfig[],
  useCase: CanvasModelUseCase
) {
  return filterCanvasModelsByUseCase(models, useCase)[0]?.id ?? "";
}

export function filterStudioWorkbenchModels(models: FrontendModelConfig[]) {
  return models.filter(
    (model) =>
      modelSupportsCanvasUseCase(model, "image_generate") ||
      modelSupportsCanvasUseCase(model, "image_edit")
  );
}

export function filterCanvasModelsByTemplateType(
  models: FrontendModelConfig[],
  templateType: ModelTemplateType
) {
  if (templateType === "image_upscale") {
    return filterCanvasModelsByUseCase(models, "image_upscale");
  }

  if (templateType === "background_removal") {
    return filterCanvasModelsByUseCase(models, "background_removal");
  }

  return models.filter(
    (model) =>
      model.type === templateType &&
      modelSupportsCanvasCapability(model, "image_edit")
  );
}

export function getDefaultCanvasModelIdByTemplateType(
  models: FrontendModelConfig[],
  templateType: ModelTemplateType
) {
  return filterCanvasModelsByTemplateType(models, templateType)[0]?.id ?? "";
}

const IMAGE_EDIT_MODEL_TYPES = new Set([
  "image_to_image",
  "multi_image_edit",
  "image_inpaint",
  "image_upscale_restore",
  "background_removal",
  "image_upscale",
]);

const IMAGE_UPSCALE_MODEL_TYPES = new Set([
  "image_upscale",
  "image_upscale_restore",
]);

const TOOL_ONLY_IMAGE_EDIT_MODEL_TYPES = new Set([
  "background_removal",
  ...IMAGE_UPSCALE_MODEL_TYPES,
]);

function modelLooksImageEditLike(
  model: Pick<FrontendModelConfig, "category" | "fields" | "type">
) {
  return (
    IMAGE_EDIT_MODEL_TYPES.has(model.type) ||
    model.category === "image_editing" ||
    model.fields.some(
      (field) => field.visible && field.fieldType === "image_upload"
    )
  );
}
