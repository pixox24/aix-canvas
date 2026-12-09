import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createCanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import type { CanvasPersistedState } from "@/lib/canvas-space/persistence";
import { LocalBlobManager } from "@/lib/local-store/blob-manager";
import {
  buildCanvasExportFilename,
  buildCanvasZipArchive,
  parseAndImportCanvasFile,
} from "@/lib/local-store/bundle-io";
import {
  CANVAS_ZIP_MANIFEST_SCHEMA,
  CANVAS_ZIP_MANIFEST_VERSION,
  type LocalMediaBlobRecord,
} from "@/lib/local-store/types";
import {
  assertSafeZipEntryPath,
  computeBytesCrc32,
  createZipArchiveBlob,
  isZipArchiveBlob,
  readZipArchiveEntries,
} from "@/lib/local-store/zip-archive";
import { resolveCanvasLodImageSrc } from "@/components/canvas-space/useCanvasViewportLod";

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

function makeSampleState(mediaId: string): CanvasPersistedState {
  return {
    version: 2,
    nodes: [
      {
        id: "node-img-1",
        type: "imageAsset",
        position: { x: 120, y: 240 },
        data: {
          imageSrc: `idb://media/${mediaId}`,
          imageAsset: {
            mediaAssetId: mediaId,
            imageUrl: `idb://media/${mediaId}`,
            thumbnailUrl: `idb://media/${mediaId}/thumb`,
          },
          images: [
            {
              id: "item-1",
              imageSrc: `idb://media/${mediaId}`,
              width: 2048,
              height: 2048,
              imageAsset: {
                mediaAssetId: mediaId,
                imageUrl: `idb://media/${mediaId}`,
                thumbnailUrl: `idb://media/${mediaId}/thumb`,
              },
            },
          ],
        },
      },
    ],
    edges: [],
    groups: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    savedAt: new Date().toISOString(),
  };
}

// Build a single-entry Deflate (method=8) ZIP archive buffer to verify Finder/CLI re-zipped compatibility
function buildDeflatedZipBytes(path: string, rawBytes: Uint8Array): Uint8Array {
  const nameBytes = new TextEncoder().encode(path);
  const compressed = new Uint8Array(deflateRawSync(rawBytes));
  const crc = computeBytesCrc32(rawBytes);

  const localHeader = new Uint8Array(30 + nameBytes.byteLength);
  const lv = new DataView(localHeader.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(6, 0x0800, true);
  lv.setUint16(8, 8, true); // method = 8 (Deflate)
  lv.setUint32(14, crc, true);
  lv.setUint32(18, compressed.byteLength, true);
  lv.setUint32(22, rawBytes.byteLength, true);
  lv.setUint16(26, nameBytes.byteLength, true);
  localHeader.set(nameBytes, 30);

  const cdOffset = localHeader.byteLength + compressed.byteLength;
  const cdHeader = new Uint8Array(46 + nameBytes.byteLength);
  const cv = new DataView(cdHeader.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0x0800, true);
  cv.setUint16(10, 8, true); // Deflate
  cv.setUint32(16, crc, true);
  cv.setUint32(20, compressed.byteLength, true);
  cv.setUint32(24, rawBytes.byteLength, true);
  cv.setUint16(28, nameBytes.byteLength, true);
  cv.setUint32(42, 0, true);
  cdHeader.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, cdHeader.byteLength, true);
  ev.setUint32(16, cdOffset, true);

  const out = new Uint8Array(
    localHeader.byteLength +
      compressed.byteLength +
      cdHeader.byteLength +
      eocd.byteLength
  );
  let pos = 0;
  out.set(localHeader, pos);
  pos += localHeader.byteLength;
  out.set(compressed, pos);
  pos += compressed.byteLength;
  out.set(cdHeader, pos);
  pos += cdHeader.byteLength;
  out.set(eocd, pos);
  return out;
}

