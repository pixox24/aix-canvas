import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveCanvasEdges,
  getCanvasEndpointDisconnectTooltip,
  getCanvasEdgesForEndpoint,
  isCanvasEdgeFrozen,
} from "@/lib/canvas-space/edge-state";

const edges = [
  {
    id: "edge-a",
    source: "source-1",
    sourceHandle: "out",
    target: "target-1",
    targetHandle: "in",
  },
  {
    id: "edge-b",
    source: "source-1",
    sourceHandle: "out",
    target: "target-2",
    targetHandle: "in",
    data: { isFrozen: true },
  },
  {
    id: "edge-c",
    source: "source-2",
    sourceHandle: "out",
    target: "target-1",
    targetHandle: "in",
  },
];

test("canvas edge state treats frozen edges as inactive", () => {
  assert.equal(isCanvasEdgeFrozen(edges[0]), false);
  assert.equal(isCanvasEdgeFrozen(edges[1]), true);
  assert.deepEqual(
    getActiveCanvasEdges(edges).map((edge) => edge.id),
    ["edge-a", "edge-c"]
  );
});

test("canvas edge state resolves all edges attached to one endpoint", () => {
  assert.deepEqual(
    getCanvasEdgesForEndpoint(edges, {
      nodeId: "source-1",
      handleId: "out",
      role: "source",
    }).map((edge) => edge.id),
    ["edge-a", "edge-b"]
  );

  assert.deepEqual(
    getCanvasEdgesForEndpoint(edges, {
      nodeId: "target-1",
      handleId: "in",
      role: "target",
    }).map((edge) => edge.id),
    ["edge-a", "edge-c"]
  );
});

test("canvas endpoint disconnect tooltip stays compact", () => {
  assert.equal(getCanvasEndpointDisconnectTooltip(1), "断开");
  assert.equal(getCanvasEndpointDisconnectTooltip(5), "断开x5");
});
