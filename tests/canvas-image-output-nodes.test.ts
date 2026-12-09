import assert from "node:assert/strict";
import test from "node:test";
import { createCanvasImageStackItem } from "@/lib/canvas-space/image-stack";
import {
  CANVAS_IMAGE_OUTPUT_COLUMN_GAP,
  CANVAS_IMAGE_OUTPUT_STACK_GAP,
  buildAutoCanvasImageOutputEdgeData,
  buildStackedCanvasImageOutputPositions,
  buildImageFrameNodeFromCanvasImageStackItem,
  buildImageFrameOutputNodeForCanvasImage,
  getIncompleteCanvasImageOutputCleanup,
  getAutoCanvasImageOutputEdgesForNode,
  getOutgoingCanvasImageEdges,
  isAutoCanvasImageOutputEdge,
  isLegacyImageGeneratorAutoOutputEdge,
  mergeCanvasImageOutputEdgesForRun,
} from "@/lib/canvas-space/image-output-nodes";

test("getOutgoingCanvasImageEdges returns existing image output connections for a node", () => {
  const edges = [
    {
      id: "image-edge",
      source: "edit-1",
      target: "image-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "implicit-image-edge",
      source: "edit-1",
      target: "legacy-image-1",
      targetHandle: "img-in",
    },
    {
      id: "other-source-edge",
      source: "generator-1",
      target: "image-2",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "text-edge",
      source: "edit-1",
      target: "prompt-1",
      sourceHandle: "text-out",
      targetHandle: "text-in",
    },
    {
      id: "legacy-text-edge",
      source: "edit-1",
      target: "prompt-2",
      targetHandle: "text-in",
    },
  ];

  assert.deepEqual(getOutgoingCanvasImageEdges(edges, "edit-1"), [
    edges[0],
    edges[1],
  ]);
});

test("buildImageFrameOutputNodeForCanvasImage creates a positioned image node and edge", () => {
  const output = buildImageFrameOutputNodeForCanvasImage({
    sourceNodeId: "edit-1",
    sourceNodeType: "imageEdit",
    sourcePosition: { x: 100, y: 200 },
    imageUrl: "data:image/png;base64,edited",
    label: "Edited Image",
    aspect: 1.25,
    timestamp: 12345,
  });

  assert.deepEqual(output.node, {
    id: "imageFrame-edit-1-12345",
    type: "imageFrame",
    position: { x: 796, y: 200 },
    data: {
      label: "Edited Image",
      images: [
        {
          id: "imageFrame-edit-1-12345-image-1",
          imageSrc: "data:image/png;base64,edited",
          label: "Edited Image",
          imageAsset: null,
          aspect: 1.25,
          mimeType: null,
          bytes: null,
          createdAt: null,
        },
      ],
      imageSrc: "data:image/png;base64,edited",
      image: "data:image/png;base64,edited",
      preview: "data:image/png;base64,edited",
      imageAsset: null,
      aspect: 1.25,
      width: 400,
      height: 320,
      sizeMode: "auto",
    },
  });
  assert.deepEqual(output.edge, {
    id: "e-edit-1-imageFrame-edit-1-12345",
    source: "edit-1",
    target: "imageFrame-edit-1-12345",
    sourceHandle: "img-out",
    targetHandle: "img-in",
    type: "custom",
    data: { isRunning: false, isAutoOutput: true },
  });
});

test("buildImageFrameOutputNodeForCanvasImage preserves generated image asset refs", () => {
  const output = buildImageFrameOutputNodeForCanvasImage({
    sourceNodeId: "edit-1",
    sourceNodeType: "imageEdit",
    sourcePosition: { x: 100, y: 200 },
    imageUrl: "https://oss.example.com/signed.png",
    imageAsset: {
      generationId: "gen_1",
      imageUrl: "https://oss.example.com/signed.png",
      thumbnailUrl: "https://oss.example.com/thumb.png",
      resolvedAt: "2026-05-15T00:00:00.000Z",
    },
    label: "Edited Image",
    timestamp: 12345,
  });

  assert.deepEqual(output.node.data.imageAsset, {
    generationId: "gen_1",
    imageUrl: "https://oss.example.com/signed.png",
    thumbnailUrl: "https://oss.example.com/thumb.png",
    resolvedAt: "2026-05-15T00:00:00.000Z",
  });
});

