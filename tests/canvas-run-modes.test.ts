import assert from "node:assert/strict";
import test from "node:test";
import { readCanvasNodeImplementationSource } from "./helpers/canvas-node-sources";
import {
  buildCanvasFreezePatch,
  canFreezeCanvasNode,
  collectExistingConnectedInputs,
  collectRunToHereConnectedInputs,
  getCanvasNodeOutput,
  getFrozenCanvasNodeOutput,
  resolveOrderedCanvasImageInputs,
} from "@/lib/canvas-space/run-modes";

function readCanvasNodeSource(fileName: string) {
  return readCanvasNodeImplementationSource(fileName);
}

const textNode = {
  id: "text-1",
  type: "text",
  data: { text: "existing text" },
};

const imageNode = {
  id: "image-1",
  type: "image",
  data: {
    type: "image",
    sourceMode: "upload",
    imageSrc: "data:image/png;base64,abc",
  },
};

test("getCanvasNodeOutput reads text and image outputs by target handle", () => {
  assert.equal(getCanvasNodeOutput(textNode, "text-in"), "existing text");
  assert.equal(
    getCanvasNodeOutput(imageNode, "img-in"),
    "data:image/png;base64,abc",
  );
  assert.equal(getCanvasNodeOutput(textNode, "img-in"), null);
});

test("getCanvasNodeOutput reads unified generated image outputs", () => {
  assert.equal(
    getCanvasNodeOutput(
      {
        id: "generated-image",
        type: "image",
        data: {
          type: "image",
          sourceMode: "generate",
          image: "data:image/png;base64,generated",
        },
      },
      "img-in",
    ),
    "data:image/png;base64,generated",
  );
});

test("collectExistingConnectedInputs groups existing upstream outputs without executing upstream nodes", () => {
  const result = collectExistingConnectedInputs({
    targetNodeId: "edit-1",
    nodes: [textNode, imageNode],
    edges: [
      {
        id: "e1",
        source: "text-1",
        target: "edit-1",
        targetHandle: "text-in",
      },
      {
        id: "e2",
        source: "image-1",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });

  assert.deepEqual(result, {
    textInputs: ["existing text"],
    imageInput: "data:image/png;base64,abc",
    imageInputs: ["data:image/png;base64,abc"],
    sourceEdges: [
      {
        id: "e1",
        source: "text-1",
        target: "edit-1",
        targetHandle: "text-in",
      },
      {
        id: "e2",
        source: "image-1",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });
});

test("collectExistingConnectedInputs preserves ordered image stack outputs", () => {
  const result = collectExistingConnectedInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "stack-1",
        type: "image",
        data: {
          type: "image",
          sourceMode: "upload",
          images: [
            { id: "a", imageSrc: "data:image/png;base64,A" },
            { id: "b", imageSrc: "data:image/png;base64,B" },
          ],
        },
      },
    ],
    edges: [
      {
        id: "e1",
        source: "stack-1",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });

  assert.equal(result.imageInput, "data:image/png;base64,A");
  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,A",
    "data:image/png;base64,B",
  ]);
});

test("resolveOrderedCanvasImageInputs sorts connected image nodes left to right", () => {
  const result = resolveOrderedCanvasImageInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "right",
        type: "image",
        position: { x: 500, y: 40 },
        data: {
          type: "image",
          sourceMode: "upload",
          imageSrc: "data:image/png;base64,RIGHT",
        },
      },
      {
        id: "left",
        type: "image",
        position: { x: 100, y: 200 },
        data: {
          type: "image",
          sourceMode: "upload",
          imageSrc: "data:image/png;base64,LEFT",
        },
      },
    ],
    edges: [
      {
        id: "e-right",
        source: "right",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e-left",
        source: "left",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });

  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,LEFT",
    "data:image/png;base64,RIGHT",
  ]);
});

