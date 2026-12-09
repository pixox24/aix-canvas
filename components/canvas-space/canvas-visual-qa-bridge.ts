"use client";

import type { Dispatch, SetStateAction } from "react";
import { unstable_batchedUpdates } from "react-dom";
import type { Edge, Node } from "@xyflow/react";
import { hydrateCanvasRuntimeNodeSizeHints } from "@/lib/canvas-space/node-size-hints";

const VISUAL_QA_RUN_STATUS_KEY = "__canvasVisualQaRunStatus";
const VISUAL_QA_ERROR_KEY = "__canvasVisualQaError";
const VISUAL_QA_EDGE_KEY = "__canvasVisualQaEdge";
const VISUAL_QA_DATA_KEY = "__canvasVisualQaData";
const VISUAL_QA_ORIGINAL_DATA_KEY = "__canvasVisualQaOriginalData";

const VISUAL_QA_SAMPLE_IMAGE = `data:image/svg+xml,${encodeURIComponent(
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">',
    '<defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#111827"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>',
    '<rect width="640" height="360" rx="28" fill="url(#g)"/>',
    '<circle cx="468" cy="104" r="58" fill="#67e8f9" opacity=".82"/>',
    '<rect x="94" y="214" width="252" height="42" rx="21" fill="#f8fafc" opacity=".9"/>',
    '<rect x="94" y="278" width="404" height="18" rx="9" fill="#bae6fd" opacity=".75"/>',
    "</svg>",
  ].join("")
)}`;

const CANVAS_PROFILER_NODE_SIZE_HINTS = {
  image: { width: 600, height: 600 },
  text: { width: 400, height: 228 },
} as const;

type CanvasVisualQaRunStatus = "running";

type CanvasVisualQaBridge = {
  resetState: () => void;
  populateProfilerNodes: (count?: number) => void;
  dragProfilerNodes: () => void;
  boxSelectProfilerNodes: () => void;
  moveSelectedProfilerNodes: () => void;
  importProfilerImage: () => void;
  openProfilerHistoryDraft: () => void;
  consumeStepTimings: () => CanvasVisualQaStepTiming[];
  runProfilerNode: () => void;
  openPropertiesPanel: () => void;
  configureImagePrompt: (prompt: string) => void;
  connectTextToImagePrompt: (prompt: string) => void;
  showImageEditConnectedInputs: () => void;
  showImageToolsProcessedOutput: () => void;
  showImageUpscaleCustomResolution: () => void;
  showBackgroundRemovalColorMode: () => void;
  showImageToPromptGeneratedOutput: () => void;
  setImageNodeState: (
    state:
      | { kind: "running" }
      | { kind: "error"; message: string }
      | { kind: "idle" }
  ) => void;
};

type CanvasVisualQaStepTiming = {
  name: string;
  durationMs: number;
};