test("buildImageFrameNodeFromCanvasImageStackItem preserves stack item metadata at drop position", () => {
  const item = createCanvasImageStackItem({
    id: "source-image-2",
    imageSrc: "https://oss.example.com/source.png",
    label: "Reference 2",
    imageAsset: {
      generationId: "gen_2",
      imageUrl: "https://oss.example.com/source.png",
      thumbnailUrl: "https://oss.example.com/source-thumb.png",
      resolvedAt: "2026-05-16T00:00:00.000Z",
    },
    aspect: 1.5,
    mimeType: "image/png",
    bytes: 1234,
    createdAt: "2026-05-16T08:00:00.000Z",
  });

  assert.deepEqual(
    buildImageFrameNodeFromCanvasImageStackItem({
      sourceNodeId: "stack-a",
      item,
      position: { x: 42, y: 64 },
      timestamp: 9001,
    }),
    {
      id: "imageFrame-stack-a-extracted-9001",
      type: "imageFrame",
      position: { x: 42, y: 64 },
      data: {
        label: "Reference 2",
        images: [
          {
            id: "imageFrame-stack-a-extracted-9001-image-1",
            imageSrc: "https://oss.example.com/source.png",
            label: "Reference 2",
            imageAsset: {
              generationId: "gen_2",
              imageUrl: "https://oss.example.com/source.png",
              thumbnailUrl: "https://oss.example.com/source-thumb.png",
              resolvedAt: "2026-05-16T00:00:00.000Z",
            },
            aspect: 1.5,
            mimeType: "image/png",
            bytes: 1234,
            createdAt: "2026-05-16T08:00:00.000Z",
          },
        ],
        imageSrc: "https://oss.example.com/source.png",
        image: "https://oss.example.com/source.png",
        preview: "https://oss.example.com/source.png",
        imageAsset: {
          generationId: "gen_2",
          imageUrl: "https://oss.example.com/source.png",
          thumbnailUrl: "https://oss.example.com/source-thumb.png",
          resolvedAt: "2026-05-16T00:00:00.000Z",
        },
        aspect: 1.5,
        width: 400,
        height: 267,
        sizeMode: "auto",
      },
    }
  );
});

test("buildStackedCanvasImageOutputPositions places a single output 160px to the right and vertically centered", () => {
  assert.deepEqual(
    buildStackedCanvasImageOutputPositions({
      anchorNode: {
        position: { x: 400, y: 220 },
        width: 600,
        height: 600,
      },
      anchorType: "image",
      outputSizes: [{ width: 400, height: 400 }],
    }),
    [{ x: 1160, y: 320 }]
  );
});

test("buildStackedCanvasImageOutputPositions centers a two-node column with 80px vertical spacing", () => {
  assert.deepEqual(
    buildStackedCanvasImageOutputPositions({
      anchorNode: {
        position: { x: 700, y: 280 },
        width: 600,
        height: 600,
      },
      anchorType: "image",
      outputSizes: [
        { width: 400, height: 400 },
        { width: 400, height: 400 },
      ],
    }),
    [
      { x: 1460, y: 140 },
      { x: 1460, y: 620 },
    ]
  );
});