test("resolveOrderedCanvasImageInputs sorts same-column image nodes top to bottom within 100px", () => {
  const result = resolveOrderedCanvasImageInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "lower",
        type: "image",
        position: { x: 180, y: 420 },
        data: {
          type: "image",
          sourceMode: "upload",
          imageSrc: "data:image/png;base64,LOWER",
        },
      },
      {
        id: "upper",
        type: "image",
        position: { x: 110, y: 80 },
        data: {
          type: "image",
          sourceMode: "upload",
          imageSrc: "data:image/png;base64,UPPER",
        },
      },
      {
        id: "right",
        type: "image",
        position: { x: 340, y: 10 },
        data: {
          type: "image",
          sourceMode: "upload",
          imageSrc: "data:image/png;base64,RIGHT",
        },
      },
    ],
    edges: [
      {
        id: "e-lower",
        source: "lower",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e-right",
        source: "right",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e-upper",
        source: "upper",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });

  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,UPPER",
    "data:image/png;base64,LOWER",
    "data:image/png;base64,RIGHT",
  ]);
});

test("resolveOrderedCanvasImageInputs expands stacks after sorting source nodes by geometry", () => {
  const result = resolveOrderedCanvasImageInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "right-single",
        type: "image",
        position: { x: 420, y: 80 },
        data: {
          type: "image",
          sourceMode: "upload",
          imageSrc: "data:image/png;base64,C",
        },
      },
      {
        id: "left-stack",
        type: "image",
        position: { x: 80, y: 220 },
        data: {
          type: "image",
          sourceMode: "upload",
          images: [
            { id: "s1", imageSrc: "data:image/png;base64,S1" },
            { id: "s2", imageSrc: "data:image/png;base64,S2" },
          ],
        },
      },
    ],
    edges: [
      {
        id: "e-single",
        source: "right-single",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e-stack",
        source: "left-stack",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });

  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,S1",
    "data:image/png;base64,S2",
    "data:image/png;base64,C",
  ]);
  assert.deepEqual(
    result.items.map((item) => item.imageSrc),
    result.imageInputs,
  );
});

test("resolveOrderedCanvasImageInputs prefers frozen image outputs over stale node images", () => {
  const result = resolveOrderedCanvasImageInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "frozen-image",
        type: "image",
        position: { x: 0, y: 0 },
        data: {
          type: "image",
          sourceMode: "generate",
          image: "data:image/png;base64,STALE",
          isFrozen: true,
          frozenOutput: "data:image/png;base64,FROZEN",
          frozenOutputKind: "image",
        },
      },
    ],
    edges: [
      {
        id: "e-frozen",
        source: "frozen-image",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
  });

  assert.deepEqual(result.imageInputs, ["data:image/png;base64,FROZEN"]);
});

test("collectRunToHereConnectedInputs uses frozen image outputs without executing upstream nodes", async () => {
  const executedNodeIds: string[] = [];
  const result = await collectRunToHereConnectedInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "frozen-image",
        type: "image",
        data: {
          type: "image",
          sourceMode: "generate",
          image: "data:image/png;base64,STALE",
          isFrozen: true,
          frozenOutput: "data:image/png;base64,FROZEN",
          frozenOutputKind: "image",
        },
      },
    ],
    edges: [
      {
        id: "e-frozen",
        source: "frozen-image",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
    runSourceNode: async (nodeId: string) => {
      executedNodeIds.push(nodeId);
      return "data:image/png;base64,FRESH";
    },
  });

  assert.deepEqual(executedNodeIds, []);
  assert.deepEqual(result.imageInputs, ["data:image/png;base64,FROZEN"]);
  assert.equal(result.imageInput, "data:image/png;base64,FROZEN");
  assert.deepEqual(result.missingSourceEdges, []);
});

test("collectRunToHereConnectedInputs uses frozen text outputs without executing upstream nodes", async () => {
  const executedNodeIds: string[] = [];
  const result = await collectRunToHereConnectedInputs({
    targetNodeId: "prompt-1",
    nodes: [
      {
        id: "frozen-text",
        type: "text",
        data: {
          text: "stale text",
          isFrozen: true,
          frozenOutput: "frozen text",
          frozenOutputKind: "text",
        },
      },
    ],
    edges: [
      {
        id: "e-frozen-text",
        source: "frozen-text",
        target: "prompt-1",
        targetHandle: "text-in",
      },
    ],
    runSourceNode: async (nodeId: string) => {
      executedNodeIds.push(nodeId);
      return "fresh text";
    },
  });

  assert.deepEqual(executedNodeIds, []);
  assert.deepEqual(result.textInputs, ["frozen text"]);
  assert.deepEqual(result.missingSourceEdges, []);
});

