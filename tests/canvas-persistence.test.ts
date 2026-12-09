import assert from "node:assert/strict";
import test from "node:test";
import {
  CANVAS_SPACE_STATE_VERSION,
  buildCanvasAssetDraftStorageKey,
  buildCanvasStorageKey,
  parseCanvasAssetLocalDraft,
  parseCanvasState,
  serializeCanvasAssetLocalDraft,
  serializeCanvasState,
  type CanvasPersistedState,
} from "@/lib/canvas-space/persistence";
import {
  buildCanvasLegacyDataUrlMigrationPlan,
  applyCanvasLegacyDataUrlMigration,
} from "@/lib/canvas-space/legacy-image-migration";

const validState: CanvasPersistedState = {
  version: CANVAS_SPACE_STATE_VERSION,
  savedAt: "2026-05-05T00:00:00.000Z",
  nodes: [
    {
      id: "1",
      type: "image",
      position: { x: 10, y: 20 },
      data: {
        type: "image",
        sourceMode: "generate",
        prompt: "cat",
        width: 620,
        height: 540,
      },
    },
  ],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};

test("buildCanvasStorageKey scopes by user id", () => {
  assert.equal(
    buildCanvasStorageKey("user_123"),
    "ooxoo:canvas-space:v2:user:user_123"
  );
  assert.equal(buildCanvasStorageKey(null), "ooxoo:canvas-space:v2:anonymous");
  assert.equal(buildCanvasStorageKey("   "), "ooxoo:canvas-space:v2:anonymous");
});

test("buildCanvasAssetDraftStorageKey scopes drafts by asset id", () => {
  assert.equal(
    buildCanvasAssetDraftStorageKey(
      "ooxoo:canvas-space:v2:user:user_123",
      "asset_1"
    ),
    "ooxoo:canvas-space:v2:user:user_123:asset-draft:asset_1"
  );
});

test("serializeCanvasState stores version and valid JSON", () => {
  const serialized = serializeCanvasState({
    nodes: validState.nodes,
    edges: validState.edges,
    viewport: validState.viewport,
    now: () => new Date("2026-05-05T00:00:00.000Z"),
  });

  assert.deepEqual(JSON.parse(serialized), validState);
});