test("buildStackedCanvasImageOutputPositions stacks four outputs around the anchor midpoint", () => {
  const positions = buildStackedCanvasImageOutputPositions({
    anchorNode: {
      position: { x: 1000, y: 300 },
      width: 600,
      height: 600,
    },
    anchorType: "image",
    outputSizes: Array.from({ length: 4 }, () => ({
      width: 400,
      height: 400,
    })),
  });

  assert.equal(positions.length, 4);
  assert.equal(positions[0]?.x, 1760);
  assert.equal(positions[0]?.y, -320);
  assert.equal(positions[1]?.y, positions[0]!.y + 400 + CANVAS_IMAGE_OUTPUT_STACK_GAP);
  assert.equal(positions[2]?.y, positions[1]!.y + 400 + CANVAS_IMAGE_OUTPUT_STACK_GAP);
  assert.equal(positions[3]?.y, positions[2]!.y + 400 + CANVAS_IMAGE_OUTPUT_STACK_GAP);
  assert.equal(
    positions[0]!.x - (1000 + 600),
    CANVAS_IMAGE_OUTPUT_COLUMN_GAP
  );
});

test("buildStackedCanvasImageOutputPositions respects the resized anchor node dimensions", () => {
  assert.deepEqual(
    buildStackedCanvasImageOutputPositions({
      anchorNode: {
        position: { x: 320, y: 180 },
        width: 720,
        height: 640,
      },
      anchorType: "image",
      outputSizes: [{ width: 360, height: 300 }],
    }),
    [{ x: 1200, y: 350 }]
  );
});

test("buildAutoCanvasImageOutputEdgeData marks edges as auto outputs", () => {
  assert.deepEqual(buildAutoCanvasImageOutputEdgeData(), {
    isRunning: false,
    isAutoOutput: true,
  });
  assert.deepEqual(buildAutoCanvasImageOutputEdgeData(true), {
    isRunning: true,
    isAutoOutput: true,
  });
});

test("isAutoCanvasImageOutputEdge only matches tagged image output edges", () => {
  assert.equal(
    isAutoCanvasImageOutputEdge({
      source: "generator-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isAutoOutput: true },
    }, "generator-1"),
    true
  );

  assert.equal(
    isAutoCanvasImageOutputEdge({
      source: "generator-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isRunning: true },
    }, "generator-1"),
    false
  );

  assert.equal(
    isAutoCanvasImageOutputEdge({
      source: "generator-1",
      sourceHandle: "text-out",
      targetHandle: "text-in",
      data: { isAutoOutput: true },
    }, "generator-1"),
    false
  );
});

test("isLegacyImageGeneratorAutoOutputEdge only matches old generated image frame edges", () => {
  assert.equal(
    isLegacyImageGeneratorAutoOutputEdge(
      {
        id: "e-legacy",
        source: "generator-1",
        target: "imageFrame-1711111111111-0",
        sourceHandle: "img-out",
        targetHandle: "img-in",
      },
      {
        id: "imageFrame-1711111111111-0",
        type: "imageFrame",
      },
      "generator-1"
    ),
    true
  );

  assert.equal(
    isLegacyImageGeneratorAutoOutputEdge(
      {
        id: "e-manual",
        source: "generator-1",
        target: "frame-custom",
        sourceHandle: "img-out",
        targetHandle: "img-in",
      },
      {
        id: "frame-custom",
        type: "imageFrame",
      },
      "generator-1"
    ),
    false
  );
});

test("getAutoCanvasImageOutputEdgesForNode returns tagged and legacy auto output edges only", () => {
  const edges = [
    {
      id: "auto-tagged",
      source: "generator-1",
      target: "imageFrame-current",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isAutoOutput: true },
    },
    {
      id: "auto-legacy",
      source: "generator-1",
      target: "imageFrame-1711111111111-0",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "manual-image-frame",
      source: "generator-1",
      target: "frame-custom",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "manual-upscale",
      source: "generator-1",
      target: "upscale-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "other-source",
      source: "generator-2",
      target: "imageFrame-1711111111111-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isAutoOutput: true },
    },
  ];

  const nodes = [
    { id: "imageFrame-current", type: "imageFrame" },
    { id: "imageFrame-1711111111111-0", type: "imageFrame" },
    { id: "frame-custom", type: "imageFrame" },
    { id: "upscale-1", type: "imageUpscale" },
  ];

  assert.deepEqual(
    getAutoCanvasImageOutputEdgesForNode({
      edges,
      nodes,
      sourceNodeId: "generator-1",
    }).map((edge) => edge.id),
    ["auto-tagged", "auto-legacy"]
  );
});

