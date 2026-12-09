import assert from "node:assert/strict";
import test from "node:test";
import {
  IMAGE_TOOLS_DEFAULTS,
  IMAGE_TOOLS_MAX_DECODED_PIXELS,
  IMAGE_TOOLS_MAX_OUTPUT_SIDE,
  buildImageToolsProcessingLimitHint,
  buildImageToolsCropRectPatch,
  buildImageToolsLocalImagePatch,
  buildImageToolsOutputPatch,
  buildImageToolsResetCropPatch,
  calculateImageToolsCropRect,
  calculateImageToolsCropRectRatio,
  calculateImageToolsOutputSize,
  createCenteredImageToolsCropRect,
  moveImageToolsCropRect,
  normalizeImageToolsRotation,
  normalizeImageToolsSettings,
  canProcessImageToolsInWorker,
  resizeImageToolsCropRect,
  resolveImageToolsCropRect,
  resolveImageToolsOutputMimeType,
} from "@/lib/canvas-space/image-tools";

test("Image Tools normalizes defaults and clamps custom max side", () => {
  assert.deepEqual(normalizeImageToolsSettings({}), IMAGE_TOOLS_DEFAULTS);
  assert.equal(normalizeImageToolsSettings({ maxSide: 12 }).maxSide, 64);
  assert.equal(normalizeImageToolsSettings({ maxSide: 9000 }).maxSide, 4096);
  assert.equal(
    normalizeImageToolsSettings({ maxSide: "original" }).maxSide,
    "original"
  );
});

test("Image Tools resize preserves aspect ratio", () => {
  assert.deepEqual(
    calculateImageToolsOutputSize({
      width: 4000,
      height: 2000,
      maxSide: 1000,
    }),
    { width: 1000, height: 500 }
  );
  assert.deepEqual(
    calculateImageToolsOutputSize({
      width: 800,
      height: 600,
      maxSide: 2048,
    }),
    { width: 800, height: 600 }
  );
  assert.deepEqual(
    calculateImageToolsOutputSize({
      width: 800,
      height: 600,
      maxSide: "original",
    }),
    { width: 800, height: 600 }
  );
});

test("Image Tools crop presets create the largest centered crop by aspect", () => {
  assert.deepEqual(
    calculateImageToolsCropRect({
      width: 1600,
      height: 900,
      aspect: "1:1",
      offsetX: 0,
      offsetY: 0,
    }),
    { x: 350, y: 0, width: 900, height: 900 }
  );
  assert.deepEqual(
    calculateImageToolsCropRect({
      width: 1000,
      height: 1000,
      aspect: "16:9",
      offsetX: 0,
      offsetY: 0,
    }),
    { x: 0, y: 219, width: 1000, height: 563 }
  );
});

test("Image Tools rotation normalizes dimensions and degrees", () => {
  assert.equal(normalizeImageToolsRotation(-90), 270);
  assert.equal(normalizeImageToolsRotation(450), 90);
});

test("Image Tools output mime type honors auto and explicit formats", () => {
  assert.equal(
    resolveImageToolsOutputMimeType({
      format: "auto",
      sourceMimeType: "image/png",
    }),
    "image/png"
  );
  assert.equal(
    resolveImageToolsOutputMimeType({
      format: "jpeg",
      sourceMimeType: "image/png",
    }),
    "image/jpeg"
  );
  assert.equal(
    resolveImageToolsOutputMimeType({
      format: "webp",
      sourceMimeType: null,
    }),
    "image/webp"
  );
});

test("Image Tools worker processing requires Worker, OffscreenCanvas, createImageBitmap, and convertToBlob", () => {
  assert.equal(
    canProcessImageToolsInWorker({
      Worker: class {},
      OffscreenCanvas: class {
        getContext() {
          return {};
        }
        convertToBlob() {
          return Promise.resolve(new Blob(["x"], { type: "image/png" }));
        }
      },
      createImageBitmap: async () => ({}),
    } as never),
    true
  );

  assert.equal(
    canProcessImageToolsInWorker({
      Worker: class {},
      createImageBitmap: async () => ({}),
      URL: {
        createObjectURL: () => "blob:worker",
        revokeObjectURL() {},
      },
      Blob,
    } as never),
    false
  );
});