test("serializeCanvasState and parseCanvasState strip runtime extras", () => {
  const payload = {
    ...validState,
    nodes: [
      {
        ...validState.nodes[0],
        dragging: true,
        selected: true,
        measured: { width: 100, height: 80 },
      },
    ],
    edges: [
      {
        id: "edge-1",
        source: "1",
        target: "2",
        sourceHandle: "source",
        targetHandle: null,
        type: "smoothstep",
        data: { label: "link" },
        markerEnd: { type: "arrowclosed" },
      },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
  };

  const expected = {
    ...validState,
    edges: [
      {
        id: "edge-1",
        source: "1",
        target: "2",
        sourceHandle: "source",
        targetHandle: null,
        type: "smoothstep",
        data: { label: "link" },
      },
    ],
  };

  assert.deepEqual(
    JSON.parse(
      serializeCanvasState({
        nodes: payload.nodes,
        edges: payload.edges,
        viewport: payload.viewport,
        now: () => new Date("2026-05-05T00:00:00.000Z"),
      })
    ),
    expected
  );
  assert.deepEqual(parseCanvasState(JSON.stringify(payload)), expected);
});

test("serializeCanvasState replaces asset-backed data urls with lightweight image refs", () => {
  const imageAsset = {
    mediaAssetId: "media-1",
    imageUrl: "https://cdn.example.com/media-1.png",
    thumbnailUrl: "https://cdn.example.com/media-1-thumb.jpg",
    resolvedAt: "2026-06-13T10:00:00.000Z",
  };
  const sourceImageAsset = {
    mediaAssetId: "media-source",
    imageUrl: "https://cdn.example.com/source.png",
  };
  const localImageAsset = {
    mediaAssetId: "media-local",
    imageUrl: "https://cdn.example.com/local.png",
  };
  const frozenOutputAsset = {
    mediaAssetId: "media-frozen",
    imageUrl: "https://cdn.example.com/frozen.png",
  };
  const serialized = serializeCanvasState({
    nodes: [
      {
        id: "image-asset-1",
        type: "imageAsset",
        position: { x: 0, y: 0 },
        data: {
          type: "imageAsset",
          imageSrc: "data:image/png;base64,PRIMARY",
          image: "data:image/png;base64,PRIMARY",
          preview: "data:image/png;base64,PRIMARY",
          imageAsset,
          images: [
            {
              id: "stack-1",
              imageSrc: "data:image/png;base64,PRIMARY",
              imageAsset,
            },
          ],
        },
      },
      {
        id: "tools-1",
        type: "imageTools",
        position: { x: 320, y: 0 },
        data: {
          sourceImage: "data:image/png;base64,SOURCE",
          sourceImageAsset,
          localImage: "data:image/png;base64,LOCAL",
          localImageAsset,
          frozenOutputKind: "image",
          frozenOutput: "data:image/png;base64,FROZEN",
          frozenOutputAsset,
        },
      },
    ],
    edges: [],
    now: () => new Date("2026-06-13T10:00:00.000Z"),
  });

  const parsed = JSON.parse(serialized) as CanvasPersistedState;
  const imageData = parsed.nodes[0]?.data as Record<string, unknown>;
  const images = imageData.images as Array<Record<string, unknown>>;
  const toolsData = parsed.nodes[1]?.data as Record<string, unknown>;

  assert.equal(imageData.imageSrc, "idb://media/media-1");
  assert.equal(imageData.image, "idb://media/media-1");
  assert.equal(imageData.preview, "idb://media/media-1");
  assert.equal(images[0]?.imageSrc, "idb://media/media-1");
  assert.equal(toolsData.sourceImage, "idb://media/media-source");
  assert.equal(toolsData.localImage, "idb://media/media-local");
  assert.equal(toolsData.frozenOutput, "idb://media/media-frozen");
  assert.doesNotMatch(serialized, /data:image\/png;base64/);
});

test("legacy data url migration plans assetless image fields without blocking parse", () => {
  const nodes = [
    {
      id: "legacy-image",
      type: "imageAsset",
      position: { x: 0, y: 0 },
      data: {
        imageSrc: "data:image/png;base64,PRIMARY",
        image: "data:image/png;base64,PRIMARY",
        preview: "data:image/png;base64,PRIMARY",
        images: [
          {
            id: "stack-1",
            imageSrc: "data:image/png;base64,STACK",
          },
        ],
      },
    },
    {
      id: "tools-1",
      type: "imageTools",
      position: { x: 320, y: 0 },
      data: {
        localImage: "data:image/png;base64,LOCAL",
        imageSrc: "https://cdn.example.com/already-light.png",
      },
    },
  ];

  const plan = buildCanvasLegacyDataUrlMigrationPlan(nodes);

  assert.deepEqual(
    plan.map((item) => ({
      nodeId: item.nodeId,
      dataUrl: item.dataUrl,
      fileName: item.fileName,
    })),
    [
      {
        nodeId: "legacy-image",
        dataUrl: "data:image/png;base64,PRIMARY",
        fileName: "legacy-image.png",
      },
      {
        nodeId: "legacy-image",
        dataUrl: "data:image/png;base64,STACK",
        fileName: "legacy-image-stack-1.png",
      },
      {
        nodeId: "tools-1",
        dataUrl: "data:image/png;base64,LOCAL",
        fileName: "tools-1-local.png",
      },
    ]
  );
});

test("legacy data url migration applies archived refs only to matching unchanged fields", () => {
  const nodes = [
    {
      id: "legacy-image",
      type: "imageAsset",
      position: { x: 0, y: 0 },
      data: {
        imageSrc: "data:image/png;base64,PRIMARY",
        image: "data:image/png;base64,PRIMARY",
        preview: "data:image/png;base64,PRIMARY",
        images: [
          {
            id: "stack-1",
            imageSrc: "data:image/png;base64,STACK",
          },
        ],
      },
    },
  ];
  const plan = buildCanvasLegacyDataUrlMigrationPlan(nodes);
  const migrated = applyCanvasLegacyDataUrlMigration({
    nodes,
    item: plan[0]!,
    archived: {
      imageUrl: "https://cdn.example.com/primary.png",
      imageAsset: {
        mediaAssetId: "media-primary",
        imageUrl: "https://cdn.example.com/primary.png",
      },
      width: 1200,
      height: 800,
      mimeType: "image/png",
      bytes: 4096,
    },
  });
  const data = migrated[0]?.data as Record<string, unknown>;
  const images = data.images as Array<Record<string, unknown>>;

  assert.equal(data.imageSrc, "https://cdn.example.com/primary.png");
  assert.equal(data.image, "https://cdn.example.com/primary.png");
  assert.equal(data.preview, "https://cdn.example.com/primary.png");
  assert.deepEqual(data.imageAsset, {
    mediaAssetId: "media-primary",
    imageUrl: "https://cdn.example.com/primary.png",
  });
  assert.equal(images[0]?.imageSrc, "data:image/png;base64,STACK");
});

test("parseCanvasState migrates legacy upload image nodes but rejects unsupported legacy types", () => {
  const legacyGenerateState = {
    ...validState,
    nodes: [
      {
        id: "generate-1",
        type: "imageGenerator",
        position: { x: 0, y: 0 },
        data: { prompt: "cat" },
      },
    ],
  } satisfies CanvasPersistedState;

  const legacyUploadState = {
    ...validState,
    nodes: [
      {
        id: "upload-1",
        type: "image",
        position: { x: 0, y: 0 },
        data: {
          type: "image",
          sourceMode: "upload",
          label: "Legacy upload",
          imageSrc: "data:image/png;base64,abc",
        },
      },
    ],
  } satisfies CanvasPersistedState;

  const legacyStaticImageState = {
    ...validState,
    nodes: [
      {
        id: "frame-1",
        type: "staticImage",
        position: { x: 0, y: 0 },
        data: {
          type: "staticImage",
          label: "Legacy frame",
          imageSrc: "data:image/png;base64,abc",
        },
      },
    ],
  } satisfies CanvasPersistedState;

  assert.equal(parseCanvasState(JSON.stringify(legacyGenerateState)), null);
  assert.deepEqual(parseCanvasState(JSON.stringify(legacyUploadState)), {
    ...legacyUploadState,
    nodes: [
      {
        id: "upload-1",
        type: "imageAsset",
        position: { x: 0, y: 0 },
        data: {
          type: "imageAsset",
          label: "Legacy upload",
          imageSrc: "data:image/png;base64,abc",
        },
      },
    ],
  });
  assert.equal(parseCanvasState(JSON.stringify(legacyStaticImageState)), null);
  assert.equal(
    parseCanvasState(
      JSON.stringify({
        ...validState,
        nodes: [
          {
            id: "upload-2",
            type: "uploadedImage",
            position: { x: 0, y: 0 },
            data: { imageSrc: "data:image/png;base64,abc" },
          },
        ],
      })
    ),
    null
  );
  assert.equal(
    parseCanvasState(
      JSON.stringify({
        ...validState,
        nodes: [
          {
            id: "image-1",
            type: "image",
            position: { x: 200, y: 0 },
            data: { prompt: "missing mode" },
          },
        ],
      })
    ),
    null
  );
});

test("parseCanvasState rejects zero or negative viewport zoom", () => {
  assert.equal(
    parseCanvasState(
      JSON.stringify({ ...validState, viewport: { x: 0, y: 0, zoom: 0 } })
    ),
    null
  );
  assert.equal(
    parseCanvasState(
      JSON.stringify({ ...validState, viewport: { x: 0, y: 0, zoom: -1 } })
    ),
    null
  );
  assert.equal(
    parseCanvasState(JSON.stringify({ ...validState, viewport: null })),
    null
  );
});

test("parseCanvasState rejects invalid payloads without throwing", () => {
  assert.equal(parseCanvasState("not-json"), null);
  assert.equal(parseCanvasState(JSON.stringify({ version: 999 })), null);
  assert.equal(
    parseCanvasState(JSON.stringify({ ...validState, nodes: "bad" })),
    null
  );
});

test("parseCanvasState returns valid saved state", () => {
  assert.deepEqual(parseCanvasState(JSON.stringify(validState)), validState);
});

test("canvas asset local draft round trips valid state", () => {
  const serialized = serializeCanvasAssetLocalDraft({
    assetId: "asset_1",
    baseVersionNumber: 3,
    state: validState,
    now: () => new Date("2026-05-05T01:02:03.000Z"),
  });

  assert.deepEqual(parseCanvasAssetLocalDraft(serialized, "asset_1"), {
    schemaVersion: 2,
    assetId: "asset_1",
    baseVersionNumber: 3,
    updatedAt: "2026-05-05T01:02:03.000Z",
    state: validState,
  });
});

test("parseCanvasAssetLocalDraft rejects another asset draft", () => {
  const serialized = serializeCanvasAssetLocalDraft({
    assetId: "asset_1",
    baseVersionNumber: 3,
    state: validState,
    now: () => new Date("2026-05-05T01:02:03.000Z"),
  });

  assert.equal(parseCanvasAssetLocalDraft(serialized, "asset_2"), null);
});

test("parseCanvasAssetLocalDraft rejects invalid draft metadata", () => {
  assert.equal(
    parseCanvasAssetLocalDraft(
      JSON.stringify({
        schemaVersion: 999,
        assetId: "asset_1",
        baseVersionNumber: 1,
        updatedAt: "2026-05-05T01:02:03.000Z",
        state: validState,
      }),
      "asset_1"
    ),
    null
  );
  assert.equal(
    parseCanvasAssetLocalDraft(
      JSON.stringify({
        schemaVersion: 2,
        assetId: "asset_1",
        baseVersionNumber: -1,
        updatedAt: "2026-05-05T01:02:03.000Z",
        state: validState,
      }),
      "asset_1"
    ),
    null
  );
});
