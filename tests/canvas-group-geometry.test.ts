import assert from "node:assert/strict";
import test from "node:test";
import {
  expandCanvasGroupBounds,
  getCanvasRectangleOverlapArea,
  mergeCanvasGroupBounds,
  measureCanvasNodeBounds,
  measureCanvasNodesBounds,
  orderCanvasNodesByInternalDependencies,
  pinCanvasGroupMembership,
  resolveCanvasGroupMembership,
  type CanvasGroup,
} from "@/lib/canvas-space/groups";

function group(
  id: string,
  bounds: CanvasGroup["bounds"],
  color: CanvasGroup["color"] = "indigo"
): CanvasGroup {
  return {
    id,
    bounds,
    color,
    createdAt: "2026-05-10T00:00:00.000Z",
  };
}

test("expandCanvasGroupBounds adds padding on every side", () => {
  assert.deepEqual(
    expandCanvasGroupBounds({ x: 100, y: 120, width: 300, height: 200 }, 32),
    { x: 68, y: 88, width: 364, height: 264 }
  );
});

test("measureCanvasNodeBounds uses the largest known rendered node size", () => {
  assert.deepEqual(
    measureCanvasNodeBounds({
      id: "node-with-larger-rendered-size",
      position: { x: 100, y: 80 },
      width: 100,
      height: 90,
      measured: { width: 132, height: 118 },
    }),
    { x: 100, y: 80, width: 132, height: 118 }
  );
});

test("measureCanvasNodesBounds includes measured overflow across selected nodes", () => {
  assert.deepEqual(
    measureCanvasNodesBounds([
      {
        id: "left",
        position: { x: 40, y: 60 },
        width: 100,
        height: 80,
        measured: { width: 128, height: 96 },
      },
      {
        id: "right",
        position: { x: 220, y: 130 },
        width: 120,
        height: 90,
        measured: { width: 144, height: 132 },
      },
    ]),
    { x: 40, y: 60, width: 324, height: 202 }
  );
});

test("mergeCanvasGroupBounds covers every input rectangle", () => {
  assert.deepEqual(
    mergeCanvasGroupBounds([
      { x: 80, y: 120, width: 100, height: 90 },
      { x: 60, y: 96, width: 80, height: 120 },
      { x: 220, y: 140, width: 72, height: 64 },
    ]),
    { x: 60, y: 96, width: 232, height: 120 }
  );
});

test("getCanvasRectangleOverlapArea returns the positive overlap area", () => {
  assert.equal(
    getCanvasRectangleOverlapArea(
      { x: 0, y: 0, width: 100, height: 80 },
      { x: 50, y: 20, width: 100, height: 80 }
    ),
    3000
  );
  assert.equal(
    getCanvasRectangleOverlapArea(
      { x: 0, y: 0, width: 100, height: 80 },
      { x: 120, y: 20, width: 100, height: 80 }
    ),
    0
  );
});

test("pinCanvasGroupMembership assigns copied nodes to the copied group", () => {
  assert.deepEqual(
    pinCanvasGroupMembership({
      membership: { "node-1": "group-a" },
      nodeIds: ["node-1-copy", "node-2-copy"],
      groupId: "group-a-copy",
    }),
    {
      "node-1": "group-a",
      "node-1-copy": "group-a-copy",
      "node-2-copy": "group-a-copy",
    }
  );
});

test("resolveCanvasGroupMembership skips node geometry when no groups are present", () => {
  const nodes = [
    {
      get id() {
        throw new Error("node geometry should not be read without groups");
      },
      get position() {
        throw new Error("node geometry should not be read without groups");
      },
      get width() {
        throw new Error("node geometry should not be read without groups");
      },
      get height() {
        throw new Error("node geometry should not be read without groups");
      },
    },
  ] as any;

  assert.deepEqual(
    resolveCanvasGroupMembership({
      nodes,
      groups: [],
      previousMembership: { "node-1": "group-a" },
    }),
    {},
  );
});

test("resolveCanvasGroupMembership returns a stable empty membership without groups", () => {
  const first = resolveCanvasGroupMembership({
    nodes: [{ id: "node-1", position: { x: 0, y: 0 }, width: 80, height: 80 }],
    groups: [],
  });
  const second = resolveCanvasGroupMembership({
    nodes: [
      { id: "node-2", position: { x: 120, y: 80 }, width: 100, height: 90 },
    ],
    groups: [],
  });

  assert.equal(first, second);
  assert.deepEqual(first, {});
});

test("resolveCanvasGroupMembership keeps the previous group while the node center remains inside", () => {
  const groups = [
    group("group-a", { x: 0, y: 0, width: 160, height: 160 }),
    group("group-b", { x: 220, y: 0, width: 160, height: 160 }),
  ];

  const result = resolveCanvasGroupMembership({
    nodes: [
      { id: "node-1", position: { x: 40, y: 40 }, width: 80, height: 80 },
    ],
    groups,
    previousMembership: { "node-1": "group-a" },
  });

  assert.deepEqual(result, { "node-1": "group-a" });
});

test("resolveCanvasGroupMembership drops the previous group once the node center leaves", () => {
  const groups = [
    group("group-a", { x: 0, y: 0, width: 160, height: 160 }),
  ];

  const result = resolveCanvasGroupMembership({
    nodes: [
      { id: "node-1", position: { x: 130, y: 40 }, width: 80, height: 80 },
    ],
    groups,
    previousMembership: { "node-1": "group-a" },
  });

  assert.deepEqual(result, {});
});

test("resolveCanvasGroupMembership ignores overlap until the node center is inside", () => {
  const groups = [
    group("group-a", { x: 0, y: 0, width: 160, height: 160 }),
  ];

  const result = resolveCanvasGroupMembership({
    nodes: [
      { id: "node-1", position: { x: -60, y: 40 }, width: 100, height: 80 },
    ],
    groups,
  });

  assert.deepEqual(result, {});
});

test("resolveCanvasGroupMembership chooses a center-containing group after leaving the previous group", () => {
  const groups = [
    group("group-a", { x: 0, y: 0, width: 160, height: 160 }),
    group("group-b", { x: 90, y: 0, width: 160, height: 160 }),
  ];

  const result = resolveCanvasGroupMembership({
    nodes: [
      { id: "node-1", position: { x: 170, y: 40 }, width: 80, height: 80 },
    ],
    groups,
    previousMembership: { "node-1": "group-a" },
  });

  assert.deepEqual(result, { "node-1": "group-b" });
});

test("orderCanvasNodesByInternalDependencies sorts selected nodes topologically and falls back on cycles", () => {
  const nodes = [
    { id: "c" },
    { id: "a" },
    { id: "b" },
    { id: "a" },
  ];

  assert.deepEqual(
    orderCanvasNodesByInternalDependencies({
      nodes,
      edges: [
        { id: "e1", source: "a", target: "b" },
        { id: "e2", source: "b", target: "c" },
      ],
    }).map((node) => node.id),
    ["a", "b", "c"]
  );

  assert.deepEqual(
    orderCanvasNodesByInternalDependencies({
      nodes: [
        { id: "c" },
        { id: "a" },
        { id: "b" },
      ],
      edges: [
        { id: "e1", source: "a", target: "b" },
        { id: "e2", source: "b", target: "a" },
      ],
    }).map((node) => node.id),
    ["c", "a", "b"]
  );
});
