import assert from "node:assert/strict";
import test from "node:test";
import {
  findCanvasCompatibleHandleId,
  isCanvasConnectionAllowed,
  wouldCreateCanvasConnectionCycle,
} from "@/lib/canvas-space/connection-rules";

test("canvas connection rules allow matching text ports and reject mismatched image ports", () => {
  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "text",
      sourceHandleId: "out",
      targetNodeType: "imageEdit",
      targetHandleId: "text-in",
    }),
    true
  );

  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "text",
      sourceHandleId: "out",
      targetNodeType: "imageEdit",
      targetHandleId: "img-in",
    }),
    false
  );

  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "image",
      sourceHandleId: "img-out",
      targetNodeType: "imageEdit",
      targetHandleId: "img-in",
    }),
    true
  );

  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "imageAsset",
      sourceHandleId: "img-out",
      targetNodeType: "imageEdit",
      targetHandleId: "img-in",
    }),
    true
  );

  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "imageGenerator",
      sourceHandleId: "img-out",
      targetNodeType: "imageEdit",
      targetHandleId: "img-in",
    }),
    false
  );
  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "uploadedImage",
      sourceHandleId: "img-out",
      targetNodeType: "imageEdit",
      targetHandleId: "img-in",
    }),
    false
  );
});

test("canvas connection rules can resolve compatible handles for auto-linked nodes", () => {
  assert.equal(findCanvasCompatibleHandleId("imageEdit", "target", "text"), "text-in");
  assert.equal(findCanvasCompatibleHandleId("imageEdit", "target", "image"), "img-in");
  assert.equal(findCanvasCompatibleHandleId("imageEdit", "source", "image"), "img-out");
  assert.equal(findCanvasCompatibleHandleId("image", "target", "text"), "text-in");
  assert.equal(findCanvasCompatibleHandleId("image", "target", "image"), null);
  assert.equal(findCanvasCompatibleHandleId("image", "source", "image"), "img-out");
  assert.equal(findCanvasCompatibleHandleId("promptGenerator", "target", "image"), null);
});

test("canvas connection rules reject image input to image generator", () => {
  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "imageAsset",
      sourceHandleId: "img-out",
      targetNodeType: "image",
      targetHandleId: "img-in",
    }),
    false
  );

  assert.equal(
    isCanvasConnectionAllowed({
      sourceNodeType: "text",
      sourceHandleId: "out",
      targetNodeType: "image",
      targetHandleId: "text-in",
    }),
    true
  );
});

test("canvas connection rules detect indirect pipeline cycles", () => {
  assert.equal(
    wouldCreateCanvasConnectionCycle({
      edges: [
        {
          source: "image-to-prompt",
          target: "image-generator",
        },
      ],
      source: "image-generator",
      target: "image-to-prompt",
    }),
    true
  );

  assert.equal(
    wouldCreateCanvasConnectionCycle({
      edges: [
        { source: "text", target: "prompt-generator" },
        { source: "prompt-generator", target: "image-generator" },
      ],
      source: "image-generator",
      target: "image-to-prompt",
    }),
    false
  );
});
