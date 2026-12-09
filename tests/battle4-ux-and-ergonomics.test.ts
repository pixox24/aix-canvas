import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { isCanvasConnectionAllowed } from "@/lib/canvas-space/connection-rules";
import {
  reconcileExplicitGroupMembershipOnNodeDrop,
  resolveCanvasGroupMembership,
  type CanvasGroup,
} from "@/lib/canvas-space/groups";
import {
  alignCanvasNodes,
  distributeCanvasNodes,
} from "@/lib/canvas-space/node-alignment";
import {
  parseCanvasState,
  serializeCanvasState,
} from "@/lib/canvas-space/persistence";
import {
  CANVAS_STARTER_TEMPLATES,
  buildCanvasStarterTemplateGraph,
} from "@/lib/canvas-space/starter-templates";
import { isCanvasNodeMenuType } from "@/components/canvas-space/canvas-node-registry";
import { readCanvasAreaImplementationSource } from "./helpers/canvas-node-sources";

function readRepoFile(...parts: string[]) {
  return readFileSync(join(process.cwd(), ...parts), "utf8");
}

test("Battle 4: Explicit group membership prevents bystander capture & resize drop-out while preserving legacy persistence", () => {
  const explicitGroup: CanvasGroup = {
    id: "group-explicit",
    name: "核心分镜组",
    nodeIds: ["member-1"],
    bounds: { x: 0, y: 0, width: 400, height: 400 },
    color: "indigo",
    createdAt: "2026-12-04T00:00:00.000Z",
  };

  // Even if member-1 grows so its center shifts outside bounds, AND bystander-2 sits right in the center,
  // explicit `nodeIds` keeps member-1 in the group and excludes bystander-2!
  const membership = resolveCanvasGroupMembership({
    nodes: [
      {
        id: "member-1",
        position: { x: 260, y: 260 },
        width: 500,
        height: 500,
      },
      {
        id: "bystander-2",
        position: { x: 100, y: 100 },
        width: 120,
        height: 120,
      },
    ],
    groups: [explicitGroup],
  });

  assert.deepEqual(membership, { "member-1": "group-explicit" });

  // Dropping member-1 completely outside removes it; dropping bystander-2 with center inside adds it
  const afterDragOut = reconcileExplicitGroupMembershipOnNodeDrop({
    groups: [explicitGroup],
    node: {
      id: "member-1",
      position: { x: 900, y: 900 },
      width: 200,
      height: 200,
    },
  });
  assert.deepEqual(afterDragOut[0]?.nodeIds, []);

  const afterDragIn = reconcileExplicitGroupMembershipOnNodeDrop({
    groups: afterDragOut,
    node: {
      id: "bystander-2",
      position: { x: 100, y: 100 },
      width: 120,
      height: 120,
    },
  });
  assert.deepEqual(afterDragIn[0]?.nodeIds, ["bystander-2"]);

  // Persistence round-trip preserves `name` and `nodeIds`
  const serialized = serializeCanvasState({
    nodes: [{ id: "member-1", type: "text", position: { x: 10, y: 20 } }],
    edges: [],
    groups: [explicitGroup],
    viewport: { x: 0, y: 0, zoom: 1 },
    now: () => new Date("2026-12-04T00:00:00.000Z"),
  });
  const parsed = parseCanvasState(serialized);
  assert.equal(parsed?.groups?.[0]?.name, "核心分镜组");
  assert.deepEqual(parsed?.groups?.[0]?.nodeIds, ["member-1"]);
});

test("Battle 4: Multi-selection alignCanvasNodes and distributeCanvasNodes position mixed-size nodes accurately", () => {
  const nodes = [
    { id: "a", position: { x: 100, y: 50 }, width: 100, height: 80, data: {} },
    { id: "b", position: { x: 300, y: 210 }, width: 200, height: 120, data: {} },
    { id: "c", position: { x: 700, y: 130 }, width: 100, height: 100, data: {} },
  ] as any[];
  const selected = new Set(["a", "b", "c"]);

  const alignedLeft = alignCanvasNodes(nodes, selected, "left");
  assert.deepEqual(
    alignedLeft.map((n) => n.position.x),
    [100, 100, 100]
  );

  const alignedRight = alignCanvasNodes(nodes, selected, "right");
  // maxRight = 700 + 100 = 800 -> [700, 600, 700]
  assert.deepEqual(
    alignedRight.map((n) => n.position.x),
    [700, 600, 700]
  );

  const alignedCenterY = alignCanvasNodes(nodes, selected, "center-y");
  // minTop = 50, maxBottom = 210 + 120 = 330 -> midY = 190 -> [150, 130, 140]
  assert.deepEqual(
    alignedCenterY.map((n) => n.position.y),
    [150, 130, 140]
  );

  const distributedH = distributeCanvasNodes(nodes, selected, "horizontal");
  // totalSpan = 800 - 100 = 700, sumWidths = 100 + 200 + 100 = 400 -> gap = 150
  // a: 100..200, b: 350..550, c: 700..800
  assert.deepEqual(
    distributedH.map((n) => n.position.x),
    [100, 350, 700]
  );
});

