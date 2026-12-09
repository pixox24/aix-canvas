import assert from "node:assert/strict";
import test from "node:test";
import {
  createCanvasAIModelOption,
  modelOptionSupportsCanvasImageReversePrompt,
  modelOptionSupportsCanvasPromptGenerate,
  modelSupportsCanvasImageReversePrompt,
  modelSupportsCanvasPromptGenerate,
} from "@/lib/canvas-space/ai-model-options";

test("modelSupportsCanvasImageReversePrompt accepts active image JSON models for reverse prompt", () => {
  assert.equal(
    modelSupportsCanvasImageReversePrompt({
      status: "active",
      accountStatus: "active",
      platformStatus: "active",
      inputModalitiesJson: JSON.stringify(["text", "image"]),
      outputModesJson: JSON.stringify(["json"]),
      supportedTaskKeysJson: JSON.stringify(["image_reverse_prompt"]),
      supportsStructuredJson: true,
    }),
    true
  );
});

test("modelSupportsCanvasImageReversePrompt rejects inactive or non-image models", () => {
  assert.equal(
    modelSupportsCanvasImageReversePrompt({
      status: "inactive",
      accountStatus: "active",
      platformStatus: "active",
      inputModalitiesJson: JSON.stringify(["text", "image"]),
      outputModesJson: JSON.stringify(["json"]),
      supportedTaskKeysJson: JSON.stringify(["image_reverse_prompt"]),
      supportsStructuredJson: true,
    }),
    false
  );
  assert.equal(
    modelSupportsCanvasImageReversePrompt({
      status: "active",
      accountStatus: "active",
      platformStatus: "active",
      inputModalitiesJson: JSON.stringify(["text"]),
      outputModesJson: JSON.stringify(["json"]),
      supportedTaskKeysJson: JSON.stringify(["image_reverse_prompt"]),
      supportsStructuredJson: true,
    }),
    false
  );
});

test("modelSupportsCanvasPromptGenerate accepts active text JSON models for prompt generation", () => {
  assert.equal(
    modelSupportsCanvasPromptGenerate({
      status: "active",
      accountStatus: "active",
      platformStatus: "active",
      inputModalitiesJson: JSON.stringify(["text"]),
      outputModesJson: JSON.stringify(["json"]),
      supportedTaskKeysJson: JSON.stringify(["canvas_prompt_generate"]),
      supportsStructuredJson: true,
    }),
    true
  );

  assert.equal(
    modelSupportsCanvasPromptGenerate({
      status: "active",
      accountStatus: "active",
      platformStatus: "active",
      inputModalitiesJson: JSON.stringify(["text"]),
      outputModesJson: JSON.stringify(["json"]),
      supportedTaskKeysJson: JSON.stringify(["image_reverse_prompt"]),
      supportsStructuredJson: true,
    }),
    false
  );
});

test("createCanvasAIModelOption returns safe display data only", () => {
  assert.deepEqual(
    createCanvasAIModelOption({
      id: "provider-model-1",
      modelKey: "qwen/omni-3",
      displayName: "Qwen/Omni-3",
      platformName: "OpenRouter",
      platformKey: "openrouter",
      accountName: "Primary account",
      inputModalities: ["text", "image"],
      outputModes: ["json"],
      supportedTaskKeys: ["canvas_prompt_generate", "image_reverse_prompt"],
      supportsStructuredJson: true,
    }),
    {
      id: "provider-model-1",
      modelKey: "qwen/omni-3",
      label: "Qwen/Omni-3",
      providerLabel: "OpenRouter",
      inputModalities: ["text", "image"],
      outputModes: ["json"],
      supportedTaskKeys: ["canvas_prompt_generate", "image_reverse_prompt"],
      supportsStructuredJson: true,
    }
  );
});

test("Canvas AI model options expose task-specific support checks", () => {
  const promptOnlyModel = createCanvasAIModelOption({
    id: "provider-model-2",
    modelKey: "gpt-text",
    displayName: "GPT Text",
    platformName: "OpenAI",
    platformKey: "openai",
    accountName: "Primary account",
    inputModalities: ["text"],
    outputModes: ["json"],
    supportedTaskKeys: ["canvas_prompt_generate"],
    supportsStructuredJson: true,
  });

  assert.equal(modelOptionSupportsCanvasPromptGenerate(promptOnlyModel), true);
  assert.equal(
    modelOptionSupportsCanvasImageReversePrompt(promptOnlyModel),
    false
  );
});
