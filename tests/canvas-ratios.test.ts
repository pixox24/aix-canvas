import assert from "node:assert/strict";
import test from "node:test";
import {
  CANVAS_RATIO_OPTIONS,
  getCanvasRatioAspect,
  getCanvasRatioDimensions,
  normalizeCanvasRatio,
} from "@/lib/canvas-space/canvas-ratios";

test("canvas ratio helpers normalize invalid input", () => {
  assert.equal(normalizeCanvasRatio(undefined), "1:1");
  assert.equal(normalizeCanvasRatio("bad"), "1:1");
  assert.equal(normalizeCanvasRatio("16:9"), "16:9");
});

test("canvas ratio helpers expose shared dimensions and aspect", () => {
  assert.deepEqual(getCanvasRatioDimensions("16:9"), {
    width: 1344,
    height: 768,
  });
  assert.equal(getCanvasRatioAspect("9:16"), 768 / 1344);
  assert.deepEqual(CANVAS_RATIO_OPTIONS, [
    "1:1",
    "16:9",
    "9:16",
    "2:3",
    "3:4",
    "1:2",
    "2:1",
    "4:5",
    "3:2",
    "4:3",
  ]);
});