test("mergeCanvasImageOutputEdgesForRun replaces prior auto outputs and preserves manual downstream edges", () => {
  const nodes = [
    { id: "imageFrame-current", type: "imageFrame" },
    { id: "snapshot-1", type: "imageFrame" },
    { id: "upscale-1", type: "imageUpscale" },
  ];
  const originalNodes = nodes.map((node) => ({ ...node }));
  const existingEdges = [
    {
      id: "auto-tagged",
      source: "generator-1",
      target: "imageFrame-current",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isAutoOutput: true, outputOwnerId: "stale-copy-id" },
    },
    {
      id: "manual-upscale",
      source: "generator-1",
      target: "upscale-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "other-source",
      source: "generator-2",
      target: "snapshot-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isAutoOutput: true },
    },
  ];
  const newEdges = [
    {
      id: "auto-new-1",
      source: "generator-1",
      target: "imageFrame-next-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: { isAutoOutput: true, isRunning: true },
    },
  ];

  assert.deepEqual(
    mergeCanvasImageOutputEdgesForRun({
      existingEdges,
      nodes,
      sourceNodeId: "generator-1",
      newEdges,
    }).map((edge) => edge.id),
    ["manual-upscale", "other-source", "auto-new-1"]
  );
  assert.deepEqual(nodes, originalNodes);
});

test("mergeCanvasImageOutputEdgesForRun removes legacy auto edges but preserves manual image frame links", () => {
  const nodes = [
    { id: "imageFrame-1711111111111-0", type: "imageFrame" },
    { id: "frame-custom", type: "imageFrame" },
  ];
  const existingEdges = [
    {
      id: "legacy-auto",
      source: "generator-1",
      target: "imageFrame-1711111111111-0",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
    {
      id: "manual-frame",
      source: "generator-1",
      target: "frame-custom",
      sourceHandle: "img-out",
      targetHandle: "img-in",
    },
  ];
  const newEdges = [
    {
      id: "auto-new-1",
      source: "generator-1",
      target: "imageFrame-next-1",
      sourceHandle: "img-out",
      targetHandle: "img-in",
      data: buildAutoCanvasImageOutputEdgeData(true),
    },
  ];

  assert.deepEqual(
    mergeCanvasImageOutputEdgesForRun({
      existingEdges,
      nodes,
      sourceNodeId: "generator-1",
      newEdges,
    }).map((edge) => edge.id),
    ["manual-frame", "auto-new-1"]
  );
});

test("getIncompleteCanvasImageOutputCleanup keeps completed outputs and removes only incomplete placeholders", () => {
  const newNodes = [
    { id: "imageFrame-run-0" },
    { id: "imageFrame-run-1" },
    { id: "imageFrame-run-2" },
  ];
  const newEdges = [
    { id: "edge-run-0", target: "imageFrame-run-0" },
    { id: "edge-run-1", target: "imageFrame-run-1" },
    { id: "edge-run-2", target: "imageFrame-run-2" },
  ];

  const cleanup = getIncompleteCanvasImageOutputCleanup({
    newNodes,
    newEdges,
    completedNodeIds: new Set(["imageFrame-run-0", "imageFrame-run-2"]),
  });

  assert.deepEqual([...cleanup.incompleteNodeIds], ["imageFrame-run-1"]);
  assert.deepEqual([...cleanup.incompleteEdgeIds], ["edge-run-1"]);
});

test("getIncompleteCanvasImageOutputCleanup returns empty sets when all outputs complete", () => {
  const cleanup = getIncompleteCanvasImageOutputCleanup({
    newNodes: [{ id: "imageFrame-run-0" }],
    newEdges: [{ id: "edge-run-0", target: "imageFrame-run-0" }],
    completedNodeIds: new Set(["imageFrame-run-0"]),
  });

  assert.equal(cleanup.incompleteNodeIds.size, 0);
  assert.equal(cleanup.incompleteEdgeIds.size, 0);
});
