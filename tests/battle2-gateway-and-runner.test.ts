import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  BUILTIN_AI_MODELS,
  resolveCanvasActiveCatalog,
} from "@/lib/ai/catalog";
import {
  normalizeEffectiveImageModelTarget,
  parseUpscaleScaleFactor,
  readRasterImageDimensions,
  resolveImageGenerationSizing,
} from "@/lib/ai/execute-image";
import { resolveFallbackTextModelRef } from "@/lib/ai/registry";
import type { CanvasAISettings, ProviderServerStatus } from "@/lib/ai/types";
import {
  computeImageUpscaleScaleFactor,
  looksLikeImageUpscaleResolutionField,
} from "@/lib/canvas-space/image-upscale";
import {
  collectExistingConnectedInputs,
  resolveOrderedCanvasImageInputs,
} from "@/lib/canvas-space/run-modes";
import { executeCanvasNodeSequence } from "@/components/canvas-space/canvas-area/useCanvasNodeSequenceRunner";
import { executeImageEditCurrentRun } from "@/components/canvas-space/nodes/image-edit/useImageEditRunner";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";

// Minimal 512x256 PNG IHDR header (24 bytes)
function makePngHeaderBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(24);
  // PNG signature
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length (13) + "IHDR"
  buf.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

function readProjectFile(...segments: string[]) {
  return readFileSync(join(process.cwd(), ...segments), "utf8");
}

test("Battle 2: Google Gemini Image v4 catalog removes broken imagen-3 and migrates legacy refs", () => {
  const googleIds = BUILTIN_AI_MODELS.filter(
    (m) => m.providerId === "google"
  ).map((m) => m.modelId);

  assert.equal(googleIds.includes("imagen-3.0-generate-002"), false);
  assert.equal(googleIds.includes("gemini-2.5-flash-image"), true);
  assert.equal(googleIds.includes("gemini-3-pro-image-preview"), true);

  // Legacy saved canvas migration
  const migrated = normalizeEffectiveImageModelTarget({
    providerId: "google",
    modelId: "imagen-3.0-generate-002",
    sourceCount: 0,
  });
  assert.equal(migrated.effectiveModelId, "gemini-2.5-flash-image");

  // Unsupported custom non-gemini Google image model fails with clear guidance
  assert.throws(
    () =>
      normalizeEffectiveImageModelTarget({
        providerId: "google",
        modelId: "imagen-4.0-custom",
        sourceCount: 0,
      }),
    /gemini-\*/
  );
});

test("Battle 2: Upscale field matching and scale calculation bridge UI presets, custom px, and SDK options", () => {
  const serverStatuses: ProviderServerStatus[] = [
    { providerId: "fal", hasServerKey: true, hasServerBaseUrl: false },
  ];
  const settings: CanvasAISettings = {
    version: 1,
    providers: {},
    customModels: [],
  };
  const catalog = resolveCanvasActiveCatalog(serverStatuses, settings);
  const clarityUpscaler = catalog.models.find(
    (m) => m.id === "fal:fal-ai/clarity-upscaler"
  );
  assert.ok(clarityUpscaler);

  const scaleField = clarityUpscaler.fields.find(
    (f) => f.originalKey === "scale"
  );
  assert.ok(scaleField);
  assert.equal(looksLikeImageUpscaleResolutionField(scaleField), true);

  // Cutout models expose Alpha/Color + background_color fields for BackgroundRemovalNode UI
  const birefnet = catalog.models.find((m) => m.id === "fal:fal-ai/birefnet");
  assert.ok(birefnet);
  assert.ok(birefnet.fields.some((f) => f.originalKey === "background"));
  assert.ok(birefnet.fields.some((f) => f.originalKey === "background_color"));

  // Compute scale factor from preset & custom pixel resolutions
  assert.equal(
    computeImageUpscaleScaleFactor({
      mode: "preset",
      preset: "4K",
      targetResolution: 3840,
      sourceLongestSide: null,
    }),
    4
  );
  assert.equal(
    computeImageUpscaleScaleFactor({
      mode: "custom",
      preset: "2K",
      targetResolution: 3000,
      sourceLongestSide: 1000,
    }),
    3
  );

  // Server-side PNG dimension parsing & scale extraction
  const pngBytes = makePngHeaderBytes(800, 600);
  assert.deepEqual(readRasterImageDimensions(pngBytes), {
    width: 800,
    height: 600,
  });
  assert.equal(parseUpscaleScaleFactor({ scale: "4x" }, pngBytes), 4);
  assert.equal(
    parseUpscaleScaleFactor({ target_resolution: "2400" }, pngBytes),
    3
  );
  assert.equal(parseUpscaleScaleFactor(undefined, null), 2);
});