test("Battle 3: Canvas components eliminate global useEdges() subscriptions and pixel-position invalidations", () => {
  const canvasSpaceDir = join(process.cwd(), "components", "canvas-space");
  const allFiles = collectSourceFiles(canvasSpaceDir);

  const globalUseEdgesOffenders = allFiles.filter((filePath) => {
    const content = readFileSync(filePath, "utf8");
    return /\buseEdges\s*\(/.test(content);
  });

  assert.deepEqual(
    globalUseEdgesOffenders,
    [],
    "No canvas component or hook should subscribe to global useEdges()"
  );

  // Verify O(1) handle lookup and O(1) unselected toolbar visibility
  const portHandleSrc = readFileSync(
    join(canvasSpaceDir, "CanvasPortHandle.tsx"),
    "utf8"
  );
  assert.match(portHandleSrc, /useCanvasHandleConnected/);

  const toolbarVisSrc = readFileSync(
    join(canvasSpaceDir, "useCanvasNodeToolbarVisibility.ts"),
    "utf8"
  );
  assert.match(toolbarVisSrc, /if \(!selected\) \{\s*return false;\s*\}/);
  assert.doesNotMatch(toolbarVisSrc, /\.filter\(/);

  // Verify ordered image inputs no longer compare raw node position.x / position.y
  const orderedInputsSrc = readFileSync(
    join(canvasSpaceDir, "useCanvasOrderedImageInputs.ts"),
    "utf8"
  );
  assert.doesNotMatch(orderedInputsSrc, /position\?\.x/);
  assert.doesNotMatch(orderedInputsSrc, /position\?\.y/);
  assert.match(orderedInputsSrc, /areOrderedItemsEqual/);

  // Verify preflight BFS walks connectionLookup and skips when localImage exists
  const preflightSrc = readFileSync(
    join(canvasSpaceDir, "nodes", "image-source-preflight.ts"),
    "utf8"
  );
  assert.match(preflightSrc, /connectionLookup\.get/);
  assert.doesNotMatch(preflightSrc, /getActiveCanvasEdges\(state\.edges\)/);
});

test("Battle 3: Low-detail LOD resolves 320px thumbnails safely without corrupting natural dimensions", () => {
  const primaryUrl = "blob:http://localhost/full-4k-1";
  const thumbUrl = "blob:http://localhost/thumb-320-1";

  // Full detail returns full-res image
  assert.equal(
    resolveCanvasLodImageSrc(
      primaryUrl,
      {
        mediaAssetId: "m-lod-1",
        imageUrl: primaryUrl,
        thumbnailUrl: thumbUrl,
      },
      false
    ),
    primaryUrl
  );

  // Low detail returns hydrated live thumbnail URL
  assert.equal(
    resolveCanvasLodImageSrc(
      primaryUrl,
      {
        mediaAssetId: "m-lod-1",
        imageUrl: primaryUrl,
        thumbnailUrl: thumbUrl,
      },
      true
    ),
    thumbUrl
  );

  // Never leaks unhydrated idb://media/... URIs into <img src>
  assert.equal(
    resolveCanvasLodImageSrc(
      primaryUrl,
      {
        mediaAssetId: "m-unhydrated",
        imageUrl: "idb://media/m-unhydrated",
        thumbnailUrl: "idb://media/m-unhydrated/thumb",
      },
      true
    ),
    primaryUrl
  );

  // Verify CanvasImageStackPreview suppresses onLoad dimension measurement while using LOD thumbnail
  const stackPreviewSrc = readFileSync(
    join(
      process.cwd(),
      "components",
      "canvas-space",
      "CanvasImageStackPreview.tsx"
    ),
    "utf8"
  );
  assert.match(
    stackPreviewSrc,
    /onLoad=\{isUsingLodThumbnail \? undefined : onPrimaryLoad\}/
  );

  // Verify LocalBlobManager getCachedMediaUrl("thumb") works without original URL allocation
  const prevCreate = URL.createObjectURL;
  const prevRevoke = URL.revokeObjectURL;
  let counter = 0;
  URL.createObjectURL = () => `blob:test-lod-${++counter}`;
  URL.revokeObjectURL = () => {};
  try {
    const manager = new LocalBlobManager();
    const tUrl = manager.registerThumbnailBlob(
      "m-thumb",
      new Blob(["webp"], { type: "image/webp" })
    );
    assert.equal(manager.getCachedMediaUrl("m-thumb", "thumb"), tUrl);
    assert.equal(manager.getCachedMediaUrl("m-thumb", "original"), null);
  } finally {
    URL.createObjectURL = prevCreate;
    URL.revokeObjectURL = prevRevoke;
  }
});

test("Battle 3: Streaming .canvas.zip archive round-trips binary media, thumbnails, metadata, and remaps IDs", async () => {
  assert.equal(
    buildCanvasExportFilename("分镜工程 V2", "zip"),
    "分镜工程-V2.canvas.zip"
  );

  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
  ]);
  const webpBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x08, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);

  const mediaRecords = new Map<string, LocalMediaBlobRecord>([
    [
      "orig-media-1",
      {
        id: "orig-media-1",
        blob: new Blob([pngBytes], { type: "image/png" }),
        thumbnailBlob: new Blob([webpBytes], { type: "image/webp" }),
        mimeType: "image/png",
        width: 2048,
        height: 2048,
        byteSize: pngBytes.byteLength,
        fileName: "hero-shot.png",
        source: "generated",
        prompt: "A futuristic orbital station",
        modelName: "GPT Image 1",
        createdAt: "2026-12-04T00:00:00.000Z",
      },
    ],
  ]);

  const snapshot = createCanvasCloudSnapshot(makeSampleState("orig-media-1"));
  const { zipBlob, embeddedMediaCount } = await buildCanvasZipArchive({
    name: "太空概念画板",
    description: "ZIP binary bundle test",
    coverMediaId: "orig-media-1",
    snapshot,
    loadMediaBlob: async (id) => mediaRecords.get(id) ?? null,
  });

  assert.equal(embeddedMediaCount, 1);
  assert.equal(await isZipArchiveBlob(zipBlob), true);

  // Verify raw entries inside ZIP
  const entries = await readZipArchiveEntries(zipBlob);
  assert.equal(entries.has("manifest.json"), true);
  assert.equal(entries.has("media/orig-media-1.png"), true);
  assert.equal(entries.has("media/orig-media-1.thumb.webp"), true);

  let savedBlobInfo: {
    size: number;
    hasThumb: boolean;
    width: number | null;
    prompt: string | null;
    modelName: string | null;
  } | null = null;

  const imported = await parseAndImportCanvasFile(zipBlob, {
    saveEmbeddedMedia: async () => {
      throw new Error("ZIP import should not use Base64 dataUrl path");
    },
    saveMediaBlobEntry: async (entry) => {
      savedBlobInfo = {
        size: entry.blob.size,
        hasThumb: Boolean(entry.thumbnailBlob && entry.thumbnailBlob.size > 0),
        width: entry.width ?? null,
        prompt: entry.prompt ?? null,
        modelName: entry.modelName ?? null,
      };
      return { id: "new-media-777" };
    },
  });

  assert.equal(imported.name, "太空概念画板");
  assert.equal(imported.description, "ZIP binary bundle test");
  assert.equal(imported.importedMediaCount, 1);
  assert.equal(imported.coverMediaId, "new-media-777");
  assert.deepEqual(savedBlobInfo, {
    size: pngBytes.byteLength,
    hasThumb: true,
    width: 2048,
    prompt: "A futuristic orbital station",
    modelName: "GPT Image 1",
  });

  const remappedNode = imported.snapshot.state.nodes[0]!.data!;
  assert.equal(remappedNode.imageSrc, "idb://media/new-media-777");
  assert.equal(
    (remappedNode.imageAsset as { mediaAssetId: string }).mediaAssetId,
    "new-media-777"
  );
  assert.equal(
    (remappedNode.imageAsset as { thumbnailUrl: string }).thumbnailUrl,
    "idb://media/new-media-777/thumb"
  );

  // Also verify parseAndImportCanvasFile still transparently imports legacy JSON files
  const legacyJsonBlob = new Blob(
    [JSON.stringify(createCanvasCloudSnapshot(makeSampleState("m-legacy")))],
    { type: "application/json" }
  );
  const legacyImported = await parseAndImportCanvasFile(legacyJsonBlob, {
    fallbackName: "旧版JSON画布",
    saveEmbeddedMedia: async () => ({ id: "unused" }),
    saveMediaBlobEntry: async () => ({ id: "unused" }),
  });
  assert.equal(legacyImported.name, "旧版JSON画布");
  assert.equal(legacyImported.snapshot.state.nodes.length, 1);
});

