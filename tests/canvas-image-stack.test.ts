import assert from "node:assert/strict";
import test from "node:test";
import {
  appendCanvasImageStackItem,
  buildCanvasImageStackPatch,
  createCanvasImageStackItem,
  getCanvasImageStackItems,
  isStackableCanvasImageNode,
  mergeCanvasImageStackItems,
  reorderCanvasImageStackItems,
} from "@/lib/canvas-space/image-stack";

test("getCanvasImageStackItems normalizes single image node data", () => {
  assert.deepEqual(
    getCanvasImageStackItems({
      label: "Uploaded",
      imageSrc: "data:image/png;base64,A",
    }),
    [
      {
        id: "image-1",
        imageSrc: "data:image/png;base64,A",
        label: "Uploaded",
        imageAsset: null,
        aspect: null,
        mimeType: null,
        bytes: null,
        createdAt: null,
      },
    ]
  );
});

test("buildCanvasImageStackPatch keeps primary image fields in sync", () => {
  const patch = buildCanvasImageStackPatch([
    createCanvasImageStackItem({
      id: "a",
      imageSrc: "data:image/png;base64,A",
    }),
    createCanvasImageStackItem({
      id: "b",
      imageSrc: "data:image/png;base64,B",
    }),
  ]);

  assert.equal(patch.imageSrc, "data:image/png;base64,A");
  assert.equal(patch.image, "data:image/png;base64,A");
  assert.equal(patch.preview, "data:image/png;base64,A");
  assert.equal(Array.isArray(patch.images), true);
  assert.equal((patch.images as unknown[]).length, 2);
});

test("append and merge image stacks preserve order", () => {
  const appended = appendCanvasImageStackItem(
    { imageSrc: "data:image/png;base64,A" },
    createCanvasImageStackItem({
      id: "b",
      imageSrc: "data:image/png;base64,B",
    })
  );
  const merged = mergeCanvasImageStackItems(appended, {
    imageSrc: "data:image/png;base64,C",
  });

  assert.deepEqual(
    getCanvasImageStackItems(merged).map((item) => item.imageSrc),
    [
      "data:image/png;base64,A",
      "data:image/png;base64,B",
      "data:image/png;base64,C",
    ]
  );
});

test("reorderCanvasImageStackItems inserts at strip positions including both edges", () => {
  const items = ["A", "B", "C", "D"].map((suffix) =>
    createCanvasImageStackItem({
      id: suffix.toLowerCase(),
      imageSrc: `data:image/png;base64,${suffix}`,
    })
  );

  assert.deepEqual(
    reorderCanvasImageStackItems(items, 0, 4).map((item) => item.id),
    ["b", "c", "d", "a"]
  );
  assert.deepEqual(
    reorderCanvasImageStackItems(items, 3, 0).map((item) => item.id),
    ["d", "a", "b", "c"]
  );
  assert.deepEqual(
    reorderCanvasImageStackItems(items, 1, 3).map((item) => item.id),
    ["a", "c", "b", "d"]
  );
});

test("isStackableCanvasImageNode only treats image assets and image frame nodes as stackable", () => {
  assert.equal(
    isStackableCanvasImageNode({
      id: "asset",
      type: "imageAsset",
    }),
    true
  );
  assert.equal(
    isStackableCanvasImageNode({
      id: "frame",
      type: "imageFrame",
    }),
    true
  );
  assert.equal(
    isStackableCanvasImageNode({
      id: "image",
      type: "image",
      data: { sourceMode: "generate" },
    }),
    false
  );
  assert.equal(
    isStackableCanvasImageNode({ id: "legacy", type: "uploadedImage" }),
    false
  );
});