test("Battle 4: Starter workflow templates build valid nodes, legal connections, and explicit groups", () => {
  assert.equal(CANVAS_STARTER_TEMPLATES.length, 10);

  for (const meta of CANVAS_STARTER_TEMPLATES) {
    const graph = buildCanvasStarterTemplateGraph(meta.id);
    assert.ok(graph.nodes.length >= 3, `${meta.id} should create >= 3 nodes`);
    assert.equal(
      meta.nodeCount,
      graph.nodes.length,
      `${meta.id} metadata nodeCount must match actual graph node count`
    );
    assert.ok(
      meta.flowSteps.length >= 3,
      `${meta.id} should declare >= 3 flowSteps`
    );
    assert.equal(
      existsSync(
        join(process.cwd(), "public", meta.thumbnailSrc.replace(/^\/+/, ""))
      ),
      true,
      `${meta.id} thumbnail ${meta.thumbnailSrc} must exist under public/`
    );
    assert.ok(graph.edges.length >= 2, `${meta.id} should create >= 2 edges`);
    assert.equal(graph.groups.length, 1);
    assert.ok(graph.groups[0]?.name);
    assert.deepEqual(
      graph.groups[0]?.nodeIds,
      graph.nodes.map((n) => n.id)
    );

    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
    for (const node of graph.nodes) {
      assert.equal(
        isCanvasNodeMenuType(node.type ?? ""),
        true,
        `Template ${meta.id} uses unsupported node type ${node.type}`
      );
    }

    for (const edge of graph.edges) {
      const sourceNode = nodeById.get(edge.source);
      const targetNode = nodeById.get(edge.target);
      assert.ok(sourceNode && targetNode);
      assert.equal(
        isCanvasConnectionAllowed({
          sourceNodeType: sourceNode.type,
          sourceHandleId: edge.sourceHandle,
          targetNodeType: targetNode.type,
          targetHandleId: edge.targetHandle,
        }),
        true,
        `Template ${meta.id} edge ${edge.id} must satisfy port connection rules`
      );
    }
  }
});

test("Battle 4: Spatial navigation, shortcut guards, No-model bridges, and node parity are wired", () => {
  const canvasAreaSrc = readCanvasAreaImplementationSource();
  assert.match(canvasAreaSrc, /panOnScroll=\{true\}/);
  assert.match(canvasAreaSrc, /zoomOnPinch=\{true\}/);
  assert.match(canvasAreaSrc, /zoomOnDoubleClick=\{false\}/);
  assert.match(canvasAreaSrc, /event\.code === "Space"/);
  assert.match(canvasAreaSrc, /handlePaneDoubleClick/);

  const nodeShortcutsSrc = readRepoFile(
    "components",
    "canvas-space",
    "useCanvasNodeShortcuts.ts"
  );
  assert.match(nodeShortcutsSrc, /isInteractiveActivationTarget/);

  // Verify zero dead "No model" / "No upscale model" / "No cutout model" pills remain
  const aiNodeFiles = [
    ["components", "canvas-space", "nodes", "image-generator", "ImageGeneratorControls.tsx"],
    ["components", "canvas-space", "nodes", "image-edit", "ImageEditControls.tsx"],
    ["components", "canvas-space", "nodes", "PromptGeneratorNode.tsx"],
    ["components", "canvas-space", "nodes", "ImageToPromptNode.tsx"],
    ["components", "canvas-space", "nodes", "ImageUpscaleNode.tsx"],
    ["components", "canvas-space", "nodes", "BackgroundRemovalNode.tsx"],
  ];
  for (const fileParts of aiNodeFiles) {
    const src = readRepoFile(...fileParts);
    assert.doesNotMatch(
      src,
      /"No (upscale |cutout )?model"/,
      `${fileParts.join("/")} should replace dead 'No model' label with interactive provider settings bridge`
    );
    assert.match(
      src,
      /openProviderSettings/,
      `${fileParts.join("/")} should invoke openProviderSettings when unconfigured`
    );
  }

  // Verify ImageFrameNode split, Upscale/BgRemoval compare + checkerboard, ImageTools upstream refresh
  const frameSrc = readRepoFile(
    "components",
    "canvas-space",
    "nodes",
    "ImageFrameNode.tsx"
  );
  assert.match(frameSrc, /CanvasImageSplitQuickActions/);
  assert.match(frameSrc, /splitImageIntoDataUrls/);

  const upscaleSrc = readRepoFile(
    "components",
    "canvas-space",
    "nodes",
    "ImageUpscaleNode.tsx"
  );
  assert.match(upscaleSrc, /CanvasImageComparePreview/);

  const bgRemovalSrc = readRepoFile(
    "components",
    "canvas-space",
    "nodes",
    "BackgroundRemovalNode.tsx"
  );
  assert.match(bgRemovalSrc, /CanvasImageComparePreview/);
  assert.match(bgRemovalSrc, /CANVAS_ALPHA_CHECKERBOARD_STYLE/);

  const toolsSrc = readRepoFile(
    "components",
    "canvas-space",
    "nodes",
    "ImageToolsNode.tsx"
  );
  assert.match(toolsSrc, /previousUpstreamImageRef/);
  assert.match(toolsSrc, /重新调整裁剪/);
});
