import assert from "node:assert/strict";
import test from "node:test";
import {
  CANVAS_SPACE_STATE_VERSION,
  parseCanvasState,
  serializeCanvasState,
  type CanvasPersistedState,
} from "@/lib/canvas-space/persistence";
import type { CanvasGroup } from "@/lib/canvas-space/groups";

const groups: CanvasGroup[] = [
  {
    id: "group-1",
    bounds: { x: 40, y: 50, width: 360, height: 240 },
    color: "indigo",
    createdAt: "2026-05-10T00:00:00.000Z",
  },
  {
    id: "group-2",
    bounds: { x: 520, y: 120, width: 260, height: 180 },
    color: "emerald",
    createdAt: "2026-05-10T00:00:00.000Z",
  },
];

const validState: CanvasPersistedState = {
  version: CANVAS_SPACE_STATE_VERSION,
  savedAt: "2026-05-10T00:00:00.000Z",
  nodes: [
    {
      id: "1",
      type: "image",
      position: { x: 10, y: 20 },
      data: { type: "image", sourceMode: "generate", prompt: "cat" },
    },
  ],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  groups,
};

test("serializeCanvasState preserves optional groups", () => {
  const serialized = serializeCanvasState({
    nodes: validState.nodes,
    edges: validState.edges,
    viewport: validState.viewport,
    groups,
    now: () => new Date("2026-05-10T00:00:00.000Z"),
  });

  assert.deepEqual(JSON.parse(serialized), validState);
});

test("parseCanvasState reads grouped canvases and still accepts old canvases without groups", () => {
  assert.deepEqual(parseCanvasState(JSON.stringify(validState)), validState);

  const legacyState = {
    version: CANVAS_SPACE_STATE_VERSION,
    savedAt: "2026-05-10T00:00:00.000Z",
    nodes: validState.nodes,
    edges: validState.edges,
    viewport: validState.viewport,
  };

  assert.deepEqual(parseCanvasState(JSON.stringify(legacyState)), legacyState);
});

test("parseCanvasState strips invalid group records without rejecting the whole payload", () => {
  const parsed = parseCanvasState(
    JSON.stringify({
      ...validState,
      groups: [
        groups[0],
        {
          id: "broken",
          bounds: { x: 1, y: 2, width: "bad", height: 100 },
          color: "not-a-color",
          createdAt: "2026-05-10T00:00:00.000Z",
        },
      ],
    })
  );

  assert.deepEqual(parsed, {
    ...validState,
    groups: [groups[0]],
  });
});
