import assert from "node:assert/strict";
import test from "node:test";
import type { Node } from "@xyflow/react";
import {
  hydrateCanvasRuntimeNodeSizeHints,
  hydrateCanvasRuntimeNodesSizeHints,
} from "@/lib/canvas-space/node-size-hints";
import {
  parseCanvasState,
  serializeCanvasState,
} from "@/lib/canvas-space/persistence";

test("hydrates runtime size hints from persisted node data size", () => {
  const node = hydrateCanvasRuntimeNodeSizeHints({
    id: "text-1",
    type: "text",
    position: { x: 10, y: 20 },
    data: {
      width: 512,
      height: 256,
    },
  } as Node);

  assert.equal(node.initialWidth, 512);
  assert.equal(node.initialHeight, 256);
  assert.deepEqual(node.measured, { width: 512, height: 256 });
});

test("hydrates runtime size hints from known default node dimensions", () => {
  const nodes = hydrateCanvasRuntimeNodesSizeHints([
    {
      id: "image-1",
      type: "image",
      position: { x: 0, y: 0 },
      data: {},
    },
    {
      id: "text-1",
      type: "text",
      position: { x: 300, y: 0 },
      data: {},
    },
    {
      id: "asset-1",
      type: "imageAsset",
      position: { x: 600, y: 0 },
      data: {},
    },
  ] as Node[]);

  assert.deepEqual(nodes.map((node) => node.measured), [
    { width: 600, height: 600 },
    { width: 400, height: 228 },
    { width: 400, height: 400 },
  ]);
});

test("does not overwrite existing runtime measurements", () => {
  const node = hydrateCanvasRuntimeNodeSizeHints({
    id: "asset-1",
    type: "imageAsset",
    position: { x: 0, y: 0 },
    measured: { width: 444, height: 333 },
    data: {
      width: 400,
      height: 400,
    },
  } as Node);

  assert.deepEqual(node.measured, { width: 444, height: 333 });
  assert.equal(node.initialWidth, 400);
  assert.equal(node.initialHeight, 400);
});

test("runtime size hints stay out of persisted canvas state", () => {
  const hydratedNode = hydrateCanvasRuntimeNodeSizeHints({
    id: "text-1",
    type: "text",
    position: { x: 0, y: 0 },
    data: {
      text: "hello",
    },
  } as Node);
  const serialized = serializeCanvasState({
    nodes: [hydratedNode as any],
    edges: [],
    now: () => new Date("2026-06-14T00:00:00.000Z"),
  });
  const parsed = parseCanvasState(serialized);

  assert.deepEqual(parsed?.nodes[0], {
    id: "text-1",
    type: "text",
    position: { x: 0, y: 0 },
    data: {
      text: "hello",
    },
  });
});