declare global {
  interface Window {
    __canvasVisualQa?: CanvasVisualQaBridge;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function findFirstNodeByType(nodes: readonly Node[], type: string) {
  return nodes.find((node) => node.type === type) ?? null;
}

function clearVisualQaNodeData(data: unknown) {
  if (!isRecord(data)) {
    return data;
  }

  if (data[VISUAL_QA_DATA_KEY] === true) {
    const originalData = data[VISUAL_QA_ORIGINAL_DATA_KEY];
    return isRecord(originalData) ? originalData : {};
  }

  const {
    [VISUAL_QA_RUN_STATUS_KEY]: _visualQaRunStatus,
    [VISUAL_QA_ERROR_KEY]: visualQaError,
    ...rest
  } = data;

  if (visualQaError === true) {
    return {
      ...rest,
      errorMessage: null,
    };
  }

  return rest;
}

function withVisualQaDataPatch(
  data: unknown,
  patch: Record<string, unknown>
) {
  const currentData = isRecord(data) ? data : {};
  const originalData =
    currentData[VISUAL_QA_DATA_KEY] === true &&
    isRecord(currentData[VISUAL_QA_ORIGINAL_DATA_KEY])
      ? currentData[VISUAL_QA_ORIGINAL_DATA_KEY]
      : currentData;

  return {
    ...currentData,
    [VISUAL_QA_DATA_KEY]: true,
    [VISUAL_QA_ORIGINAL_DATA_KEY]: originalData,
    ...patch,
  };
}

function patchFirstNodeByType(
  nodes: readonly Node[],
  type: string,
  patch: Record<string, unknown>
) {
  let hasPatched = false;

  return nodes.map((node) => {
    if (hasPatched || node.type !== type) {
      return node;
    }

    hasPatched = true;
    return {
      ...node,
      data: withVisualQaDataPatch(node.data, patch),
    };
  });
}

function patchFirstNodeById(
  nodes: readonly Node[],
  id: string,
  patch: Record<string, unknown>
) {
  return nodes.map((node) => {
    if (node.id !== id) {
      return node;
    }

    return {
      ...node,
      data: withVisualQaDataPatch(node.data, patch),
    };
  });
}

function findFirstVisualQaNodePair(
  nodes: readonly Node[],
  sourceType: string,
  targetType: string
) {
  const sourceNode = findFirstNodeByType(nodes, sourceType);
  const targetNode = findFirstNodeByType(nodes, targetType);

  if (!sourceNode || !targetNode) {
    throw new Error(
      `Visual QA could not find ${sourceType} and ${targetType} nodes.`
    );
  }

  return { sourceNode, targetNode };
}

function replaceVisualQaEdge(
  edges: readonly Edge[],
  edge: Edge<Record<string, unknown>>
) {
  return [
    ...edges.filter(
      (currentEdge) =>
        !isRecord(currentEdge.data) ||
        currentEdge.data[VISUAL_QA_EDGE_KEY] !== true
    ),
    edge,
  ];
}

function createProfilerNodes(count: number) {
  return Array.from({ length: count }, (_, index) => createProfilerScenarioNodes(index));
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function recordCanvasVisualQaStep<T>(
  timings: CanvasVisualQaStepTiming[],
  name: string,
  callback: () => T
) {
  const startedAt = now();
  const result = callback();
  timings.push({
    name,
    durationMs: now() - startedAt,
  });
  return result;
}

function createProfilerScenarioNodes(index: number): Node {
  const nodeType = index % 5 === 0 ? "image" : "text";
  const sizeHint = CANVAS_PROFILER_NODE_SIZE_HINTS[nodeType];

  return {
    id: `profiler-node-${index + 1}`,
    type: nodeType,
    position: {
      x: (index % 10) * 460,
      y: Math.floor(index / 10) * 300,
    },
    initialWidth: sizeHint.width,
    initialHeight: sizeHint.height,
    measured: {
      width: sizeHint.width,
      height: sizeHint.height,
    },
    selected: false,
    data:
      nodeType === "image"
        ? {
            label: `Profiler image ${index + 1}`,
            prompt: `Profiler generated image node ${index + 1}`,
            sourceMode: "generate",
            errorMessage: null,
          }
        : {
            label: `Profiler text ${index + 1}`,
            text: `Profiler text node ${index + 1}`,
          },
  } satisfies Node;
}

export function isCanvasVisualQaBridgeEnabled(searchParams: {
  get(name: string): string | null;
}) {
  return (
    process.env.NODE_ENV !== "production" &&
    searchParams.get("canvasVisualQa") === "1"
  );
}

export function readCanvasVisualQaRunStatus(
  data: unknown
): CanvasVisualQaRunStatus | null {
  if (!isRecord(data)) {
    return null;
  }

  return data[VISUAL_QA_RUN_STATUS_KEY] === "running" ? "running" : null;
}

export function stripCanvasVisualQaNodeData<T extends { data?: unknown }>(
  node: T
): T {
  if (!isRecord(node.data)) {
    return node;
  }

  return {
    ...node,
    data: clearVisualQaNodeData(node.data),
  };
}

export function installCanvasVisualQaBridge({
  getNodes,
  setNodes,
  setEdges,
  setPropertiesNodeId,
}: {
  getNodes: () => Node[];
  setNodes: Dispatch<SetStateAction<Node[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  setPropertiesNodeId?: (nodeId: string | null) => void;
}) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const resetState = () => {
    setNodes((currentNodes) =>
      currentNodes.map((node) => stripCanvasVisualQaNodeData(node))
    );
    setEdges((currentEdges) =>
      currentEdges.filter(
        (edge) => !isRecord(edge.data) || edge.data[VISUAL_QA_EDGE_KEY] !== true
      )
    );
  };
  let stepTimings: CanvasVisualQaStepTiming[] = [];

  window.__canvasVisualQa = {
    resetState,
    populateProfilerNodes(count = 50) {
      resetState();
      setPropertiesNodeId?.(null);
      setEdges([]);
      setNodes(createProfilerNodes(count));
    },
    dragProfilerNodes() {
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id.startsWith("profiler-node-")
            ? {
                ...node,
                position: {
                  x: node.position.x + 18,
                  y: node.position.y + 12,
                },
              }
            : node,
        ),
      );
    },
    boxSelectProfilerNodes() {
      setPropertiesNodeId?.(null);
      setNodes((currentNodes) =>
        currentNodes.map((node, index) =>
          node.id.startsWith("profiler-node-")
            ? { ...node, selected: index < 18 }
            : node,
        ),
      );
    },
    moveSelectedProfilerNodes() {
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id.startsWith("profiler-node-") && node.selected
            ? {
                ...node,
                position: {
                  x: node.position.x + 32,
                  y: node.position.y + 20,
                },
              }
            : node,
        ),
      );
    },
    importProfilerImage() {
      setPropertiesNodeId?.(null);
      setNodes((currentNodes) => [
        ...currentNodes,
        hydrateCanvasRuntimeNodeSizeHints({
          id: `profiler-import-${Date.now()}`,
          type: "imageAsset",
          position: { x: 260, y: 180 },
          selected: false,
          data: {
            label: "Profiler imported image",
            image: VISUAL_QA_SAMPLE_IMAGE,
            imageSrc: VISUAL_QA_SAMPLE_IMAGE,
            preview: VISUAL_QA_SAMPLE_IMAGE,
            aspect: 640 / 360,
            width: 400,
            height: 227,
            sizeMode: "auto",
            images: [
              {
                id: "profiler-import-image-1",
                imageSrc: VISUAL_QA_SAMPLE_IMAGE,
                label: "Profiler imported image",
                aspect: 640 / 360,
                width: 640,
                height: 360,
              },
            ],
          },
        } satisfies Node),
      ]);
    },
    openProfilerHistoryDraft() {
      const timings: CanvasVisualQaStepTiming[] = [];
      recordCanvasVisualQaStep(timings, "clear-properties-panel", () => {
        setPropertiesNodeId?.(null);
      });
      const restoredNodes = recordCanvasVisualQaStep(
        timings,
        "create-history-draft-nodes",
        () => createProfilerNodes(50),
      );
      unstable_batchedUpdates(() => {
        recordCanvasVisualQaStep(timings, "restore-history-draft-edges", () => {
          setEdges([]);
        });
        recordCanvasVisualQaStep(timings, "restore-history-draft-nodes", () => {
          setNodes(restoredNodes);
        });
      });
      stepTimings = timings;
    },
    consumeStepTimings() {
      const timings = stepTimings;
      stepTimings = [];
      return timings;
    },
    runProfilerNode() {
      const targetNode = getNodes().find((node) => node.type === "image");
      if (!targetNode) {
        return;
      }

      setNodes((currentNodes) =>
        patchFirstNodeById(currentNodes, targetNode.id, {
          [VISUAL_QA_RUN_STATUS_KEY]: "running",
          errorMessage: null,
        }),
      );
    },
    openPropertiesPanel() {
      const targetNode = getNodes().find((node) => node.type === "image");
      if (!targetNode) {
        return;
      }

      setPropertiesNodeId?.(targetNode.id);
      setNodes((currentNodes) =>
        currentNodes.map((node) => ({
          ...node,
          selected: node.id === targetNode.id,
        })),
      );
    },
    configureImagePrompt(prompt) {
      resetState();
      setNodes((currentNodes) =>
        patchFirstNodeByType(currentNodes, "image", {
          prompt,
          errorMessage: null,
        })
      );
    },
    connectTextToImagePrompt(prompt) {
      resetState();

      const textNode = findFirstNodeByType(getNodes(), "text");
      const imageNode = findFirstNodeByType(getNodes(), "image");
      if (!textNode || !imageNode) {
        throw new Error("Visual QA could not find text and image nodes.");
      }

      setNodes((currentNodes) =>
        patchFirstNodeById(
          patchFirstNodeById(currentNodes, textNode.id, {
            text: prompt,
          }),
          imageNode.id,
          {
            prompt: "Local prompt should remain configured",
            errorMessage: null,
          }
        )
      );

      setEdges((currentEdges) =>
        replaceVisualQaEdge(currentEdges, {
          id: `visual-qa-${textNode.id}-${imageNode.id}`,
          source: textNode.id,
          target: imageNode.id,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
          data: {
            [VISUAL_QA_EDGE_KEY]: true,
            isRunning: false,
          },
        })
      );
    },
    showImageEditConnectedInputs() {
      resetState();
      const { sourceNode, targetNode } = findFirstVisualQaNodePair(
        getNodes(),
        "imageAsset",
        "imageEdit"
      );

      setNodes((currentNodes) =>
        patchFirstNodeById(
          patchFirstNodeById(currentNodes, sourceNode.id, {
            label: "Visual QA source",
            image: VISUAL_QA_SAMPLE_IMAGE,
            imageSrc: VISUAL_QA_SAMPLE_IMAGE,
            preview: VISUAL_QA_SAMPLE_IMAGE,
            images: [
              {
                id: "visual-qa-source-1",
                imageSrc: VISUAL_QA_SAMPLE_IMAGE,
                label: "Visual QA source",
                aspect: 16 / 9,
                width: 640,
                height: 360,
              },
            ],
          }),
          targetNode.id,
          {
            prompt: "Use the connected visual QA image as the source.",
            errorMessage: null,
          }
        )
      );

      setEdges((currentEdges) =>
        replaceVisualQaEdge(currentEdges, {
          id: `visual-qa-${sourceNode.id}-${targetNode.id}`,
          source: sourceNode.id,
          target: targetNode.id,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
          data: {
            [VISUAL_QA_EDGE_KEY]: true,
            isRunning: false,
          },
        })
      );
    },
    showImageToolsProcessedOutput() {
      resetState();
      setNodes((currentNodes) =>
        patchFirstNodeByType(currentNodes, "imageTools", {
          localImage: VISUAL_QA_SAMPLE_IMAGE,
          image: VISUAL_QA_SAMPLE_IMAGE,
          preview: VISUAL_QA_SAMPLE_IMAGE,
          imageSrc: VISUAL_QA_SAMPLE_IMAGE,
          originalWidth: 640,
          originalHeight: 360,
          outputWidth: 640,
          outputHeight: 360,
          outputBytes: 24680,
          outputFormat: "webp",
          maxSide: 1024,
          cropAspect: "16:9",
          isOutputStale: false,
          errorMessage: null,
        })
      );
    },
    showImageUpscaleCustomResolution() {
      resetState();
      setNodes((currentNodes) =>
        patchFirstNodeByType(currentNodes, "imageUpscale", {
          localImage: VISUAL_QA_SAMPLE_IMAGE,
          sourceImage: VISUAL_QA_SAMPLE_IMAGE,
          imageSrc: VISUAL_QA_SAMPLE_IMAGE,
          preview: VISUAL_QA_SAMPLE_IMAGE,
          localImageWidth: 640,
          localImageHeight: 360,
          sourceWidth: 640,
          sourceHeight: 360,
          resolutionMode: "custom",
          customResolution: "1536",
          errorMessage: null,
        })
      );
    },
    showBackgroundRemovalColorMode() {
      resetState();
      setNodes((currentNodes) =>
        patchFirstNodeByType(currentNodes, "backgroundRemoval", {
          localImage: VISUAL_QA_SAMPLE_IMAGE,
          sourceImage: VISUAL_QA_SAMPLE_IMAGE,
          imageSrc: VISUAL_QA_SAMPLE_IMAGE,
          preview: VISUAL_QA_SAMPLE_IMAGE,
          fieldValues: {
            "23:RMBG.background": "Color",
            "49:ColorConverterGuhai.色值": "#2c5af5",
          },
          errorMessage: null,
        })
      );
    },
    showImageToPromptGeneratedOutput() {
      resetState();
      setNodes((currentNodes) =>
        patchFirstNodeByType(currentNodes, "imageToPrompt", {
          sourceImage: VISUAL_QA_SAMPLE_IMAGE,
          sourceImages: [VISUAL_QA_SAMPLE_IMAGE],
          text: "A generated visual QA prompt describing a polished product render.",
        })
      );
    },
    setImageNodeState(state) {
      resetState();

      if (state.kind === "idle") {
        return;
      }

      setNodes((currentNodes) =>
        patchFirstNodeByType(
          currentNodes,
          "image",
          state.kind === "running"
            ? {
                [VISUAL_QA_RUN_STATUS_KEY]: "running",
                errorMessage: null,
              }
            : {
                [VISUAL_QA_ERROR_KEY]: true,
                errorMessage: state.message,
              }
        )
      );
    },
  };

  return () => {
    if (window.__canvasVisualQa?.resetState === resetState) {
      delete window.__canvasVisualQa;
    }
  };
}