test("Image Tools exposes processing limit hints for source pixels, output size, and memory", () => {
  assert.equal(IMAGE_TOOLS_MAX_DECODED_PIXELS, 50_000_000);
  assert.equal(IMAGE_TOOLS_MAX_OUTPUT_SIDE, 4096);

  const hint = buildImageToolsProcessingLimitHint({
    sourceWidth: 6000,
    sourceHeight: 4000,
    outputWidth: 3000,
    outputHeight: 2000,
  });

  assert.ok(hint);
  assert.equal(hint.sourcePixels, 24_000_000);
  assert.equal(hint.outputPixels, 6_000_000);
  assert.equal(hint.maxDecodedPixels, IMAGE_TOOLS_MAX_DECODED_PIXELS);
  assert.equal(hint.maxOutputSide, IMAGE_TOOLS_MAX_OUTPUT_SIDE);
  assert.match(hint.summary, /24 MP/);
  assert.match(hint.summary, /50 MP/);
  assert.match(hint.summary, /3000x2000/);
  assert.match(hint.summary, /Peak ~/);
});

test("Image Tools local image patch clears stale output and keeps byte metadata", () => {
  assert.deepEqual(
    buildImageToolsLocalImagePatch({
      dataUrl: "data:image/png;base64,abc",
      mimeType: "image/png",
      bytes: 123,
    }),
    {
      localImage: "data:image/png;base64,abc",
      localImageMimeType: "image/png",
      localImageBytes: 123,
      image: null,
      preview: null,
      imageSrc: null,
      outputWidth: null,
      outputHeight: null,
      outputBytes: null,
      errorMessage: null,
      isOutputStale: true,
    }
  );
});

test("Image Tools output patch can commit archived asset refs", () => {
  const imageAsset = {
    mediaAssetId: "media-tools-output",
    imageUrl: "https://cdn.example.com/tools-output.png",
    thumbnailUrl: "https://cdn.example.com/tools-output-thumb.jpg",
    resolvedAt: "2026-06-13T10:00:00.000Z",
  };

  assert.deepEqual(
    buildImageToolsOutputPatch({
      imageUrl: imageAsset.imageUrl,
      imageAsset,
      isFrozen: true,
      originalWidth: 1600,
      originalHeight: 900,
      outputWidth: 800,
      outputHeight: 450,
      outputBytes: 123456,
      outputMimeType: "image/png",
      isPendingPersistentImageSrc: false,
    }),
    {
      image: imageAsset.imageUrl,
      preview: imageAsset.imageUrl,
      imageSrc: imageAsset.imageUrl,
      imageAsset,
      originalWidth: 1600,
      originalHeight: 900,
      outputWidth: 800,
      outputHeight: 450,
      outputBytes: 123456,
      outputMimeType: "image/png",
      errorMessage: null,
      isOutputStale: false,
      isPendingPersistentImageSrc: null,
      frozenOutput: imageAsset.imageUrl,
      frozenOutputKind: "image",
      frozenOutputAsset: imageAsset,
    }
  );
});

test("Image Tools output patch can keep data url pending during archival", () => {
  assert.deepEqual(
    buildImageToolsOutputPatch({
      imageUrl: "data:image/png;base64,TOOLS",
      imageAsset: null,
      isFrozen: false,
      originalWidth: 1600,
      originalHeight: 900,
      outputWidth: 800,
      outputHeight: 450,
      outputBytes: 123456,
      outputMimeType: "image/png",
      isPendingPersistentImageSrc: true,
    }),
    {
      image: "data:image/png;base64,TOOLS",
      preview: "data:image/png;base64,TOOLS",
      imageSrc: "data:image/png;base64,TOOLS",
      imageAsset: null,
      originalWidth: 1600,
      originalHeight: 900,
      outputWidth: 800,
      outputHeight: 450,
      outputBytes: 123456,
      outputMimeType: "image/png",
      errorMessage: null,
      isOutputStale: false,
      isPendingPersistentImageSrc: true,
    }
  );
});

test("Image Tools output patch can keep object url pending during archival", () => {
  assert.deepEqual(
    buildImageToolsOutputPatch({
      imageUrl: "blob:http://localhost/image-tools-output",
      imageAsset: null,
      isFrozen: true,
      originalWidth: 1600,
      originalHeight: 900,
      outputWidth: 800,
      outputHeight: 450,
      outputBytes: 123456,
      outputMimeType: "image/png",
      isPendingPersistentImageSrc: true,
    }),
    {
      image: "blob:http://localhost/image-tools-output",
      preview: "blob:http://localhost/image-tools-output",
      imageSrc: "blob:http://localhost/image-tools-output",
      imageAsset: null,
      originalWidth: 1600,
      originalHeight: 900,
      outputWidth: 800,
      outputHeight: 450,
      outputBytes: 123456,
      outputMimeType: "image/png",
      errorMessage: null,
      isOutputStale: false,
      isPendingPersistentImageSrc: true,
      frozenOutput: "blob:http://localhost/image-tools-output",
      frozenOutputKind: "image",
      frozenOutputAsset: null,
    }
  );
});