test("Battle 3: ZIP reader supports Deflate (method=8) and blocks Zip-Slip, CRC corruption, and disguised SVG XSS", async () => {
  // 1. Zip-Slip path traversal rejected
  assert.throws(() => assertSafeZipEntryPath("../etc/passwd"), /相对路径/);
  assert.throws(() => assertSafeZipEntryPath("/abs/path.png"), /非法路径/);
  assert.throws(() => assertSafeZipEntryPath("media/../../evil.png"), /相对路径/);

  // 2. Deflate-compressed (method=8) manifest.json imports cleanly
  const manifestObj = {
    schema: CANVAS_ZIP_MANIFEST_SCHEMA,
    version: CANVAS_ZIP_MANIFEST_VERSION,
    exportedAt: "2026-12-04T00:00:00.000Z",
    project: {
      name: "Finder Re-Zipped Canvas",
      description: null,
      coverMediaId: null,
    },
    snapshot: createCanvasCloudSnapshot(makeSampleState("m-1")),
  };
  const deflatedZip = new Blob(
    [
      buildDeflatedZipBytes(
        "manifest.json",
        new TextEncoder().encode(JSON.stringify(manifestObj))
      ) as BlobPart,
    ],
    { type: "application/zip" }
  );

  const importedDeflated = await parseAndImportCanvasFile(deflatedZip, {
    saveEmbeddedMedia: async () => ({ id: "unused" }),
    saveMediaBlobEntry: async () => ({ id: "unused" }),
  });
  assert.equal(importedDeflated.name, "Finder Re-Zipped Canvas");

  // 3. Corrupted payload fails CRC32 verification
  const validZip = await createZipArchiveBlob([
    {
      path: "manifest.json",
      data: new TextEncoder().encode(JSON.stringify(manifestObj)),
    },
  ]);
  const tamperedBytes = new Uint8Array(await validZip.arrayBuffer());
  // Flip a byte inside the stored manifest payload (after 30 + 13 = 43 byte local header)
  tamperedBytes[45] = tamperedBytes[45]! ^ 0xff;
  const tamperedZip = new Blob([tamperedBytes], { type: "application/zip" });
  await assert.rejects(
    () =>
      parseAndImportCanvasFile(tamperedZip, {
        saveEmbeddedMedia: async () => ({ id: "unused" }),
        saveMediaBlobEntry: async () => ({ id: "unused" }),
      }),
    /CRC32/
  );

  // 4. Disguised SVG payload inside media/evil.png is blocked by magic-header guard
  const maliciousManifest = {
    ...manifestObj,
    mediaManifest: {
      "m-1": {
        id: "m-1",
        entryPath: "media/evil.png",
        mimeType: "image/png",
        fileName: "evil.png",
        width: 100,
        height: 100,
        source: "upload",
      },
    },
  };
  const disguisedSvgZip = await createZipArchiveBlob([
    {
      path: "manifest.json",
      data: new TextEncoder().encode(JSON.stringify(maliciousManifest)),
    },
    {
      path: "media/evil.png",
      data: new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'
      ),
    },
  ]);
  await assert.rejects(
    () =>
      parseAndImportCanvasFile(disguisedSvgZip, {
        saveEmbeddedMedia: async () => ({ id: "unused" }),
        saveMediaBlobEntry: async () => ({ id: "unused" }),
      }),
    /SVG\/HTML/
  );
});
