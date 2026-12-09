import assert from "node:assert/strict";
import test from "node:test";
import {
  expandCanvasGroupBounds,
  orderCanvasNodesByInternalDependencies,
} from "@/lib/canvas-space/groups";
import { readCanvasAreaImplementationSource } from "./helpers/canvas-node-sources";

function readCanvasAreaSource() {
  return readCanvasAreaImplementationSource();
}

test("selected nodes are ordered by internal dependencies before a group run", () => {
  const nodes = [{ id: "b" }, { id: "a" }, { id: "c" }];
  const ordered = orderCanvasNodesByInternalDependencies({
    nodes,
    edges: [
      { id: "ab", source: "a", target: "b" },
      { id: "bc", source: "b", target: "c" },
    ],
  });

  assert.deepEqual(
    ordered.map((node) => node.id),
    ["a", "b", "c"]
  );
});

test("group creation uses selected node bounds plus 32px padding", () => {
  assert.deepEqual(
    expandCanvasGroupBounds({ x: 100, y: 80, width: 300, height: 160 }, 32),
    { x: 68, y: 48, width: 364, height: 224 }
  );

  const source = readCanvasAreaSource();
  assert.match(source, /expandCanvasGroupBounds\(bounds,\s*32\)/);
});

test("group actions are undoable and keep duplicate edges internal", () => {
  const source = readCanvasAreaSource();

  assert.match(source, /past\.current\.push\(\{[\s\S]*groups:/);
  assert.match(source, /future\.current\.push\(\{[\s\S]*groups:/);
  assert.match(source, /edge\)\s*=>[\s\S]*targetNodeIds\.has\(edge\.source\)[\s\S]*targetNodeIds\.has\(edge\.target\)/);
  assert.match(source, /setSelectedGroupId\(nextGroup\.id\)/);
});

test("group duplication pins copied nodes to the copied group", () => {
  const source = readCanvasAreaSource();

  assert.match(source, /pinCanvasGroupMembership/);
  assert.match(source, /groupMembershipRef\.current\s*=\s*pinCanvasGroupMembership/);
  assert.match(source, /nodeIds:\s*duplicated\.nodes\.map\(\(node\)\s*=>\s*node\.id\)/);
  assert.match(source, /groupId:\s*nextGroup\.id/);
});

test("group delete removes member nodes and connected edges", () => {
  const source = readCanvasAreaSource();

  assert.match(source, /memberNodeIds/);
  assert.match(source, /currentNodes\.filter\(\(node\)\s*=>\s*!memberNodeIds\.has\(node\.id\)\)/);
  assert.match(source, /!memberNodeIds\.has\(edge\.source\)\s*&&\s*!memberNodeIds\.has\(edge\.target\)/);
});
