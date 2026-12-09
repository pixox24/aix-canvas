import assert from "node:assert/strict";
import test from "node:test";
import { createCanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import { sanitizeCanvasNodeDataForPersistence } from "@/lib/canvas-space/image-persistence";
import {
  CANVAS_SPACE_STATE_VERSION,
  type CanvasPersistedState,
} from "@/lib/canvas-space/persistence";
import { LocalBlobManager } from "@/lib/local-store/blob-manager";
import {
  buildCanvasExportFile,
  buildCanvasExportFilename,
  parseAndImportCanvasBundle,
} from "@/lib/local-store/bundle-io";
import {
  collectReferencedMediaIds,
  dehydrateCanvasState,
  dehydrateCanvasStateSync,
  hydrateCanvasState,
  remapMediaIdsInCanvasState,
} from "@/lib/local-store/state-hydration";
import {
  buildIdbMediaUri,
  CANVAS_EXPORT_SCHEMA,
  parseIdbMediaUri,
  type LocalMediaBlobRecord,
} from "@/lib/local-store/types";

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function createSampleState(
  nodes: CanvasPersistedState["nodes"]
): CanvasPersistedState {
  return {
    version: CANVAS_SPACE_STATE_VERSION,
    savedAt: "2026-12-03T07:00:00.000Z",
    nodes,
    edges: [
      {
        id: "e-1",
        source: "n-1",
        target: "n-2",
      },
    ],
    viewport: { x: 10, y: 20, zoom: 1.25 },
    groups: [],
  };
}

test("idb://media URI builder and parser handle original, thumb, and invalid inputs", () => {
  const original = buildIdbMediaUri("media-123");
  const thumb = buildIdbMediaUri("media-123", "thumb");

  assert.equal(original, "idb://media/media-123");
  assert.equal(thumb, "idb://media/media-123/thumb");
  assert.deepEqual(parseIdbMediaUri(original), {
    mediaId: "media-123",
    variant: "original",
  });
  assert.deepEqual(parseIdbMediaUri(thumb), {
    mediaId: "media-123",
    variant: "thumb",
  });
  assert.equal(parseIdbMediaUri("https://example.com/a.png"), null);
  assert.equal(parseIdbMediaUri("idb://media/"), null);
  assert.equal(parseIdbMediaUri(null), null);
});

test("LocalBlobManager caches forward/reverse ObjectURLs and revokes cleanly", async () => {
  let fetchCount = 0;
  const blob = new Blob(["hello"], { type: "image/png" });
  const thumbBlob = new Blob(["thumb"], { type: "image/webp" });

  const manager = new LocalBlobManager(async (mediaId) => {
    fetchCount += 1;
    if (mediaId !== "m-1") return null;
    return {
      id: "m-1",
      blob,
      thumbnailBlob: thumbBlob,
      mimeType: "image/png",
      width: 100,
      height: 100,
      byteSize: blob.size,
      fileName: "demo.png",
      source: "upload",
      createdAt: "2026-12-03T07:00:00.000Z",
    } satisfies LocalMediaBlobRecord;
  });

  const url1 = await manager.resolveMediaUrl("m-1", "original");
  const url2 = await manager.resolveMediaUrl("m-1", "original");
  const thumbUrl = await manager.resolveMediaUrl("m-1", "thumb");

  assert.ok(url1 && url1.startsWith("blob:"));
  assert.equal(url1, url2);
  assert.ok(thumbUrl && thumbUrl.startsWith("blob:"));
  assert.notEqual(url1, thumbUrl);
  assert.equal(fetchCount, 1);

  assert.deepEqual(manager.lookupManagedObjectUrl(url1), {
    mediaId: "m-1",
    variant: "original",
  });
  assert.deepEqual(manager.lookupManagedObjectUrl(thumbUrl), {
    mediaId: "m-1",
    variant: "thumb",
  });

  const resolvedFromUri = await manager.resolveUri("idb://media/m-1/thumb");
  assert.equal(resolvedFromUri, thumbUrl);

  manager.revokeMedia("m-1");
  assert.equal(manager.lookupManagedObjectUrl(url1), null);
  assert.equal(manager.getCachedMediaUrl("m-1"), null);
});

test("dehydrateCanvasState reuses managed blob URLs without re-archiving and archives new data URLs once", async () => {
  let archiveCalls = 0;
  const managedUrl = "blob:http://localhost/existing-media-1";

  const state = createSampleState([
    {
      id: "n-1",
      type: "imageAsset",
      position: { x: 0, y: 0 },
      data: {
        imageSrc: managedUrl,
        imageAsset: {
          mediaAssetId: "media-existing",
          imageUrl: managedUrl,
          thumbnailUrl: "blob:http://localhost/existing-thumb-1",
        },
        images: [
          {
            id: "stack-1",
            imageSrc: managedUrl,
            imageAsset: {
              mediaAssetId: "media-existing",
              imageUrl: managedUrl,
            },
          },
          {
            id: "stack-2",
            imageSrc: SAMPLE_PNG_DATA_URL,
            fileName: "new-upload.png",
          },
        ],
      },
    },
    {
      id: "n-2",
      type: "imageEdit",
      position: { x: 400, y: 0 },
      data: {
        sourceImages: [SAMPLE_PNG_DATA_URL, managedUrl],
      },
    },
  ]);

  const result = await dehydrateCanvasState(state, {
    lookupManagedUrl: (url) => {
      if (url === managedUrl) {
        return { mediaId: "media-existing", variant: "original" };
      }
      if (url === "blob:http://localhost/existing-thumb-1") {
        return { mediaId: "media-existing", variant: "thumb" };
      }
      return null;
    },
    archiveImage: async () => {
      archiveCalls += 1;
      return {
        mediaAssetId: `media-new-${archiveCalls}`,
        liveImageUrl: `blob:http://localhost/new-${archiveCalls}`,
        liveThumbnailUrl: `blob:http://localhost/new-thumb-${archiveCalls}`,
      };
    },
  });

  // SAMPLE_PNG_DATA_URL appeared twice across nodes, but should only be archived ONCE.
  assert.equal(archiveCalls, 1);
  assert.equal(result.archivedCount, 1);

  const node1Data = result.state.nodes[0]!.data!;
  assert.equal(node1Data.imageSrc, "idb://media/media-existing");
  assert.equal(
    (node1Data.imageAsset as { imageUrl: string }).imageUrl,
    "idb://media/media-existing"
  );

  const stackItems = node1Data.images as Array<Record<string, unknown>>;
  assert.equal(stackItems[0]!.imageSrc, "idb://media/media-existing");
  assert.equal(stackItems[1]!.imageSrc, "idb://media/media-new-1");
  assert.equal(
    (stackItems[1]!.imageAsset as { mediaAssetId: string }).mediaAssetId,
    "media-new-1"
  );

  const node2Data = result.state.nodes[1]!.data!;
  assert.deepEqual(node2Data.sourceImages, [
    "idb://media/media-new-1",
    "idb://media/media-existing",
  ]);
});

test("sanitizeCanvasNodeDataForPersistence and dehydrateCanvasStateSync keep persisted drafts free of blob URLs", () => {
  const liveBlob = "blob:http://localhost/live-99";
  const liveThumb = "blob:http://localhost/live-99-thumb";

  const sanitized = sanitizeCanvasNodeDataForPersistence({
    imageSrc: liveBlob,
    imageAsset: {
      mediaAssetId: "media-99",
      imageUrl: liveBlob,
      thumbnailUrl: liveThumb,
    },
  }) as Record<string, unknown>;

  assert.equal(sanitized.imageSrc, "idb://media/media-99");
  assert.equal(
    (sanitized.imageAsset as { imageUrl: string }).imageUrl,
    "idb://media/media-99"
  );
  assert.equal(
    (sanitized.imageAsset as { thumbnailUrl: string }).thumbnailUrl,
    "idb://media/media-99/thumb"
  );

  const syncDehydrated = dehydrateCanvasStateSync(
    createSampleState([
      {
        id: "n-1",
        type: "imageAsset",
        position: { x: 0, y: 0 },
        data: { imageSrc: liveBlob },
      },
    ]),
    (url) =>
      url === liveBlob ? { mediaId: "media-99", variant: "original" } : null
  );
  assert.equal(syncDehydrated.nodes[0]!.data!.imageSrc, "idb://media/media-99");
});

test("hydrateCanvasState resolves all idb:// URIs to live URLs with deduplication", async () => {
  const calls: string[] = [];
  const persisted = createSampleState([
    {
      id: "n-1",
      type: "imageAsset",
      position: { x: 0, y: 0 },
      data: {
        imageSrc: "idb://media/m-1",
        imageAsset: {
          mediaAssetId: "m-1",
          imageUrl: "idb://media/m-1",
          thumbnailUrl: "idb://media/m-1/thumb",
        },
        images: [{ id: "i-1", imageSrc: "idb://media/m-1" }],
      },
    },
  ]);

  const hydrated = await hydrateCanvasState(persisted, async (uri) => {
    calls.push(uri);
    return uri.endsWith("/thumb")
      ? "blob:http://localhost/hydrated-m-1-thumb"
      : "blob:http://localhost/hydrated-m-1";
  });

  const data = hydrated.nodes[0]!.data!;
  assert.equal(data.imageSrc, "blob:http://localhost/hydrated-m-1");
  assert.equal(
    (data.imageAsset as { imageUrl: string }).imageUrl,
    "blob:http://localhost/hydrated-m-1"
  );
  assert.equal(
    (data.imageAsset as { thumbnailUrl: string }).thumbnailUrl,
    "blob:http://localhost/hydrated-m-1-thumb"
  );
  assert.equal(calls.length, 2); // 1 for original, 1 for thumb
});

test("portable bundle export and import round-trips embedded media and remaps IDs cleanly", async () => {
  const snapshot = createCanvasCloudSnapshot(
    createSampleState([
      {
        id: "n-1",
        type: "imageAsset",
        position: { x: 100, y: 200 },
        data: {
          imageSrc: "idb://media/old-img-1",
          imageAsset: {
            mediaAssetId: "old-img-1",
            imageUrl: "idb://media/old-img-1",
            thumbnailUrl: "idb://media/old-img-1/thumb",
          },
        },
      },
    ])
  );

  assert.deepEqual(collectReferencedMediaIds(snapshot.state), ["old-img-1"]);

  // Lightweight export contains no embeddedMedia
  const lightweight = await buildCanvasExportFile({
    name: "故事分镜 / v1",
    snapshot,
    mode: "lightweight",
  });
  assert.equal(lightweight.embeddedMediaCount, 0);
  assert.equal(lightweight.file.schema, CANVAS_EXPORT_SCHEMA);
  assert.equal(lightweight.file.embeddedMedia, undefined);
  assert.equal(
    buildCanvasExportFilename("故事分镜 / v1", "lightweight"),
    "故事分镜-v1.canvas.json"
  );
  assert.equal(
    buildCanvasExportFilename("故事分镜 / v1", "bundle"),
    "故事分镜-v1.canvas.bundle.json"
  );

  // Portable bundle export embeds node media + cover
  const fakeBlobs = new Map<string, LocalMediaBlobRecord>([
    [
      "old-img-1",
      {
        id: "old-img-1",
        blob: new Blob(["img1"], { type: "image/png" }),
        thumbnailBlob: null,
        mimeType: "image/png",
        width: 512,
        height: 512,
        byteSize: 4,
        fileName: "scene.png",
        source: "upload",
        createdAt: "2026-12-03T07:00:00.000Z",
      },
    ],
  ]);

  const bundle = await buildCanvasExportFile({
    name: "故事分镜",
    coverMediaId: "old-img-1",
    snapshot,
    mode: "bundle",
    loadMediaBlob: async (id) => fakeBlobs.get(id) ?? null,
    encodeBlobAsDataUrl: async () => SAMPLE_PNG_DATA_URL,
  });

  assert.equal(bundle.embeddedMediaCount, 1);
  assert.ok(bundle.file.embeddedMedia?.["old-img-1"]);

  // Import bundle and verify fresh ID remapping
  let nextId = 0;
  const imported = await parseAndImportCanvasBundle(
    JSON.stringify(bundle.file),
    {
      saveEmbeddedMedia: async () => {
        nextId += 1;
        return { id: `fresh-media-${nextId}` };
      },
    }
  );

  assert.equal(imported.name, "故事分镜");
  assert.equal(imported.importedMediaCount, 1);
  assert.equal(imported.coverMediaId, "fresh-media-1");

  const importedNodeData = imported.snapshot.state.nodes[0]!.data!;
  assert.equal(importedNodeData.imageSrc, "idb://media/fresh-media-1");
  assert.equal(
    (importedNodeData.imageAsset as { mediaAssetId: string }).mediaAssetId,
    "fresh-media-1"
  );
  assert.equal(
    (importedNodeData.imageAsset as { thumbnailUrl: string }).thumbnailUrl,
    "idb://media/fresh-media-1/thumb"
  );

  // Also test pure remap helper directly
  const remapped = remapMediaIdsInCanvasState(
    imported.snapshot.state,
    new Map([["fresh-media-1", "final-id"]])
  );
  assert.equal(remapped.nodes[0]!.data!.imageSrc, "idb://media/final-id");
});
