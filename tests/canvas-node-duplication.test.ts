import assert from "node:assert/strict";
import test from "node:test";
import type { Edge, Node } from "@xyflow/react";
import {
  CANVAS_NODE_DUPLICATE_ACTION_LIMIT,
  CANVAS_NODE_DUPLICATE_OFFSET,
  CANVAS_NODE_DUPLICATE_SOFT_LIMIT,
  CANVAS_NODE_TOTAL_LIMIT,
  createCanvasNodeClipboardPayload,
  duplicateCanvasSubgraph,
  evaluateCanvasNodeDuplicateLimits,
  parseCanvasNodeClipboardPayload,
} from "@/lib/canvas-space/node-duplication";

test("duplicateCanvasSubgraph clones selected nodes with new ids and copy labels", () => {
  const nodes: Node[] = [
    {
      id: "text-1",
      type: "text",
      position: { x: 10, y: 20 },
      selected: true,
      data: {
        label: "Text Source",
        text: "hello",
        width: 420,
        height: 220,
        nested: { value: 1 },
      },
    },
    {
      id: "image-1",
      type: "image",
      position: { x: 120, y: 220 },
      selected: true,
      data: {
        type: "image",
        sourceMode: "generate",
        label: "Image Source",
        prompt: "cat",
        width: 620,
        height: 560,
      },
    },
  ];
  const edges: Edge[] = [
    {
      id: "edge-1",
      source: "text-1",
      target: "image-1",
      sourceHandle: "out",
      targetHandle: "text-in",
      type: "custom",
      data: {
        isRunning: true,
        isDisconnectPreviewed: true,
      },
    },
  ];

  const result = duplicateCanvasSubgraph({
    nodes,
    edges,
    idFactory: (node) => `${node.id}-copy`,
    edgeIdFactory: (edge) => `${edge.id}-copy`,
  });

  assert.equal(result.nodes.length, 2);
  assert.equal(result.edges.length, 1);
  assert.deepEqual(result.nodes.map((node) => node.id), [
    "text-1-copy",
    "image-1-copy",
  ]);
  assert.deepEqual(result.nodes[0].position, {
    x: 10 + CANVAS_NODE_DUPLICATE_OFFSET.x,
    y: 20 + CANVAS_NODE_DUPLICATE_OFFSET.y,
  });
  assert.equal(result.nodes[0].selected, true);
  assert.equal(result.nodes[0].data.label, "Text Source Copy");
  assert.equal(result.nodes[0].data.width, 420);
  assert.equal(result.nodes[0].data.height, 220);
  assert.notEqual(result.nodes[0].data, nodes[0].data);

  (result.nodes[0].data.nested as { value: number }).value = 2;
  assert.deepEqual(nodes[0].data.nested, { value: 1 });

  assert.equal(result.edges[0].source, "text-1-copy");
  assert.equal(result.edges[0].target, "image-1-copy");
  assert.equal(result.edges[0].data?.isRunning, false);
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      result.edges[0].data ?? {},
      "isDisconnectPreviewed"
    ),
    false
  );
  assert.equal(result.nodes[1].data.width, 620);
  assert.equal(result.nodes[1].data.height, 560);
});

test("duplicateCanvasSubgraph omits transient function data from image stack nodes", () => {
  const nodes: Node[] = [
    {
      id: "image-stack-1",
      type: "imageFrame",
      position: { x: 40, y: 50 },
      selected: true,
      data: {
        label: "Image Stack",
        images: [{ id: "img-1", imageSrc: "data:image/png;base64,abc" }],
        stackDropPreview: "candidate",
        isStackDropSource: true,
        onStackThumbnailDragStart: () => {},
        onStackThumbnailDragMove: () => {},
        onStackThumbnailDragEnd: () => {},
      },
    },
  ];

  const result = duplicateCanvasSubgraph({
    nodes,
    edges: [],
    idFactory: (node) => `${node.id}-copy`,
    edgeIdFactory: (edge) => `${edge.id}-copy`,
  });

  assert.equal(result.nodes.length, 1);
  assert.equal(result.nodes[0].data.label, "Image Stack Copy");
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      result.nodes[0].data,
      "onStackThumbnailDragStart"
    ),
    false
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      result.nodes[0].data,
      "onStackThumbnailDragMove"
    ),
    false
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      result.nodes[0].data,
      "onStackThumbnailDragEnd"
    ),
    false
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      result.nodes[0].data,
      "stackDropPreview"
    ),
    false
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      result.nodes[0].data,
      "isStackDropSource"
    ),
    false
  );
});