test("Battle 2: Provider-specific image sizing, Fal multi-image routing, Replicate versions & Kontext input_image", () => {
  // OpenAI & OpenAI-Compatible use `size` instead of `aspectRatio`
  assert.deepEqual(
    resolveImageGenerationSizing({
      providerId: "openai",
      modelId: "gpt-image-1",
      aspectRatio: "16:9",
      task: "image_generate",
    }),
    { size: "1536x1024" }
  );
  assert.deepEqual(
    resolveImageGenerationSizing({
      providerId: "openai",
      modelId: "dall-e-3",
      aspectRatio: "9:16",
      task: "image_generate",
    }),
    { size: "1024x1792" }
  );
  assert.deepEqual(
    resolveImageGenerationSizing({
      providerId: "openai-compatible",
      modelId: "black-forest-labs/FLUX.1-schnell",
      aspectRatio: "16:9",
      task: "image_generate",
    }),
    { size: "1344x768" }
  );
  assert.deepEqual(
    resolveImageGenerationSizing({
      providerId: "google",
      modelId: "gemini-2.5-flash-image",
      aspectRatio: "1:2",
      task: "image_generate",
    }),
    { aspectRatio: "9:16" }
  );

  // Fal single vs multi-reference image routing
  const falSingle = normalizeEffectiveImageModelTarget({
    providerId: "fal",
    modelId: "fal-ai/flux-pro/kontext",
    sourceCount: 1,
  });
  assert.equal(falSingle.effectiveModelId, "fal-ai/flux-pro/kontext");
  assert.equal(falSingle.useFalMultipleImages, false);

  const falMulti = normalizeEffectiveImageModelTarget({
    providerId: "fal",
    modelId: "fal-ai/flux-pro/kontext",
    sourceCount: 3,
  });
  assert.equal(falMulti.effectiveModelId, "fal-ai/flux-pro/kontext/multi");
  assert.equal(falMulti.useFalMultipleImages, true);

  // Replicate community model version pinning + Flux Kontext `input_image`
  const esrgan = normalizeEffectiveImageModelTarget({
    providerId: "replicate",
    modelId: "nightmareai/real-esrgan",
    sourceCount: 1,
  });
  assert.match(esrgan.effectiveModelId, /^nightmareai\/real-esrgan:[0-9a-f]{64}$/);

  const removeBg = normalizeEffectiveImageModelTarget({
    providerId: "replicate",
    modelId: "lucataco/remove-bg",
    sourceCount: 1,
  });
  assert.match(removeBg.effectiveModelId, /^lucataco\/remove-bg:[0-9a-f]{64}$/);

  const kontext = normalizeEffectiveImageModelTarget({
    providerId: "replicate",
    modelId: "black-forest-labs/flux-kontext-pro",
    sourceCount: 1,
  });
  assert.equal(kontext.useReplicateKontextInputImage, true);
});

test("Battle 2: Host-aware fallback text model and hardened Fal /api/ai/test probe", () => {
  assert.deepEqual(
    resolveFallbackTextModelRef("openai-compatible", {
      override: {
        apiKey: "sk-ds",
        baseUrl: "https://api.deepseek.com/v1",
      },
      task: "translate",
    }),
    { providerId: "openai-compatible", modelId: "deepseek-chat" }
  );

  assert.deepEqual(
    resolveFallbackTextModelRef("openai-compatible", {
      override: {
        apiKey: "sk-or",
        baseUrl: "https://openrouter.ai/api/v1",
      },
      task: "prompt_generate",
    }),
    { providerId: "openai-compatible", modelId: "openai/gpt-4o-mini" }
  );

  const testRouteSource = readProjectFile("app", "api", "ai", "test", "route.ts");
  assert.match(testRouteSource, /https:\/\/api\.fal\.ai/);
  assert.match(testRouteSource, /\/v1\/models\?limit=1/);
  assert.doesNotMatch(testRouteSource, /response\.status === 404/);

  const rightPanelSource = readProjectFile(
    "components",
    "canvas-space",
    "RightPanel.tsx"
  );
  assert.match(rightPanelSource, /field\.fieldType !== "image_upload"/);
});

