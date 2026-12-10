import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  executeCanvasNodeSequence,
  groupCanvasNodesIntoExecutionLayers,
} from "@/components/canvas-space/canvas-area/useCanvasNodeSequenceRunner";
import { registerCanvasNodeRunner } from "@/components/canvas-space/runtime/node-runners";
import { BUILTIN_AI_MODELS, resolveCanvasActiveCatalog } from "@/lib/ai/catalog";
import { assertSafeProviderBaseUrl } from "@/lib/ai/ssrf-guard";
import type { CanvasAISettings, ProviderServerStatus } from "@/lib/ai/types";
import { computeCanvasAutoLayout } from "@/lib/canvas-space/auto-layout";
import { AIX_CANVAS_FEATURES, parseChangelogMarkdown } from "@/lib/changelog";
import {
  getCanvasImageOutput,
  getCanvasImageOutputs,
} from "@/lib/canvas-space/run-modes";
import { executeImageEditCurrentRun } from "@/components/canvas-space/nodes/image-edit/useImageEditRunner";

test("Phase 1: DAG execution partitions into layers and runs independent sibling nodes concurrently", async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {};

  try {
    // Forked workflow: seed -> expand -> (img-3-4 || img-16-9)
    const nodes = [
      { id: "seed", type: "text", data: {} },
      { id: "expand", type: "promptGenerator", data: {} },
      { id: "img-3-4", type: "image", data: {} },
      { id: "img-16-9", type: "image", data: {} },
    ];
    const edges = [
      { id: "e1", source: "seed", target: "expand" },
      { id: "e2", source: "expand", target: "img-3-4" },
      { id: "e3", source: "expand", target: "img-16-9" },
    ];

    const layers = groupCanvasNodesIntoExecutionLayers({ nodes, edges });
    assert.equal(layers.length, 3);
    assert.deepEqual(
      layers.map((l) => l.map((n) => n.id)),
      [["seed"], ["expand"], ["img-3-4", "img-16-9"]]
    );

    let activeSiblings = 0;
    let peakSiblingConcurrency = 0;

    const cleanups = [
      registerCanvasNodeRunner("seed", async () => "minimalist travertine arch"),
      registerCanvasNodeRunner("expand", async () => "cinematic travertine arch"),
      registerCanvasNodeRunner("img-3-4", async () => {
        activeSiblings += 1;
        peakSiblingConcurrency = Math.max(peakSiblingConcurrency, activeSiblings);
        await new Promise((resolve) => setTimeout(resolve, 40));
        activeSiblings -= 1;
        return "data:image/png;base64,VERTICAL";
      }),
      registerCanvasNodeRunner("img-16-9", async () => {
        activeSiblings += 1;
        peakSiblingConcurrency = Math.max(peakSiblingConcurrency, activeSiblings);
        await new Promise((resolve) => setTimeout(resolve, 40));
        activeSiblings -= 1;
        return "data:image/png;base64,WIDE";
      }),
    ];

    const result = await executeCanvasNodeSequence({
      targetNodes: nodes as never[],
      edges: edges as never[],
      maxConcurrency: 3,
    });

    cleanups.forEach((fn) => fn());

    assert.equal(result.completedCount, 4);
    assert.equal(result.layerCount, 3);
    assert.equal(
      peakSiblingConcurrency,
      2,
      "Sibling branches img-3-4 and img-16-9 must execute concurrently in the same layer"
    );
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test("Phase 1: Auto-layout aligns DAG layers left-to-right and keeps sticky notes above", () => {
  const nodes = [
    { id: "note-1", type: "stickyNote", position: { x: 900, y: 900 }, data: {} },
    { id: "n1", type: "text", position: { x: 500, y: 400 }, data: {} },
    { id: "n2", type: "image", position: { x: 10, y: 20 }, data: {} },
    { id: "n3", type: "imageUpscale", position: { x: 20, y: 10 }, data: {} },
  ];
  const edges = [
    { id: "e1", source: "n1", target: "n2" },
    { id: "e2", source: "n2", target: "n3" },
  ];

  const positions = computeCanvasAutoLayout({
    nodes: nodes as never[],
    edges: edges as never[],
  });

  const pNote = positions.get("note-1")!;
  const p1 = positions.get("n1")!;
  const p2 = positions.get("n2")!;
  const p3 = positions.get("n3")!;

  assert.ok(p1.x < p2.x && p2.x < p3.x, "Upstream nodes must sit left of downstream nodes");
  assert.ok(pNote.y < p1.y, "Sticky notes should sit cleanly above workflow rows");
});

test("Phase 1: CHANGELOG.md parses into structured releases and exposes feature overview", () => {
  const raw = readFileSync(join(process.cwd(), "CHANGELOG.md"), "utf8");
  const releases = parseChangelogMarkdown(raw);

  assert.ok(releases.length >= 6, "CHANGELOG.md should record project release history");
  assert.equal(releases[0]?.version, "v0.5.2");
  assert.ok(
    releases[0]!.items.some((item) => item.kind === "improvement"),
    "Latest release should include improvement entries"
  );
  const v051 = releases.find((r) => r.version === "v0.5.1");
  assert.ok(v051, "v0.5.1 release should be preserved");
  assert.ok(
    v051.items.some((item) => item.kind === "fix"),
    "v0.5.1 patch release should include bug fix entries"
  );
  assert.ok(releases.some((r) => r.version === "v0.5.0"));
  assert.ok(AIX_CANVAS_FEATURES.length >= 4);
});

test("v0.5.2: next.config.mjs allows portfolio iframe embedding and aligns Vercel distDir", async () => {
  const { pathToFileURL } = await import("node:url");
  const configPath = join(process.cwd(), "next.config.mjs");

  const prevVercel = process.env.VERCEL;
  const prevDistDir = process.env.NEXT_DIST_DIR;

  try {
    delete process.env.VERCEL;
    process.env.NEXT_DIST_DIR = ".next-build";
    const localMod = (await import(
      `${pathToFileURL(configPath).href}?case=local`
    )) as {
      default: {
        distDir?: string;
        headers?: () => Promise<
          Array<{ source: string; headers: Array<{ key: string; value: string }> }>
        >;
      };
    };
    assert.equal(localMod.default.distDir, ".next-build");

    process.env.VERCEL = "1";
    process.env.NEXT_DIST_DIR = ".next-build";
    const vercelMod = (await import(
      `${pathToFileURL(configPath).href}?case=vercel`
    )) as {
      default: {
        distDir?: string;
        headers?: () => Promise<
          Array<{ source: string; headers: Array<{ key: string; value: string }> }>
        >;
      };
    };
    assert.equal(vercelMod.default.distDir, ".next");

    const headerRules = (await vercelMod.default.headers?.()) ?? [];
    const globalRule = headerRules.find((rule) => rule.source === "/(.*)");
    assert.ok(globalRule, "Global security header rule must exist");

    const headerMap = new Map(
      globalRule.headers.map((entry) => [entry.key, entry.value])
    );
    assert.equal(
      headerMap.has("X-Frame-Options"),
      false,
      "X-Frame-Options must be removed so CSP frame-ancestors governs iframe embedding"
    );
    assert.equal(headerMap.get("X-Content-Type-Options"), "nosniff");
    assert.equal(
      headerMap.get("Referrer-Policy"),
      "strict-origin-when-cross-origin"
    );
    assert.equal(
      headerMap.get("Permissions-Policy"),
      "camera=(), microphone=(), geolocation=()"
    );

    const csp = headerMap.get("Content-Security-Policy") ?? "";
    assert.ok(
      csp.includes(
        "frame-ancestors 'self' https://lifenghua-portfolio.vercel.app https://*.vercel.app http://localhost:* http://127.0.0.1:*"
      ),
      `Unexpected CSP frame-ancestors directive: ${csp}`
    );
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevDistDir === undefined) delete process.env.NEXT_DIST_DIR;
    else process.env.NEXT_DIST_DIR = prevDistDir;
  }
});

test("v0.5.1 regression: ImageEdit output prefers edited image over stale source imageSrc and syncs all output fields", async () => {
  // 1. Even for a legacy saved ImageEdit node with stale source in imageSrc/preview,
  //    getCanvasImageOutput / getCanvasImageOutputs must return the edited `image`.
  const legacyEditNode = {
    id: "edit-legacy",
    type: "imageEdit",
    data: {
      sourceImage: "data:image/png;base64,ORIGINAL_SPEAKER",
      imageSrc: "data:image/png;base64,ORIGINAL_SPEAKER",
      preview: "data:image/png;base64,ORIGINAL_SPEAKER",
      image: "data:image/png;base64,EDITED_FOREST",
    },
  };
  assert.equal(
    getCanvasImageOutput(legacyEditNode),
    "data:image/png;base64,EDITED_FOREST"
  );
  assert.deepEqual(getCanvasImageOutputs(legacyEditNode), [
    "data:image/png;base64,EDITED_FOREST",
  ]);

  // 2. Running ImageEdit must sync image, preview, and imageSrc to the edited result
  //    and create the downstream Edited Image node with the edited result.
  const patches: Array<Record<string, unknown>> = [];
  let createdNodes: Array<{ id: string; data?: Record<string, unknown> }> = [];
  await executeImageEditCurrentRun({
    nodeId: "edit-1",
    prompt: "put speaker in forest",
    activeSourceImages: ["data:image/png;base64,ORIGINAL_SPEAKER"],
    selectedModel: {
      id: "google:gemini-2.5-flash-image",
      name: "Gemini Image",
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
      versionLabel: "Gemini",
      webAppId: null,
      executionStrategy: "media_job_async",
      executionCapability: "image_edit",
      executionCapabilities: ["image_edit"],
      fields: [],
    },
    selectedRatioId: "3:4",
    fieldValues: {},
    isFrozen: false,
    isRunning: false,
    runImageModel: async () => ({
      imageUrl: "data:image/png;base64,EDITED_FOREST",
      imageAsset: null,
    }),
    updateNodeData: (_id, patch) => {
      patches.push(patch);
    },
    setGeneratedImage: () => {},
    getEdges: () => [],
    getNodes: () => [
      { id: "edit-1", type: "imageEdit", position: { x: 0, y: 0 }, data: {} } as never,
    ],
    setEdges: () => {},
    setNodes: (updater) => {
      createdNodes = updater([]) as never[];
    },
  });

  const outputPatch = patches.find(
    (p) => p.image === "data:image/png;base64,EDITED_FOREST"
  );
  assert.ok(outputPatch, "ImageEdit run must persist edited image");
  assert.equal(outputPatch.preview, "data:image/png;base64,EDITED_FOREST");
  assert.equal(outputPatch.imageSrc, "data:image/png;base64,EDITED_FOREST");
  assert.equal(createdNodes.length, 1);
  assert.equal(
    createdNodes[0]?.data?.imageSrc,
    "data:image/png;base64,EDITED_FOREST"
  );
});

test("Phase 1: SSRF guard gives clear Fake-IP guidance for 198.18.0.0/15 proxy range", async () => {
  await assert.rejects(
    () =>
      assertSafeProviderBaseUrl("https://generativelanguage.googleapis.com/v1beta", {
        allowLocalUrls: false,
        resolveHost: async () => [{ address: "198.18.0.15", family: 4 }],
      }),
    /198\.18\.x\.x.*ALLOW_LOCAL_PROVIDER_URLS=true/
  );
});

test("Phase 1: Updated model catalog exposes new flagship models and Seed/Quality/NegativePrompt fields", () => {
  assert.ok(BUILTIN_AI_MODELS.some((m) => m.modelId === "gemini-3.1-flash-image-preview"));
  assert.ok(BUILTIN_AI_MODELS.some((m) => m.modelId === "fal-ai/flux-2-pro"));

  const statuses: ProviderServerStatus[] = [
    { providerId: "google", hasServerKey: true, hasServerBaseUrl: false },
  ];
  const settings: CanvasAISettings = {
    version: 1,
    providers: {},
    customModels: [],
  };
  const catalog = resolveCanvasActiveCatalog(statuses, settings);
  const geminiImg = catalog.models.find(
    (m) => m.id === "google:gemini-3.1-flash-image-preview"
  );
  assert.ok(geminiImg);
  assert.ok(geminiImg.fields.some((f) => f.originalKey === "seed"));
  assert.ok(geminiImg.fields.some((f) => f.originalKey === "quality"));
  assert.ok(geminiImg.fields.some((f) => f.originalKey === "negative_prompt"));
});