test("collectRunToHereConnectedInputs falls back to edge order when image positions are tied", async () => {
  const result = await collectRunToHereConnectedInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "image-1",
        type: "image",
        data: {
          type: "image",
          sourceMode: "generate",
          image: "data:image/png;base64,STALE",
        },
      },
      {
        id: "image-2",
        type: "image",
        data: { type: "image", sourceMode: "generate" },
      },
    ],
    edges: [
      {
        id: "e1",
        source: "image-1",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e2",
        source: "image-2",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
    runSourceNode: async (nodeId: string) =>
      nodeId === "image-1"
        ? "data:image/png;base64,FRESH_A"
        : "data:image/png;base64,FRESH_B",
  });

  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,FRESH_A",
    "data:image/png;base64,FRESH_B",
  ]);
  assert.equal(result.imageInput, "data:image/png;base64,FRESH_A");
  assert.deepEqual(result.missingSourceEdges, []);
});

test("collectRunToHereConnectedInputs sorts run image inputs by canvas geometry", async () => {
  const result = await collectRunToHereConnectedInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "right",
        type: "image",
        position: { x: 500, y: 40 },
        data: { type: "image", sourceMode: "generate" },
      },
      {
        id: "left",
        type: "image",
        position: { x: 100, y: 200 },
        data: { type: "image", sourceMode: "generate" },
      },
    ],
    edges: [
      {
        id: "e-right",
        source: "right",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e-left",
        source: "left",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
    runSourceNode: async (nodeId: string) =>
      nodeId === "right"
        ? "data:image/png;base64,RIGHT"
        : "data:image/png;base64,LEFT",
  });

  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,LEFT",
    "data:image/png;base64,RIGHT",
  ]);
});

test("collectRunToHereConnectedInputs expands explicit image stacks before later images", async () => {
  const result = await collectRunToHereConnectedInputs({
    targetNodeId: "edit-1",
    nodes: [
      {
        id: "stack-1",
        type: "image",
        data: {
          type: "image",
          sourceMode: "upload",
          images: [
            { id: "a", imageSrc: "data:image/png;base64,A" },
            { id: "b", imageSrc: "data:image/png;base64,B" },
          ],
        },
      },
      {
        id: "image-2",
        type: "image",
        data: { type: "image", sourceMode: "generate" },
      },
    ],
    edges: [
      {
        id: "e1",
        source: "stack-1",
        target: "edit-1",
        targetHandle: "img-in",
      },
      {
        id: "e2",
        source: "image-2",
        target: "edit-1",
        targetHandle: "img-in",
      },
    ],
    runSourceNode: async (nodeId: string) =>
      nodeId === "stack-1"
        ? "data:image/png;base64,A"
        : "data:image/png;base64,C",
  });

  assert.deepEqual(result.imageInputs, [
    "data:image/png;base64,A",
    "data:image/png;base64,B",
    "data:image/png;base64,C",
  ]);
  assert.equal(result.imageInput, "data:image/png;base64,A");
});

