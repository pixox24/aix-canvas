import assert from "node:assert/strict";
import test from "node:test";
import {
  getCanvasNodeAddScreenPoint,
  getCanvasNodeCenter,
  getCanvasNodePositionNextToAnchor,
  getCanvasNodeSize,
} from "@/lib/canvas-space/node-placement";

test("getCanvasNodeAddScreenPoint centers large model nodes by their top-left", () => {
  assert.deepEqual(
    getCanvasNodeAddScreenPoint({
      type: "imageEdit",
      viewportWidth: 1352,
      viewportHeight: 944,
      offset: 0,
    }),
    { x: 376, y: 172 }
  );
});

test("getCanvasNodeCenter returns the real visual center for image edit nodes", () => {
  const size = getCanvasNodeSize("imageEdit");

  assert.deepEqual(size, { width: 600, height: 600 });
  assert.deepEqual(
    getCanvasNodeCenter({ type: "imageEdit", position: { x: 320, y: 180 } }),
    { x: 620, y: 480 }
  );
});

test("getCanvasNodePositionNextToAnchor offsets new nodes past the anchor width", () => {
  assert.deepEqual(
    getCanvasNodePositionNextToAnchor({
      type: "imageEdit",
      anchorType: "image",
      anchorPosition: { x: 320, y: 180 },
    }),
    { x: 1016, y: 180 }
  );
});

test("unified image generator nodes use a square pilot size by default", () => {
  assert.deepEqual(getCanvasNodeSize("image"), { width: 600, height: 600 });
});

test("image edit nodes match image generator default footprint", () => {
  assert.deepEqual(getCanvasNodeSize("imageEdit"), { width: 600, height: 600 });
});

test("image asset nodes default to a square 1:1 footprint", () => {
  assert.deepEqual(getCanvasNodeSize("imageAsset"), { width: 400, height: 400 });
});
