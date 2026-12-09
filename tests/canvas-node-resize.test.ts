import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCanvasImageAssetNodeSize,
  buildCanvasImageIntrinsicNodeSize,
  buildCanvasImageFitNodeSize,
  calculateCanvasImageAssetNodeLiveProportionalSize,
  calculateCanvasImageAssetNodeProportionalSize,
  clampCanvasNodeSize,
  fitCanvasImageAssetNodeToAspect,
  isCanvasImageAssetNodeSizeAlignedToAspect,
  shouldAutoFitCanvasImageNodeSize,
  readCanvasNodeSize,
} from "@/lib/canvas-space/node-resize";

test("canvas node resize helpers keep defaults and enforce minimums", () => {
  assert.deepEqual(
    readCanvasNodeSize({ width: null, height: null }, { width: 500, height: 320 }),
    { width: 500, height: 320 }
  );
  assert.deepEqual(
    clampCanvasNodeSize(
      { width: 200, height: 120 },
      { width: 400, height: 200 },
      { width: 280, height: 160 }
    ),
    { width: 280, height: 160 }
  );
});

test("image fit sizing preserves the source aspect ratio within node bounds", () => {
  assert.deepEqual(
    buildCanvasImageFitNodeSize({
      aspect: 16 / 9,
      minSize: { width: 280, height: 220 },
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 400, height: 225 }
  );

  assert.deepEqual(
    buildCanvasImageFitNodeSize({
      aspect: 9 / 16,
      minSize: { width: 280, height: 220 },
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 280, height: 498 }
  );

  assert.deepEqual(
    buildCanvasImageFitNodeSize({
      aspect: 3,
      minSize: { width: 280, height: 220 },
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 560, height: 220 }
  );
});

test("intrinsic image sizing keeps extreme aspect ratios without inflating the short edge", () => {
  assert.deepEqual(
    buildCanvasImageIntrinsicNodeSize({
      aspect: 16 / 9,
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 400, height: 225 }
  );

  assert.deepEqual(
    buildCanvasImageIntrinsicNodeSize({
      aspect: 5,
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 400, height: 80 }
  );

  assert.deepEqual(
    buildCanvasImageIntrinsicNodeSize({
      aspect: 1 / 5,
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 80, height: 400 }
  );
});

test("image asset sizing preserves aspect inside the bordered content box", () => {
  assert.deepEqual(
    buildCanvasImageAssetNodeSize({
      aspect: 16 / 9,
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 400, height: 227 }
  );

  assert.deepEqual(
    buildCanvasImageAssetNodeSize({
      aspect: 7,
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 400, height: 61 }
  );

  assert.deepEqual(
    buildCanvasImageAssetNodeSize({
      aspect: 1 / 7,
      maxSize: { width: 560, height: 520 },
      targetLongSide: 400,
    }),
    { width: 61, height: 400 }
  );
});

test("image asset resize helpers preserve aspect inside the bordered content box after manual scaling", () => {
  assert.deepEqual(
    calculateCanvasImageAssetNodeLiveProportionalSize({
      currentSize: { width: 401, height: 227 },
      nextAspect: 16 / 9,
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    }),
    { width: 401, height: 227 }
  );

  assert.deepEqual(
    calculateCanvasImageAssetNodeLiveProportionalSize({
      currentSize: { width: 410, height: 227 },
      nextAspect: 16 / 9,
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    }),
    { width: 410, height: 232 }
  );

  assert.deepEqual(
    calculateCanvasImageAssetNodeProportionalSize({
      currentSize: { width: 420, height: 240 },
      nextAspect: 7,
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    }),
    { width: 417, height: 63 }
  );

  assert.deepEqual(
    calculateCanvasImageAssetNodeProportionalSize({
      currentSize: { width: 202, height: 124 },
      nextAspect: 1069 / 649,
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    }),
    { width: 202, height: 124 }
  );

  assert.deepEqual(
    fitCanvasImageAssetNodeToAspect({
      aspect: 1 / 7,
      baseSize: { width: 240, height: 420 },
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    }),
    { width: 63, height: 417 }
  );

  assert.equal(
    isCanvasImageAssetNodeSizeAlignedToAspect({
      size: { width: 417, height: 63 },
      aspect: 7,
    }),
    true
  );

  assert.equal(
    isCanvasImageAssetNodeSizeAlignedToAspect({
      size: { width: 63, height: 417 },
      aspect: 1 / 7,
    }),
    true
  );

  assert.notDeepEqual(
    calculateCanvasImageAssetNodeLiveProportionalSize({
      currentSize: { width: 401, height: 61 },
      nextAspect: 7,
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    }),
    calculateCanvasImageAssetNodeProportionalSize({
      currentSize: { width: 401, height: 61 },
      nextAspect: 7,
      minSize: { width: 1, height: 1 },
      maxSize: { width: 560, height: 520 },
    })
  );
});

test("image fit sizing is skipped once a node has a manual size", () => {
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({ width: null, height: null }),
    true
  );
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({
      width: 400,
      height: 225,
      sizeMode: "auto",
    }),
    true
  );
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({
      width: null,
      height: null,
      sizeMode: "manual",
    }),
    false
  );
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({ width: 400, height: null }),
    false
  );
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({ width: null, height: 260 }),
    false
  );
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({ width: 400, height: 260 }),
    false
  );
  assert.equal(
    shouldAutoFitCanvasImageNodeSize({
      width: 400,
      height: 260,
      sizeMode: "manual",
    }),
    false
  );
});
