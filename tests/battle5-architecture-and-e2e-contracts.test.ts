import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET as getAIConfigRoute } from "@/app/api/ai/config/route";
import { POST as postAIImageRoute } from "@/app/api/ai/image/route";
import { POST as postAITextRoute } from "@/app/api/ai/text/route";
import {
  runCanvasImageToPrompt,
  runCanvasPromptGenerate,
  runCanvasTranslate,
  setActiveClientAIModels,
} from "@/components/canvas-space/runtime/api-client";
import { saveCanvasAISettings } from "@/lib/ai/settings-store";
import { createEmptyCanvasAISettings } from "@/lib/ai/settings-store";
import { createCanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import {
  parseCanvasState,
  serializeCanvasState,
} from "@/lib/canvas-space/persistence";
import { LocalBlobManager } from "@/lib/local-store/blob-manager";
import {
  buildCanvasZipArchive,
  parseAndImportCanvasFile,
} from "@/lib/local-store/bundle-io";
import {
  collectReferencedMediaIds,
  dehydrateCanvasStateSync,
  hydrateCanvasState,
} from "@/lib/local-store/state-hydration";
import type { LocalMediaBlobRecord } from "@/lib/local-store/types";

const PROJECT_ROOT = process.cwd();

function walkCodeFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkCodeFiles(full, out);
    } else if (/\.(ts|tsx|css|mjs|js)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function resolveImportSpecifier(fromFile: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) {
    base = join(PROJECT_ROOT, spec.slice(2));
  } else if (spec.startsWith(".")) {
    base = resolve(dirname(fromFile), spec);
  } else {
    return null;
  }

  const candidates = [
    "",
    ".ts",
    ".tsx",
    ".js",
    ".mjs",
    ".css",
    "/index.ts",
    "/index.tsx",
  ];
  for (const ext of candidates) {
    const candidate = base + ext;
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

test("Battle 5: Codebase contains zero unreachable dead modules and CanvasArea.tsx stays modularized (<1800 lines)", () => {
  const allFiles = [
    ...walkCodeFiles(join(PROJECT_ROOT, "app")),
    ...walkCodeFiles(join(PROJECT_ROOT, "components")),
    ...walkCodeFiles(join(PROJECT_ROOT, "lib")),
    ...walkCodeFiles(join(PROJECT_ROOT, "tests")),
  ];

  const importRe =
    /(?:from\s+|import\s*\(\s*|import\s+|new\s+URL\(\s*)["']([^"']+)["']/g;
  const graph = new Map<string, string[]>();

  for (const file of allFiles) {
    const src = readFileSync(file, "utf8");
    const deps: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = importRe.exec(src)) !== null) {
      const target = resolveImportSpecifier(file, match[1]!);
      if (target) deps.push(target);
    }
    graph.set(file, deps);
  }

  const reachable = new Set<string>();
  const queue: string[] = [];

  for (const file of allFiles) {
    const rel = relative(PROJECT_ROOT, file);
    const isAppEntry =
      rel.startsWith("app/") &&
      /(page|layout|route|loading|error|not-found|global-error)\.(ts|tsx)$/.test(
        rel
      );
    const isTestEntry = rel.startsWith("tests/");
    if (isAppEntry || isTestEntry) {
      reachable.add(file);
      queue.push(file);
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const dep of graph.get(cur) ?? []) {
      if (!reachable.has(dep)) {
        reachable.add(dep);
        queue.push(dep);
      }
    }
  }

  const unreachable = allFiles
    .filter((file) => !file.endsWith(".d.ts") && !reachable.has(file))
    .map((file) => relative(PROJECT_ROOT, file));

  assert.deepEqual(
    unreachable,
    [],
    `Found unreachable dead modules: ${unreachable.join(", ")}`
  );

  const canvasAreaLines = readFileSync(
    join(PROJECT_ROOT, "components", "canvas-space", "CanvasArea.tsx"),
    "utf8"
  ).split("\n").length;

  assert.ok(
    canvasAreaLines < 1800,
    `Expected CanvasArea.tsx to stay modularized (<1800 lines), got ${canvasAreaLines}`
  );
});

test("Battle 5: End-to-end Local-First golden lifecycle (Blob lease -> Dehydrate -> Persist -> ZIP Archive -> Fresh Import -> Hydrate -> Lease Release)", async () => {
  // Valid 1x1 PNG header + bytes
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
  ]);
  const thumbBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);

  const sourceStore = new Map<string, LocalMediaBlobRecord>();
  const origMediaId = "media-golden-1";
  sourceStore.set(origMediaId, {
    id: origMediaId,
    blob: new Blob([pngBytes], { type: "image/png" }),
    thumbnailBlob: new Blob([thumbBytes], { type: "image/webp" }),
    mimeType: "image/png",
    fileName: "hero-shot.png",
    width: 1920,
    height: 1080,
    byteSize: pngBytes.byteLength,
    source: "generated",
    prompt: "cinematic neon alley",
    modelName: "GPT Image 1",
    createdAt: "2026-12-04T08:00:00.000Z",
  });

  const sourceBlobMgr = new LocalBlobManager(async (id) => {
    return sourceStore.get(id) ?? null;
  });
  const editorScope = sourceBlobMgr.createScope();
  editorScope.retain(origMediaId);

  const liveOriginalUrl = await sourceBlobMgr.resolveUri(
    `idb://media/${origMediaId}`
  );
  const liveThumbUrl = await sourceBlobMgr.resolveUri(
    `idb://media/${origMediaId}/thumb`
  );
  assert.ok(liveOriginalUrl?.startsWith("blob:"));
  assert.ok(liveThumbUrl?.startsWith("blob:"));

  // Simulate live editor runtime state holding managed `blob:` URLs + explicit named group
  const liveSerialized = serializeCanvasState({
    nodes: [
      {
        id: "frame-1",
        type: "imageFrame",
        position: { x: 420, y: 180 },
        data: {
          label: "主视觉输出",
          imageSrc: liveOriginalUrl,
          image: liveOriginalUrl,
          preview: liveOriginalUrl,
          imageAsset: {
            mediaAssetId: origMediaId,
            imageUrl: liveOriginalUrl,
            thumbnailUrl: liveThumbUrl,
          },
          images: [
            {
              id: "stack-1",
              imageSrc: liveOriginalUrl,
              width: 1920,
              height: 1080,
              imageAsset: {
                mediaAssetId: origMediaId,
                imageUrl: liveOriginalUrl,
                thumbnailUrl: liveThumbUrl,
              },
            },
          ],
        },
      },
      {
        id: "upscale-1",
        type: "imageUpscale",
        position: { x: 960, y: 180 },
        data: {
          label: "4K 放大",
          resolutionPreset: "4K",
        },
      },
    ],
    edges: [
      {
        id: "e-frame-upscale",
        source: "frame-1",
        target: "upscale-1",
        sourceHandle: "img-out",
        targetHandle: "img-in",
        type: "custom",
      },
    ],
    groups: [
      {
        id: "grp-1",
        name: "成片精修流",
        nodeIds: ["frame-1", "upscale-1"],
        color: "emerald",
        bounds: { x: 380, y: 140, width: 1120, height: 560 },
        createdAt: "2026-12-04T08:00:00.000Z",
      },
    ],
    viewport: { x: -120, y: -40, zoom: 0.85 },
  });

  const parsedLive = parseCanvasState(liveSerialized);
  assert.ok(parsedLive);

  // Dehydrate synchronously (as draft sync / save does) -> zero `blob:` URLs remain!
  const dehydrated = dehydrateCanvasStateSync(parsedLive, (url) =>
    sourceBlobMgr.lookupManagedObjectUrl(url)
  );
  assert.doesNotMatch(JSON.stringify(dehydrated), /blob:/);
  assert.deepEqual(collectReferencedMediaIds(dehydrated), [origMediaId]);

  // Export to `.canvas.zip`
  const snapshot = createCanvasCloudSnapshot(dehydrated);
  const { zipBlob, embeddedMediaCount } = await buildCanvasZipArchive({
    name: "黄金闭环画板",
    coverMediaId: origMediaId,
    snapshot,
    loadMediaBlob: async (id: string) => sourceStore.get(id) ?? null,
  });
  assert.equal(embeddedMediaCount, 1);

  // Release original editor scope -> revokes live ObjectURLs cleanly when refcount hits 0
  editorScope.release();
  assert.equal(sourceBlobMgr.getCachedMediaUrl(origMediaId, "original"), null);

  // Import `.canvas.zip` into a brand-new isolated store
  const destStore = new Map<string, LocalMediaBlobRecord>();
  let seq = 0;
  const imported = await parseAndImportCanvasFile(zipBlob, {
    saveEmbeddedMedia: async () => {
      throw new Error("Expected binary ZIP path, not legacy base64 path");
    },
    saveMediaBlobEntry: async (entry) => {
      seq += 1;
      const newId = `imported-media-${seq}`;
      destStore.set(newId, {
        id: newId,
        blob: entry.blob,
        thumbnailBlob: entry.thumbnailBlob ?? null,
        mimeType: entry.blob.type,
        fileName: entry.fileName,
        width: entry.width ?? null,
        height: entry.height ?? null,
        byteSize: entry.blob.size,
        source: entry.source,
        prompt: entry.prompt ?? null,
        modelName: entry.modelName ?? null,
        createdAt: new Date().toISOString(),
      });
      return { id: newId };
    },
  });

  assert.equal(imported.name, "黄金闭环画板");
  assert.equal(imported.coverMediaId, "imported-media-1");
  assert.equal(imported.snapshot.state.groups?.[0]?.name, "成片精修流");
  assert.deepEqual(imported.snapshot.state.groups?.[0]?.nodeIds, [
    "frame-1",
    "upscale-1",
  ]);

  // Hydrate imported snapshot -> restores live `blob:` URLs for primary & stack & thumbnail!
  const destBlobMgr = new LocalBlobManager(async (id) => {
    return destStore.get(id) ?? null;
  });
  const hydratedImported = await hydrateCanvasState(
    imported.snapshot.state,
    (uri) => destBlobMgr.resolveUri(uri)
  );
  const frameData = hydratedImported.nodes[0]?.data as Record<string, unknown>;
  assert.match(String(frameData.imageSrc), /^blob:/);
  assert.equal(
    (frameData.imageAsset as { mediaAssetId?: string })?.mediaAssetId,
    "imported-media-1"
  );
  destBlobMgr.revokeAll();
});

