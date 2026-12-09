import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  filterLocalMaterialItems,
  formatLocalBytesLabel,
  formatLocalTimelineGroup,
  groupLocalMaterialByTimeline,
  summarizeLocalMediaRecords,
  type LocalMaterialItem,
} from "@/lib/local-store/material-library";
import {
  notifyLocalMediaChanged,
  subscribeLocalMediaChanges,
} from "@/lib/local-store/media-store";

test("formatLocalTimelineGroup labels today, yesterday, same year, and prior years", () => {
  const now = new Date(2026, 11, 3, 16, 0, 0); // 2026-12-03 local time
  const today = new Date(2026, 11, 3, 9, 30, 0).toISOString();
  const yesterday = new Date(2026, 11, 2, 18, 0, 0).toISOString();
  const earlierThisYear = new Date(2026, 4, 15, 12, 0, 0).toISOString();
  const lastYear = new Date(2025, 0, 8, 12, 0, 0).toISOString();

  assert.equal(formatLocalTimelineGroup(today, now).label, "今天");
  assert.equal(formatLocalTimelineGroup(yesterday, now).label, "昨天");
  assert.equal(formatLocalTimelineGroup(earlierThisYear, now).label, "5月15日");
  assert.equal(formatLocalTimelineGroup(lastYear, now).label, "2025年1月8日");
  assert.equal(formatLocalTimelineGroup("not-a-date", now).label, "更早");
});

test("filterLocalMaterialItems and groupLocalMaterialByTimeline filter by source and search query", () => {
  const items: LocalMaterialItem[] = [
    {
      id: "m-1",
      source: "generated",
      fileName: null,
      imageUrl: "blob:1",
      thumbnailUrl: "blob:1-t",
      mimeType: "image/png",
      fileSizeBytes: 2048,
      width: 1024,
      height: 1024,
      prompt: "Cyberpunk neon street at rain",
      modelName: "FLUX Pro",
      createdAt: "2026-12-03T10:00:00.000Z",
      timelineGroupKey: "2026-12-03",
      timelineGroupLabel: "今天",
    },
    {
      id: "m-2",
      source: "tool_output",
      fileName: "crop-hero.webp",
      imageUrl: "blob:2",
      thumbnailUrl: "blob:2-t",
      mimeType: "image/webp",
      fileSizeBytes: 4096,
      width: 800,
      height: 600,
      prompt: null,
      modelName: null,
      createdAt: "2026-12-03T08:00:00.000Z",
      timelineGroupKey: "2026-12-03",
      timelineGroupLabel: "今天",
    },
    {
      id: "m-3",
      source: "generated",
      fileName: null,
      imageUrl: "blob:3",
      thumbnailUrl: "blob:3-t",
      mimeType: "image/png",
      fileSizeBytes: 1024,
      width: 512,
      height: 512,
      prompt: "Minimalist ceramic vase",
      modelName: "Gemini Image",
      createdAt: "2026-12-02T08:00:00.000Z",
      timelineGroupKey: "2026-12-02",
      timelineGroupLabel: "昨天",
    },
  ];

  const onlyTools = filterLocalMaterialItems(items, {
    sourceFilter: "tool_output",
  });
  assert.deepEqual(
    onlyTools.map((i) => i.id),
    ["m-2"]
  );

  const neonMatches = filterLocalMaterialItems(items, {
    sourceFilter: "all",
    query: "NEON",
  });
  assert.deepEqual(
    neonMatches.map((i) => i.id),
    ["m-1"]
  );

  const grouped = groupLocalMaterialByTimeline(items);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0]!.label, "今天");
  assert.equal(grouped[0]!.items.length, 2);
  assert.equal(grouped[1]!.label, "昨天");
  assert.equal(grouped[1]!.items.length, 1);
});

test("summarizeLocalMediaRecords excludes project covers and sums sizes accurately", () => {
  const thumb = new Blob(["1234"], { type: "image/webp" });
  const summary = summarizeLocalMediaRecords([
    { source: "upload", byteSize: 1000, thumbnailBlob: thumb },
    { source: "generated", byteSize: 2000, thumbnailBlob: null },
    { source: "tool_output", byteSize: 3000, thumbnailBlob: thumb },
    { source: "cover", byteSize: 99999, thumbnailBlob: thumb },
  ]);

  assert.equal(summary.uploadCount, 1);
  assert.equal(summary.historyCount, 2);
  assert.equal(summary.totalBytes, 6008);
  assert.equal(formatLocalBytesLabel(0), "0 B");
  assert.equal(formatLocalBytesLabel(512), "512 B");
  assert.equal(formatLocalBytesLabel(2048), "2 KB");
  assert.equal(formatLocalBytesLabel(2.5 * 1024 * 1024), "2.5 MB");
});

test("subscribeLocalMediaChanges notifies active listeners and isolates errors", () => {
  let count = 0;
  const unsub1 = subscribeLocalMediaChanges(() => {
    throw new Error("boom");
  });
  const unsub2 = subscribeLocalMediaChanges(() => {
    count += 1;
  });

  notifyLocalMediaChanged();
  assert.equal(count, 1);

  unsub1();
  unsub2();
  notifyLocalMediaChanged();
  assert.equal(count, 1);
});

test("local material library wiring uses mediaAssetId and tags tool/upload sources", () => {
  const root = process.cwd();
  const modalSrc = fs.readFileSync(
    path.join(
      root,
      "components/canvas-space/MaterialLibrary/MaterialLibraryModal.tsx"
    ),
    "utf8"
  );
  assert.match(modalSrc, /mediaAssetId:\s*item\.id/);
  assert.doesNotMatch(modalSrc, /generationId:\s*item\.id/);

  const toolsSrc = fs.readFileSync(
    path.join(root, "components/canvas-space/nodes/ImageToolsNode.tsx"),
    "utf8"
  );
  assert.match(toolsSrc, /source:\s*"tool_output"/);

  const localUploadHookSrc = fs.readFileSync(
    path.join(
      root,
      "components/canvas-space/node-runtime/useCanvasLocalImageSource.ts"
    ),
    "utf8"
  );
  assert.match(localUploadHookSrc, /archiveCanvasImageBlob/);
  assert.match(localUploadHookSrc, /source:\s*"upload"/);
});