test("canvas node clipboard payload keeps only selected nodes and internal edges", () => {
  const nodes: Node[] = [
    {
      id: "a",
      type: "text",
      position: { x: 0, y: 0 },
      selected: true,
      data: { label: "A" },
    },
    {
      id: "b",
      type: "image",
      position: { x: 100, y: 0 },
      selected: true,
      data: { type: "image", sourceMode: "generate", label: "B" },
    },
    {
      id: "c",
      type: "imageFrame",
      position: { x: 200, y: 0 },
      selected: false,
      data: { label: "C" },
    },
  ];
  const edges: Edge[] = [
    { id: "internal", source: "a", target: "b", type: "custom" },
    { id: "external", source: "b", target: "c", type: "custom" },
  ];

  const payload = createCanvasNodeClipboardPayload({ nodes, edges });

  assert.ok(payload);
  assert.deepEqual(
    payload.nodes.map((node) => node.id),
    ["a", "b"]
  );
  assert.deepEqual(
    payload.edges.map((edge) => edge.id),
    ["internal"]
  );

  const parsed = parseCanvasNodeClipboardPayload(JSON.stringify(payload));
  assert.deepEqual(parsed, payload);
});

test("canvas node clipboard payload replaces asset-backed data urls", () => {
  const imageAsset = {
    mediaAssetId: "media-clipboard",
    imageUrl: "https://cdn.example.com/clipboard.png",
  };
  const nodes: Node[] = [
    {
      id: "asset",
      type: "imageAsset",
      position: { x: 0, y: 0 },
      selected: true,
      data: {
        type: "imageAsset",
        imageSrc: "data:image/png;base64,CLIPBOARD",
        image: "data:image/png;base64,CLIPBOARD",
        preview: "data:image/png;base64,CLIPBOARD",
        imageAsset,
        images: [
          {
            id: "image-1",
            imageSrc: "data:image/png;base64,CLIPBOARD",
            imageAsset,
          },
        ],
      },
    },
  ];

  const payload = createCanvasNodeClipboardPayload({ nodes, edges: [] });

  assert.ok(payload);
  const data = payload.nodes[0]?.data as Record<string, unknown>;
  const images = data.images as Array<Record<string, unknown>>;
  const serialized = JSON.stringify(payload);

  assert.equal(data.imageSrc, "idb://media/media-clipboard");
  assert.equal(data.image, "idb://media/media-clipboard");
  assert.equal(data.preview, "idb://media/media-clipboard");
  assert.equal(images[0]?.imageSrc, "idb://media/media-clipboard");
  assert.doesNotMatch(serialized, /data:image\/png;base64/);
});

test("canvas node clipboard parser rejects invalid payloads", () => {
  assert.equal(parseCanvasNodeClipboardPayload(null), null);
  assert.equal(parseCanvasNodeClipboardPayload("{bad json"), null);
  assert.equal(
    parseCanvasNodeClipboardPayload(
      JSON.stringify({ version: 1, nodes: [], edges: [] })
    ),
    null
  );
});

test("canvas node duplicate limits block oversized duplicate actions", () => {
  const result = evaluateCanvasNodeDuplicateLimits({
    currentNodeCount: 10,
    duplicateNodeCount: CANVAS_NODE_DUPLICATE_ACTION_LIMIT + 1,
  });

  assert.equal(result.allowed, false);
  if (result.allowed) assert.fail("Expected duplicate action to be blocked.");
  assert.match(result.message, /up to 30 nodes/);
});

test("canvas node duplicate limits block total node overflow", () => {
  const result = evaluateCanvasNodeDuplicateLimits({
    currentNodeCount: CANVAS_NODE_TOTAL_LIMIT - 1,
    duplicateNodeCount: 2,
  });

  assert.equal(result.allowed, false);
  if (result.allowed) assert.fail("Expected total node overflow to be blocked.");
  assert.match(result.message, /up to 100 nodes/);
});

test("canvas node duplicate limits warn once the canvas is large", () => {
  const result = evaluateCanvasNodeDuplicateLimits({
    currentNodeCount: CANVAS_NODE_DUPLICATE_SOFT_LIMIT,
    duplicateNodeCount: 1,
  });

  assert.equal(result.allowed, true);
  if (!result.allowed) assert.fail("Expected duplicate action to be allowed.");
  assert.match(result.warning ?? "", /may reduce canvas performance/);
});
