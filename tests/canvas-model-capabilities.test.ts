import assert from "node:assert/strict";
import test from "node:test";
import {
  filterCanvasModelsByCapability,
  filterCanvasModelsByUseCase,
  filterStudioWorkbenchModels,
  getDefaultCanvasModelIdByUseCase,
  getDefaultCanvasModelId,
  modelSupportsCanvasCapability,
  modelSupportsCanvasUseCase,
} from "@/lib/canvas-space/model-capabilities";
import type { FrontendModelConfig } from "@/lib/model-config";

function model(
  id: string,
  executionCapability: FrontendModelConfig["executionCapability"],
  overrides: Partial<FrontendModelConfig> = {}
): FrontendModelConfig {
  return {
    id,
    name: id,
    description: null,
    coverImage: null,
    coverMediaType: null,
    iconType: "sparkles",
    iconValue: null,
    type: "image",
    category: "test",
    isFeatured: false,
    featuredRank: null,
    isNew: false,
    versionLabel: "v1",
    webAppId: null,
    executionStrategy: executionCapability ? "media_job_async" : "legacy_generate",
    executionCapability,
    fields: [],
    ...overrides,
  };
}

test("modelSupportsCanvasCapability accepts only matching media capability", () => {
  assert.equal(modelSupportsCanvasCapability(model("gen", "image_generate"), "image_generate"), true);
  assert.equal(modelSupportsCanvasCapability(model("gen", "image_generate"), "image_edit"), false);
  assert.equal(modelSupportsCanvasCapability(model("legacy", null), "image_generate"), false);
});

test("modelSupportsCanvasCapability accepts runnable legacy generate models", () => {
  const legacyGenerate = model("legacy-gen", null, {
    webAppId: 123,
    type: "text_to_image",
    category: "general",
  });
  const legacyEdit = model("legacy-edit", null, {
    webAppId: 456,
    type: "text_to_image",
    category: "general",
    fields: [
      {
        id: "image",
        originalKey: "11:LoadImage.image",
        label: "Image",
        fieldType: "image_upload",
        defaultValue: null,
        minValue: null,
        maxValue: null,
        visible: true,
        isAdvanced: false,
        isRecommended: false,
        placeholder: null,
        helpText: null,
        options: [],
        sortOrder: 0,
      },
    ],
  });

  assert.equal(
    modelSupportsCanvasCapability(legacyGenerate, "image_generate"),
    true
  );
  assert.equal(modelSupportsCanvasCapability(legacyGenerate, "image_edit"), false);
  assert.equal(modelSupportsCanvasCapability(legacyEdit, "image_generate"), false);
  assert.equal(modelSupportsCanvasCapability(legacyEdit, "image_edit"), true);
});

test("background removal and image upscale templates are image-edit-like canvas models", () => {
  const baseModel = {
    category: "utility_workflow",
    executionCapability: null,
    executionStrategy: "legacy_generate" as const,
    webAppId: 54659,
    fields: [
      {
        id: "field_image",
        originalKey: "22:LoadImage.image",
        label: "Image",
        fieldType: "image_upload",
        defaultValue: null,
        minValue: null,
        maxValue: null,
        visible: true,
        isAdvanced: false,
        isRecommended: false,
        placeholder: null,
        helpText: null,
        options: [],
        sortOrder: 0,
      },
    ],
  };

  assert.equal(
    modelSupportsCanvasCapability(
      { ...baseModel, type: "background_removal" },
      "image_edit"
    ),
    true
  );
  assert.equal(
    modelSupportsCanvasCapability(
      { ...baseModel, type: "image_upscale" },
      "image_edit"
    ),
    true
  );
});

test("filterCanvasModelsByCapability preserves source order", () => {
  const models = [
    model("a", "image_edit"),
    model("b", "image_generate"),
    model("c", "image_generate"),
  ];

  assert.deepEqual(
    filterCanvasModelsByCapability(models, "image_generate").map((item) => item.id),
    ["b", "c"]
  );
});

test("getDefaultCanvasModelId returns first matching model id or empty string", () => {
  const models = [model("edit", "image_edit"), model("gen", "image_generate")];

  assert.equal(getDefaultCanvasModelId(models, "image_generate"), "gen");
  assert.equal(getDefaultCanvasModelId(models, "video_generate"), "");
});

test("canvas use-case filtering separates generic edit and tool-only models", () => {
  const models = [
    model("gen", "image_generate", { type: "text_to_image" }),
    model("edit", "image_edit", { type: "image_to_image" }),
    model("inpaint", "image_edit", { type: "image_inpaint" }),
    model("upscale", "image_edit", { type: "image_upscale" }),
    model("restore", "image_edit", { type: "image_upscale_restore" }),
    model("rmbg", "image_edit", { type: "background_removal" }),
  ];

  assert.deepEqual(
    filterCanvasModelsByUseCase(models, "image_generate").map((item) => item.id),
    ["gen"]
  );
  assert.deepEqual(
    filterCanvasModelsByUseCase(models, "image_edit").map((item) => item.id),
    ["edit", "inpaint"]
  );
  assert.deepEqual(
    filterCanvasModelsByUseCase(models, "image_upscale").map((item) => item.id),
    ["upscale", "restore"]
  );
  assert.deepEqual(
    filterCanvasModelsByUseCase(models, "background_removal").map(
      (item) => item.id
    ),
    ["rmbg"]
  );
  assert.equal(getDefaultCanvasModelIdByUseCase(models, "image_upscale"), "upscale");
});

test("studio workbench only includes generate and generic edit models", () => {
  const models = [
    model("gen", "image_generate", { type: "text_to_image" }),
    model("edit", "image_edit", { type: "multi_image_edit" }),
    model("upscale", "image_edit", { type: "image_upscale" }),
    model("restore", "image_edit", { type: "image_upscale_restore" }),
    model("rmbg", "image_edit", { type: "background_removal" }),
  ];

  assert.deepEqual(
    filterStudioWorkbenchModels(models).map((item) => item.id),
    ["gen", "edit"]
  );
  assert.equal(
    modelSupportsCanvasUseCase(model("legacy-rmbg", null, {
      type: "background_removal",
      webAppId: 321,
      fields: [
        {
          id: "image",
          originalKey: "22:LoadImage.image",
          label: "Image",
          fieldType: "image_upload",
          defaultValue: null,
          minValue: null,
          maxValue: null,
          visible: true,
          isAdvanced: false,
          isRecommended: false,
          placeholder: null,
          helpText: null,
          options: [],
          sortOrder: 0,
        },
      ],
    }), "image_edit"),
    false
  );
});

test("modelSupportsCanvasCapability supports multi-capability models via executionCapabilities", () => {
  const multiCap = model("openai:gpt-image-1", "image_generate", {
    type: "text_to_image",
    executionCapabilities: ["image_generate", "image_edit"],
  });

  assert.equal(modelSupportsCanvasCapability(multiCap, "image_generate"), true);
  assert.equal(modelSupportsCanvasCapability(multiCap, "image_edit"), true);
  assert.equal(modelSupportsCanvasUseCase(multiCap, "image_generate"), true);
  assert.equal(modelSupportsCanvasUseCase(multiCap, "image_edit"), true);
});