test("pipeline nodes use current-run handlers to read existing upstream outputs", () => {
  const pipelineNodeFiles = [
    "TextNode.tsx",
    "PromptGeneratorNode.tsx",
    "ImageToPromptNode.tsx",
    "ImageNode.tsx",
    "ImageEditNode.tsx",
    "ImageToolsNode.tsx",
  ];

  for (const fileName of pipelineNodeFiles) {
    const source = readCanvasNodeSource(fileName);
    const currentHandler =
      source.match(
        /const handleRunCurrentNode = async \(\) => \{[\s\S]*?\n  \};/,
      )?.[0] ??
      source.match(
        /const handleRunCurrentNode = useCallback\(async \(\) => \{[\s\S]*?\n  \},/,
      )?.[0] ??
      (fileName === "ImageNode.tsx"
        ? source.match(
            /const handleRunCurrentNode = useCallback\([\s\S]*?\n  \);/,
          )?.[0] ??
          source.match(
            /const runCurrent = useCallback\(async \(\) => \{[\s\S]*?\n  \},/,
          )?.[0]
        : undefined);

    assert.ok(currentHandler, fileName);
    assert.doesNotMatch(currentHandler, /runCanvasNode/, fileName);
    assert.match(
      source,
      /collectExistingConnectedInputs/,
      `${fileName} should read current upstream outputs through the shared collector`
    );
    assert.match(
      source,
      /const handleRunToHere = async|const handleRunToHere = useCallback|const runToHere = useCallback/,
      fileName,
    );
  }
});

test("runnable node runners dispatch current mode to current-run handlers", () => {
  const pipelineNodeFiles = [
    "TextNode.tsx",
    "PromptGeneratorNode.tsx",
    "ImageToPromptNode.tsx",
    "ImageNode.tsx",
    "ImageEditNode.tsx",
    "ImageToolsNode.tsx",
  ];

  for (const fileName of pipelineNodeFiles) {
    const source = readCanvasNodeSource(fileName);

    assert.match(
      source,
      /context\.mode\s*===\s*["']current["'][\s\S]*handleRunCurrentNode/,
      fileName,
    );
  }
});

test("image frame nodes read connected upstream image data into their own output", () => {
  const source = readCanvasNodeSource("ImageFrameNode.tsx");

  assert.match(
    source,
    /useEdges/,
    "ImageFrameNode should observe canvas edges",
  );
  assert.match(
    source,
    /useNodesData/,
    "ImageFrameNode should read upstream node data",
  );
  assert.match(
    source,
    /getCanvasImageOutputs/,
    "ImageFrameNode should resolve image output with the shared reader",
  );
  assert.match(
    source,
    /if \(isFrozen\) \{\s*return;\s*\}/,
    "Frozen image frames should not be overwritten by upstream changes",
  );
  assert.match(
    source,
    /buildCanvasImageStackPatch\([\s\S]*incomingImages\.map/,
    "ImageFrameNode should persist received upstream images as a stack",
  );
});

test("image edit nodes reuse image output helpers for downstream display nodes", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");

  assert.match(source, /syncGeneratedImageToDownstream/);
  assert.match(source, /getOutgoingCanvasImageEdges/);
  assert.match(source, /buildImageFrameOutputNodeForCanvasImage/);
  assert.match(source, /finishImageEditRun\(\{/);
  assert.match(
    source,
    /syncGeneratedImageToDownstream\(result\.imageUrl,\s*result\.imageAsset\)/,
  );
});

test("image edit run-to-here uses the shared connected input collector", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");

  assert.match(source, /handleRunCurrentNode/);
  assert.match(source, /resolveOrderedCanvasImageInputs/);
  assert.match(source, /handleRunToHere/);
  assert.match(source, /collectRunToHereConnectedInputs/);
  assert.match(source, /executeImageEditCurrentRun/);
});

test("image edit renders connected image input order in a dedicated expanding tray", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");

  assert.match(source, /orderedConnectedImageInputs/);
  assert.match(source, /resolveOrderedCanvasImageInputs/);
  assert.match(source, /data-image-edit-input-tray/);
  assert.match(source, /data-image-edit-input-strip/);
  assert.match(
    source,
    /connectedInputTrayHeight=\{IMAGE_EDIT_CONNECTED_INPUT_TRAY_HEIGHT\}/,
  );
  assert.match(source, /aria-label=\{`Input image \$\{index \+ 1\}`\}/);
  assert.match(source, /overflow-hidden/);
  assert.match(
    source,
    /animate=\{\s*[\s\S]*height:\s*hasConnectedImageInputs\s*\?\s*connectedInputTrayHeight\s*:\s*0/,
  );
  assert.match(
    source,
    /animate=\{\s*[\s\S]*opacity:\s*hasConnectedImageInputs\s*\?\s*1\s*:\s*0/,
  );
  assert.match(source, /h-16/);
  assert.doesNotMatch(source, /h-28/);
  assert.match(source, /nodrag nopan nowheel/);
});

test("image edit connected image tray expands below the fixed top content without changing textarea height", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");
  const trayMatch = source.match(
    /data-image-edit-input-tray[\s\S]*?className="([^"]+)"/,
  );
  const trayClass = trayMatch?.[1] ?? "";

  assert.match(trayClass, /overflow-hidden/);
  assert.match(source, /data-image-edit-input-strip/);
  assert.match(source, /overflow-x-auto/);
  assert.doesNotMatch(source, /connectedImageInputItems\.length > 0 \? "h-28" : "h-16"/);
  assert.doesNotMatch(trayClass, /absolute/);
  assert.doesNotMatch(trayClass, /top-3/);
});

test("image edit ratio icons use explicit metadata instead of ratio string guesses", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");

  assert.match(source, /iconClassName/);
  assert.doesNotMatch(source, /selectedRatio\.id\.includes/);
  assert.doesNotMatch(source, /ratio\.id\.includes/);
  assert.match(source, /CANVAS_RATIO_OPTIONS\.map/);
  assert.match(source, /RATIO_ICON_MAP\[ratio\]/);
  assert.match(
    source,
    /"16:9":\s*\{\s*icon:\s*RectangleHorizontal/,
  );
  assert.match(
    source,
    /"9:16":\s*\{\s*icon:\s*RectangleVertical/,
  );
});

test("freeze patch stores the current usable output and output kind", () => {
  assert.deepEqual(buildCanvasFreezePatch(imageNode), {
    isFrozen: true,
    frozenOutput: "data:image/png;base64,abc",
    frozenOutputKind: "image",
  });
});

test("canFreezeCanvasNode rejects empty nodes", () => {
  assert.equal(
    canFreezeCanvasNode({
      id: "empty",
      type: "image",
      data: { sourceMode: "generate" },
    }),
    false,
  );
  assert.equal(canFreezeCanvasNode(textNode), true);
  assert.equal(canFreezeCanvasNode(imageNode), true);
});

test("getFrozenCanvasNodeOutput returns only matching frozen outputs", () => {
  const frozen = {
    id: "frozen-1",
    type: "image",
    data: {
      type: "image",
      sourceMode: "generate",
      isFrozen: true,
      frozenOutput: "https://example.com/out.png",
      frozenOutputKind: "image",
    },
  };

  assert.equal(
    getFrozenCanvasNodeOutput(frozen, "img-in"),
    "https://example.com/out.png",
  );
  assert.equal(getFrozenCanvasNodeOutput(frozen, "text-in"), null);
});

// === 输入状态重构契约测试 ===

test("image edit keeps connected image inputs derived instead of copying them into local state", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");

  // 重构后必须存在的三层状态命名
  assert.match(source, /localSourceImages/);
  assert.match(source, /connectedSourceImages/);
  assert.match(source, /activeSourceImages/);
  // 不允许将连接输入复制到本地状态的旧模式
  assert.doesNotMatch(
    source,
    /setSourceImages\s*\(\s*orderedConnectedImageInputs\.imageInputs\s*\)/,
  );
  assert.doesNotMatch(source, /setSourceImages\s*\(\s*\[\]\s*\)/);
});

test("image edit generation uses active source images as the fallback input list", () => {
  const source = readCanvasNodeSource("ImageEditNode.tsx");

  assert.match(source, /const handleGenerate = useCallback/);
  assert.match(source, /const handleRunCurrentNode = useCallback/);
  assert.match(source, /const handleRunToHere = useCallback/);
  assert.match(source, /activeSourceImages/);
  assert.match(source, /:\s*\[\.\.\.activeSourceImages\]/);
  assert.match(source, /const currentSourceImages/);
  // 运行处理器不应再调用 setSourceImages
  assert.doesNotMatch(source, /setSourceImages\s*\(/);
});