test("Battle 5: Real api-client.ts enforces BYOK provider isolation, DeepSeek host routing, and AbortSignal cancellation", async () => {
  const prevFetch = globalThis.fetch;
  const recordedRequests: Array<{ url: string; body: Record<string, unknown> }> =
    [];

  try {
    setActiveClientAIModels([]);
    const customSettings = createEmptyCanvasAISettings();
    customSettings.providers.openai = {
      enabled: true,
      apiKey: "sk-openai-secret",
    };
    customSettings.providers["openai-compatible"] = {
      enabled: true,
      apiKey: "sk-deepseek-secret",
      baseUrl: "https://api.deepseek.com/v1",
    };
    await saveCanvasAISettings(customSettings);

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal?.aborted) {
        const abortErr = new Error("Aborted");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      recordedRequests.push({ url, body });

      return new Response(
        JSON.stringify({
          success: true,
          data: { text: "expanded cinematic prompt" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    // 1. Explicit Google model must NEVER receive the OpenAI or DeepSeek BYOK key!
    const googleRes = await runCanvasPromptGenerate({
      nodeId: "p1",
      prompt: "sunset",
      modelKey: "google:gemini-2.5-flash",
    });
    assert.equal(googleRes.kind, "text");
    assert.equal(recordedRequests[0]?.url, "/api/ai/text");
    assert.equal(recordedRequests[0]?.body.modelRef, "google:gemini-2.5-flash");
    assert.equal(recordedRequests[0]?.body.override, undefined);

    // 2. Explicit DeepSeek compatible model receives ONLY the openai-compatible override
    await runCanvasTranslate({
      nodeId: "t1",
      text: "赛博朋克雨夜",
    });
    // Default text provider picks openai first since openai is enabled
    assert.equal(recordedRequests[1]?.body.modelRef, "openai:gpt-4o-mini");
    assert.deepEqual(recordedRequests[1]?.body.override, {
      apiKey: "sk-openai-secret",
    });

    // 2b. Explicit DeepSeek compatible model receives ONLY the openai-compatible override (with baseUrl)
    await runCanvasPromptGenerate({
      nodeId: "t2",
      prompt: "水墨山水",
      modelKey: "openai-compatible:deepseek-chat",
    });
    assert.equal(
      recordedRequests[2]?.body.modelRef,
      "openai-compatible:deepseek-chat"
    );
    assert.deepEqual(recordedRequests[2]?.body.override, {
      apiKey: "sk-deepseek-secret",
      baseUrl: "https://api.deepseek.com/v1",
    });

    // 3. Vision image_to_prompt passes data:image payload and respects AbortController
    const abortController = new AbortController();
    abortController.abort();
    await assert.rejects(
      () =>
        runCanvasImageToPrompt({
          nodeId: "v1",
          image: "data:image/png;base64,AAAA",
          instructionPrompt: "describe",
          modelKey: "openai:gpt-4o-mini",
          signal: abortController.signal,
        }),
      (err: Error) => err.name === "AbortError"
    );
  } finally {
    globalThis.fetch = prevFetch;
    await saveCanvasAISettings(createEmptyCanvasAISettings());
  }
});

test("Battle 5: Real /api/ai/* Next.js route handlers enforce CSRF/Origin guards, secret redaction, and Chinese validation errors", async () => {
  // 1. Cross-origin request to /api/ai/text is blocked with 403
  const crossOriginReq = new NextRequest("http://localhost:3000/api/ai/text", {
    method: "POST",
    headers: {
      Origin: "https://attacker.example.com",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ task: "translate", text: "hello" }),
  });
  const crossOriginRes = await postAITextRoute(crossOriginReq);
  assert.equal(crossOriginRes.status, 403);

  // 2. Simple form CSRF (text/plain) to /api/ai/image is blocked with 415
  const textPlainReq = new NextRequest("http://localhost:3000/api/ai/image", {
    method: "POST",
    headers: {
      Origin: "http://localhost:3000",
      "Content-Type": "text/plain",
    },
    body: "{}",
  });
  const textPlainRes = await postAIImageRoute(textPlainReq);
  assert.equal(textPlainRes.status, 415);

  // 3. Oversized prompt on /api/ai/image returns 400 with localized Chinese error (never raw English Zod)
  const oversizedPromptReq = new NextRequest(
    "http://localhost:3000/api/ai/image",
    {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        task: "image_generate",
        modelRef: "openai:gpt-image-1",
        prompt: "x".repeat(20_005),
      }),
    }
  );
  const oversizedRes = await postAIImageRoute(oversizedPromptReq);
  assert.equal(oversizedRes.status, 400);
  const oversizedJson = (await oversizedRes.json()) as { error?: string };
  assert.match(oversizedJson.error ?? "", /提示词内容过长/);
  assert.doesNotMatch(oversizedJson.error ?? "", /String must contain/);

  // 4. Same-origin GET /api/ai/config returns provider statuses and never exposes raw API keys
  const prevOpenAIKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "sk-top-secret-do-not-leak";
  try {
    const configReq = new NextRequest("http://localhost:3000/api/ai/config", {
      method: "GET",
      headers: {
        Host: "localhost:3000",
        Origin: "http://localhost:3000",
      },
    });
    const configRes = await getAIConfigRoute(configReq);
    assert.equal(configRes.status, 200);
    const rawConfigText = await configRes.text();
    assert.doesNotMatch(rawConfigText, /sk-top-secret-do-not-leak/);
    const parsedConfig = JSON.parse(rawConfigText) as {
      success: boolean;
      data: { providers: Array<{ providerId: string; hasServerKey: boolean }> };
    };
    assert.equal(parsedConfig.success, true);
    const openaiStatus = parsedConfig.data.providers.find(
      (p) => p.providerId === "openai"
    );
    assert.equal(openaiStatus?.hasServerKey, true);
  } finally {
    if (prevOpenAIKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = prevOpenAIKey;
    }
  }
});