test("Image Tools defaults include normalized crop state", () => {
  const settings = normalizeImageToolsSettings({});

  assert.equal(settings.cropAspect, "none");
  assert.equal(settings.customCropRatio, null);
  assert.equal(settings.cropRect, null);
});

test("Image Tools normalizes invalid custom crop state back to none", () => {
  const settings = normalizeImageToolsSettings({
    cropAspect: "custom",
    customCropRatio: null,
  });

  assert.equal(settings.cropAspect, "none");
  assert.equal(settings.customCropRatio, null);
  assert.equal(settings.cropRect, null);
});

test("Image Tools preserves custom crop state when a freeform rect exists", () => {
  const settings = normalizeImageToolsSettings({
    cropAspect: "custom",
    customCropRatio: null,
    cropRect: { x: 0.2, y: 0.1, width: 0.5, height: 0.45 },
  });

  assert.equal(settings.cropAspect, "custom");
  assert.equal(settings.customCropRatio, null);
  assert.deepEqual(settings.cropRect, {
    x: 0.2,
    y: 0.1,
    width: 0.5,
    height: 0.45,
  });
});

test("Image Tools creates the largest centered preset crop rect in normalized space", () => {
  assert.deepEqual(
    createCenteredImageToolsCropRect({
      imageWidth: 1600,
      imageHeight: 900,
      aspect: "1:1",
    }),
    { x: 0.21875, y: 0, width: 0.5625, height: 1 }
  );
});

test("Image Tools resolves legacy slider crop data into a normalized rect", () => {
  const rect = resolveImageToolsCropRect({
    imageWidth: 1000,
    imageHeight: 1000,
    settings: normalizeImageToolsSettings({
      cropAspect: "16:9",
      cropOffsetX: 0,
      cropOffsetY: 0,
    }),
  });

  assert.deepEqual(rect, { x: 0, y: 0.21875, width: 1, height: 0.5625 });
});

test("Image Tools moves crop rect without changing ratio", () => {
  const next = moveImageToolsCropRect({
    rect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
    deltaX: 0.3,
    deltaY: 0.4,
  });

  assert.deepEqual(next, { x: 0.4, y: 0.5, width: 0.5, height: 0.5 });
});

test("Image Tools handle resize supports freeform custom drags", () => {
  const next = resizeImageToolsCropRect({
    rect: { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
    handle: "bottom-right",
    imageWidth: 1000,
    imageHeight: 1000,
    pointerX: 900,
    pointerY: 650,
  });

  assert.deepEqual(next, {
    x: 0.2,
    y: 0.2,
    width: 0.7,
    height: 0.45,
  });
});

test("Image Tools calculates custom crop ratio from normalized rect and image dimensions", () => {
  assert.equal(
    calculateImageToolsCropRectRatio({
      rect: { x: 0.1, y: 0.1, width: 0.5, height: 0.25 },
      imageWidth: 1600,
      imageHeight: 900,
    }),
    32 / 9
  );
});

test("Image Tools handle resize preserves the user's initial grab offset", () => {
  const next = resizeImageToolsCropRect({
    rect: { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
    handle: "bottom-right",
    imageWidth: 1000,
    imageHeight: 1000,
    pointerX: 610,
    pointerY: 610,
    pointerOffsetX: 3,
    pointerOffsetY: 3,
  } as any);

  assert.deepEqual(next, {
    x: 0.2,
    y: 0.2,
    width: 0.407,
    height: 0.407,
  });
});

test("Image Tools crop patch stores normalized rect as custom-owned stale state", () => {
  assert.deepEqual(
    buildImageToolsCropRectPatch({
      rect: { x: 0.2, y: 0.1, width: 0.5, height: 0.5 },
      customCropRatio: 1,
    }),
    {
      cropAspect: "custom",
      cropRect: { x: 0.2, y: 0.1, width: 0.5, height: 0.5 },
      customCropRatio: 1,
      cropOffsetX: 0,
      cropOffsetY: 0,
      isOutputStale: true,
      errorMessage: null,
    }
  );
});

test("Image Tools reset-crop patch clears only crop state", () => {
  assert.deepEqual(buildImageToolsResetCropPatch(), {
    cropAspect: "none",
    cropRect: null,
    customCropRatio: null,
    cropOffsetX: 0,
    cropOffsetY: 0,
    isOutputStale: true,
    errorMessage: null,
  });
});