test("Battle 2: Sequential batch runner propagates fresh outputs across stale closures and respects freeze & upstream failures", async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {};

  try {
    // Stale pre-run React snapshot: prompt-1 has empty text, gen-1 has old.png
    const staleNodes = [
      { id: "prompt-1", type: "promptGenerator", data: { text: "" } },
      {
        id: "gen-1",
        type: "image",
        position: { x: 200, y: 0 },
        data: { image: "data:image/png;base64,STALE_OLD" },
      },
      { id: "upscale-1", type: "imageUpscale", data: {} },
    ];
    const edges = [
      {
        id: "e1",
        source: "prompt-1",
        target: "gen-1",
        targetHandle: "text-in",
      },
      {
        id: "e2",
        source: "gen-1",
        target: "upscale-1",
        targetHandle: "img-in",
      },
    ];

    let genReceivedPrompt: string | null = null;
    let upscaleReceivedImage: string | null = null;

    const cleanups = [
      registerCanvasNodeRunner("prompt-1", async () => "fresh cinematic prompt"),
      registerCanvasNodeRunner("gen-1", async () => {
        const inputs = collectExistingConnectedInputs({
          targetNodeId: "gen-1",
          nodes: staleNodes,
          edges,
        });
        genReceivedPrompt = inputs.textInputs[0] ?? null;
        return "data:image/png;base64,FRESH_GEN";
      }),
      registerCanvasNodeRunner("upscale-1", async () => {
        const ordered = resolveOrderedCanvasImageInputs({
          targetNodeId: "upscale-1",
          nodes: staleNodes,
          edges,
        });
        upscaleReceivedImage = ordered.imageInput;
        return "data:image/png;base64,FRESH_UPSCALED";
      }),
    ];

    // Pass nodes in reverse order to verify topological sort + fresh output propagation
    const seqResult = await executeCanvasNodeSequence({
      targetNodes: [...staleNodes].reverse() as never[],
      edges: edges as never[],
    });

    assert.equal(seqResult.completedCount, 3);
    assert.equal(genReceivedPrompt, "fresh cinematic prompt");
    assert.equal(upscaleReceivedImage, "data:image/png;base64,FRESH_GEN");
    assert.equal(
      seqResult.outputsByNodeId.get("upscale-1"),
      "data:image/png;base64,FRESH_UPSCALED"
    );

    cleanups.forEach((fn) => fn());

    // Verify frozen node in multi-node group run is NOT re-executed and downstream receives frozenOutput
    let frozenNodeCalled = false;
    let downstreamReceived: string | null = null;
    const frozenGroupNodes = [
      {
        id: "frozen-prompt",
        type: "promptGenerator",
        data: {
          isFrozen: true,
          frozenOutput: "locked prompt output",
          frozenOutputKind: "text",
        },
      },
      { id: "downstream-text", type: "text", data: {} },
    ];
    const frozenGroupEdges = [
      {
        id: "ef1",
        source: "frozen-prompt",
        target: "downstream-text",
        targetHandle: "text-in",
      },
    ];

    const cleanups2 = [
      registerCanvasNodeRunner("frozen-prompt", async () => {
        frozenNodeCalled = true;
        return "should-not-run";
      }),
      registerCanvasNodeRunner("downstream-text", async () => {
        const inputs = collectExistingConnectedInputs({
          targetNodeId: "downstream-text",
          nodes: frozenGroupNodes,
          edges: frozenGroupEdges,
        });
        downstreamReceived = inputs.textInputs[0] ?? null;
        return downstreamReceived;
      }),
    ];

    await executeCanvasNodeSequence({
      targetNodes: frozenGroupNodes as never[],
      edges: frozenGroupEdges as never[],
    });

    assert.equal(frozenNodeCalled, false);
    assert.equal(downstreamReceived, "locked prompt output");
    cleanups2.forEach((fn) => fn());

    // Verify upstream failure skips dependent downstream nodes
    let downstreamCalledAfterFailure = false;
    const failNodes = [
      { id: "fail-1", type: "promptGenerator", data: {} },
      { id: "dep-2", type: "image", data: {} },
    ];
    const failEdges = [
      { id: "ef2", source: "fail-1", target: "dep-2", targetHandle: "text-in" },
    ];
    const cleanups3 = [
      registerCanvasNodeRunner("fail-1", async () => null),
      registerCanvasNodeRunner("dep-2", async () => {
        downstreamCalledAfterFailure = true;
        return "bad";
      }),
    ];

    const failSeq = await executeCanvasNodeSequence({
      targetNodes: failNodes as never[],
      edges: failEdges as never[],
    });
    assert.equal(downstreamCalledAfterFailure, false);
    assert.equal(failSeq.skippedCount, 1);
    cleanups3.forEach((fn) => fn());
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test("Battle 2: Cancelling ImageEdit run suppresses false error message and all nodes wire undoable delete + stop", async () => {
  const patches: Array<Record<string, unknown>> = [];
  const errors: string[] = [];

  const result = await executeImageEditCurrentRun({
    nodeId: "edit-1",
    prompt: "make it neon",
    activeSourceImages: ["data:image/png;base64,AAA"],
    selectedModel: {
      id: "openai:gpt-image-1",
      name: "GPT Image 1",
      description: "",
      coverImage: null,
      coverMediaType: "image",
      iconType: "lucide",
      iconValue: "sparkles",
      type: "text_to_image",
      category: "general",
      isFeatured: false,
      featuredRank: null,
      isNew: false,
      versionLabel: "OpenAI",
      webAppId: null,
      executionStrategy: "media_job_async",
      executionCapability: "image_edit",
      executionCapabilities: ["image_edit"],
      fields: [],
    },
    selectedRatioId: "1:1",
    fieldValues: {},
    isFrozen: false,
    isRunning: false,
    wasCancelled: () => true,
    runImageModel: async () => null,
    updateNodeData: (_id, patch) => {
      patches.push(patch);
    },
    setGeneratedImage: () => {},
    getEdges: () => [],
    getNodes: () => [],
    setEdges: () => {},
    setNodes: () => {},
    onError: (msg) => {
      errors.push(msg);
    },
  });

  assert.equal(result, null);
  assert.deepEqual(errors, []);
  assert.equal(
    patches.some((patch) => typeof patch.errorMessage === "string"),
    false
  );

  // Verify all node delete handlers go through useCanvasNodeDelete (calling takeSnapshot)
  const deleteHookSource = readProjectFile(
    "components",
    "canvas-space",
    "useCanvasNodeDelete.ts"
  );
  assert.match(deleteHookSource, /takeSnapshot\(\)/);

  const nodeFilesUsingSharedDelete = [
    ["components", "canvas-space", "nodes", "media-transform", "useMediaTransformNodeState.ts"],
    ["components", "canvas-space", "nodes", "image-generator", "ImageGeneratorNode.tsx"],
    ["components", "canvas-space", "nodes", "ImageEditNode.tsx"],
    ["components", "canvas-space", "nodes", "PromptGeneratorNode.tsx"],
    ["components", "canvas-space", "nodes", "ImageToPromptNode.tsx"],
    ["components", "canvas-space", "nodes", "TextNode.tsx"],
    ["components", "canvas-space", "nodes", "ImageToolsNode.tsx"],
    ["components", "canvas-space", "nodes", "UploadedImageNode.tsx"],
    ["components", "canvas-space", "nodes", "ImageFrameNode.tsx"],
  ];

  for (const pathParts of nodeFilesUsingSharedDelete) {
    const src = readProjectFile(...pathParts);
    assert.match(
      src,
      /useCanvasNodeDelete/,
      `${pathParts.join("/")} should use undoable useCanvasNodeDelete`
    );
  }
});
