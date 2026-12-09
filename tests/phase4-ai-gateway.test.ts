import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveCanvasActiveCatalog,
  stripCapabilityVariantSuffix,
} from "@/lib/ai/catalog";
import { decodeDataUrlImage } from "@/lib/ai/media-input";
import {
  getServerProviderStatuses,
  resolveProviderCredentials,
} from "@/lib/ai/registry";
import {
  getProviderOverrideForModel,
  normalizeCanvasAISettings,
} from "@/lib/ai/settings-store";
import {
  assertSafeProviderBaseUrl,
  assertSafeRemoteImageUrl,
  isBlockedPrivateHostname,
} from "@/lib/ai/ssrf-guard";
import {
  buildCanonicalModelId,
  parseCanonicalModelId,
  type CanvasAISettings,
  type ProviderServerStatus,
} from "@/lib/ai/types";
import {
  modelOptionSupportsCanvasImageReversePrompt,
  modelOptionSupportsCanvasPromptGenerate,
} from "@/lib/canvas-space/ai-model-options";
import { filterCanvasModelsByUseCase } from "@/lib/canvas-space/model-capabilities";

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("canonical model ID parsing handles all 6 providers and rejects malformed inputs", () => {
  const id = buildCanonicalModelId("fal", "fal-ai/flux/schnell");
  assert.equal(id, "fal:fal-ai/flux/schnell");
  assert.deepEqual(parseCanonicalModelId(id), {
    providerId: "fal",
    modelId: "fal-ai/flux/schnell",
  });
  assert.equal(
    stripCapabilityVariantSuffix("fal:fal-ai/clarity-upscaler#upscale"),
    "fal:fal-ai/clarity-upscaler"
  );
  assert.equal(parseCanonicalModelId("unknown:foo"), null);
  assert.equal(parseCanonicalModelId("openai:"), null);
  assert.equal(parseCanonicalModelId("gpt-4o"), null);
});

test("resolveCanvasActiveCatalog routes multi-capability models across all canvas node types", () => {
  const serverStatuses: ProviderServerStatus[] = [
    { providerId: "openai", hasServerKey: true, hasServerBaseUrl: false },
    { providerId: "google", hasServerKey: false, hasServerBaseUrl: false },
    { providerId: "anthropic", hasServerKey: false, hasServerBaseUrl: false },
    { providerId: "fal", hasServerKey: false, hasServerBaseUrl: false },
    { providerId: "replicate", hasServerKey: false, hasServerBaseUrl: false },
    {
      providerId: "openai-compatible",
      hasServerKey: false,
      hasServerBaseUrl: false,
    },
  ];

  const settings: CanvasAISettings = {
    version: 1,
    providers: {
      fal: { apiKey: "fal-local-key" },
      // Missing baseUrl -> should NOT activate openai-compatible yet
      "openai-compatible": { apiKey: "or-key" },
    },
    customModels: [
      {
        id: "fal:fal-ai/my-custom-upscaler",
        providerId: "fal",
        modelId: "fal-ai/my-custom-upscaler",
        label: "My Custom Upscaler",
        capabilities: ["image_upscale"],
      },
    ],
  };

  const active = resolveCanvasActiveCatalog(serverStatuses, settings);
  assert.deepEqual(active.configuredProviders, ["openai", "fal"]);

  // Text & Vision models from OpenAI
  assert.ok(active.aiModels.some(modelOptionSupportsCanvasPromptGenerate));
  assert.ok(active.aiModels.some(modelOptionSupportsCanvasImageReversePrompt));

  // Multi-capability openai:gpt-image-1 appears in BOTH image_generate AND image_edit
  const genModels = filterCanvasModelsByUseCase(active.models, "image_generate");
  const editModels = filterCanvasModelsByUseCase(active.models, "image_edit");
  assert.ok(genModels.some((m) => m.id === "openai:gpt-image-1"));
  assert.ok(editModels.some((m) => m.id === "openai:gpt-image-1"));

  // Fal built-in + custom upscale & remove-bg models route properly
  const upscaleModels = filterCanvasModelsByUseCase(
    active.models,
    "image_upscale"
  );
  const removeBgModels = filterCanvasModelsByUseCase(
    active.models,
    "background_removal"
  );
  assert.ok(upscaleModels.some((m) => m.id === "fal:fal-ai/clarity-upscaler"));
  assert.ok(upscaleModels.some((m) => m.id === "fal:fal-ai/my-custom-upscaler"));
  assert.ok(removeBgModels.some((m) => m.id === "fal:fal-ai/birefnet"));
});

