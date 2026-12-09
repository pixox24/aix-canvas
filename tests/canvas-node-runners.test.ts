import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { readCanvasNodeImplementationSource } from "./helpers/canvas-node-sources";

const nodesDirectory = join(
  process.cwd(),
  "components",
  "canvas-space",
  "nodes"
);

function readCanvasNodeSources() {
  return readdirSync(nodesDirectory)
    .filter((fileName) => fileName.endsWith(".tsx"))
    .map((fileName) => ({
      fileName,
      source: readFileSync(join(nodesDirectory, fileName), "utf8"),
    }));
}

function readProjectFile(...segments: string[]) {
  return readFileSync(join(process.cwd(), ...segments), "utf8");
}

test("canvas nodes use the typed runner registry instead of the legacy window registry", () => {
  const offenders = readCanvasNodeSources()
    .filter(({ source }) => source.includes("__nodeRunners"))
    .map(({ fileName }) => fileName);

  assert.deepEqual(offenders, []);
});

test("canvas AI nodes do not keep disconnected runtime placeholders", () => {
  const offenders = readCanvasNodeSources()
    .filter(({ source }) =>
      source.includes("Canvas runtime is not connected yet.")
    )
    .map(({ fileName }) => fileName);

  assert.deepEqual(offenders, []);
});

test("canvas pipeline runners do not set loading state before input validation", () => {
  const pipelineNodes = [
    "ImageEditNode.tsx",
    "ImageToolsNode.tsx",
    "ImageNode.tsx",
    "ImageToPromptNode.tsx",
    "PromptGeneratorNode.tsx",
  ];
  const offenders = pipelineNodes
    .map((fileName) => ({
      fileName,
      source: readCanvasNodeImplementationSource(fileName),
    }))
    .filter(({ source }) => {
      const match = source.match(
        /const handleRunToHere = async \(|const handleRunToHere = useCallback\(/,
      );
      return match ? source.includes("setIsGenerating(true)") : false;
    })
    .map(({ fileName }) => fileName);

  assert.deepEqual(offenders, []);
});

test("image generator snapshots prior auto outputs and cleans incomplete placeholders on rerun", () => {
  const source = readProjectFile(
    "components",
    "canvas-space",
    "nodes",
    "image-generator",
    "useImageGeneratorRunner.ts"
  );

  assert.match(source, /mergeCanvasImageOutputEdgesForRun/);
  assert.match(source, /buildAutoCanvasImageOutputEdgeData\(true\)/);
  assert.match(source, /getIncompleteCanvasImageOutputCleanup/);
  assert.match(
    source,
    /nodes\.filter\(\(node\) => !incompleteNodeIds\.has\(node\.id\)\)/
  );
  assert.match(
    source,
    /filter\(\(edge\) => !incompleteEdgeIds\.has\(edge\.id\)\)/
  );
});

test("canvas model nodes do not mirror local parameter state from effects", () => {
  const parameterNodes = ["ImageEditNode.tsx", "ImageNode.tsx"];
  const offenders = readCanvasNodeSources()
    .filter(({ fileName }) => parameterNodes.includes(fileName))
    .filter(({ source }) =>
      /useEffect\(\(\) => \{\s*updateNodeData\(id, \{/m.test(source)
    )
    .map(({ fileName }) => fileName);

  assert.deepEqual(offenders, []);
});

test("canvas image source nodes register runners for downstream pipelines", () => {
  const runnerNodes = [
    "UploadedImageNode.tsx",
    "ImageFrameNode.tsx",
    "ImageToolsNode.tsx",
  ];
  const offenders = readCanvasNodeSources()
    .filter(({ fileName }) => runnerNodes.includes(fileName))
    .filter(({ source }) => !source.includes("registerCanvasNodeRunner"))
    .map(({ fileName }) => fileName);

  assert.deepEqual(offenders, []);
});