test("SSRF guard blocks private/loopback/metadata endpoints and permits local only when explicitly opted in", async () => {
  assert.equal(isBlockedPrivateHostname("localhost"), true);
  assert.equal(isBlockedPrivateHostname("127.0.0.1"), true);
  assert.equal(isBlockedPrivateHostname("169.254.169.254"), true);
  assert.equal(isBlockedPrivateHostname("10.0.0.5"), true);
  assert.equal(isBlockedPrivateHostname("::1"), true);
  assert.equal(isBlockedPrivateHostname("::ffff:127.0.0.1"), true);
  assert.equal(isBlockedPrivateHostname("api.openai.com"), false);

  await assert.rejects(() =>
    assertSafeProviderBaseUrl("http://127.0.0.1:11434/v1", {
      allowLocalUrls: false,
      skipDnsLookup: true,
    })
  );

  await assert.rejects(() =>
    assertSafeProviderBaseUrl("https://evil.example/v1", {
      allowLocalUrls: false,
      resolveHost: async () => [{ address: "169.254.169.254", family: 4 }],
    })
  );

  const publicUrl = await assertSafeProviderBaseUrl(
    "https://openrouter.ai/api/v1/",
    {
      allowLocalUrls: false,
      resolveHost: async () => [{ address: "104.18.2.115", family: 4 }],
    }
  );
  assert.equal(publicUrl, "https://openrouter.ai/api/v1");

  const localUrl = await assertSafeProviderBaseUrl(
    "http://127.0.0.1:11434/v1/",
    {
      allowLocalUrls: true,
    }
  );
  assert.equal(localUrl, "http://127.0.0.1:11434/v1");

  await assert.rejects(() =>
    assertSafeRemoteImageUrl("http://example.com/img.png", {
      skipDnsLookup: true,
    })
  );
});

test("getServerProviderStatuses never leaks secrets and BYOK overrides .env defaults", async () => {
  const prevKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "sk-super-secret-env-key";
  try {
    const statuses = getServerProviderStatuses();
    const serialized = JSON.stringify(statuses);
    assert.equal(serialized.includes("sk-super-secret-env-key"), false);
    const openaiStatus = statuses.find((s) => s.providerId === "openai");
    assert.equal(openaiStatus?.hasServerKey, true);

    const fromEnv = await resolveProviderCredentials("openai");
    assert.equal(fromEnv.apiKey, "sk-super-secret-env-key");

    const fromByok = await resolveProviderCredentials("openai", {
      apiKey: "sk-local-byok-override",
    });
    assert.equal(fromByok.apiKey, "sk-local-byok-override");
  } finally {
    if (prevKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = prevKey;
    }
  }
});

test("getProviderOverrideForModel isolates credentials to the single target provider", () => {
  const normalized = normalizeCanvasAISettings({
    providers: {
      openai: { apiKey: "sk-openai-1" },
      anthropic: { apiKey: "sk-ant-2" },
    },
    customModels: [
      {
        providerId: "openai",
        modelId: "gpt-4.1",
        label: "GPT-4.1",
        capabilities: ["text", "vision"],
      },
    ],
  });

  const openaiPick = getProviderOverrideForModel(normalized, "openai:gpt-4.1");
  assert.equal(openaiPick.providerId, "openai");
  assert.deepEqual(openaiPick.override, { apiKey: "sk-openai-1" });

  const falPick = getProviderOverrideForModel(
    normalized,
    "fal:fal-ai/flux/schnell"
  );
  assert.equal(falPick.providerId, "fal");
  assert.equal(falPick.override, undefined);
});

test("decodeDataUrlImage extracts bytes and enforces max byte limit", () => {
  const decoded = decodeDataUrlImage(SAMPLE_PNG_DATA_URL);
  assert.equal(decoded.mediaType, "image/png");
  assert.ok(decoded.bytes.byteLength > 20);

  assert.throws(() => decodeDataUrlImage(SAMPLE_PNG_DATA_URL, 10));
  assert.throws(() => decodeDataUrlImage("https://example.com/a.png"));
});
