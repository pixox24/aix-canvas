import { getCanvasImageStackItems } from "@/lib/canvas-space/image-stack";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";

export type CanvasOutputKind = "text" | "image";

export type CanvasNodeLike = {
  id: string;
  type?: string | null;
  data?: Record<string, unknown>;
  position?: {
    x?: number | null;
    y?: number | null;
  } | null;
};

export type CanvasEdgeLike = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

type MaybePromise<T> = T | Promise<T>;

export const CANVAS_IMAGE_INPUT_COLUMN_THRESHOLD_PX = 100;

export type CanvasOrderedImageInputItem = {
  imageSrc: string;
  imageAsset: CanvasImageAssetRef | null;
  sourceNodeId: string;
  sourceNodeType: string | null;
  sourceNodeLabel: string | null;
  sourceEdgeId: string;
  sourceIndex: number;
  stackIndex: number | null;
  stackCount: number;
};

type FreezePatch =
  | {
      isFrozen: true;
      frozenOutput: string;
      frozenOutputKind: CanvasOutputKind;
    }
  | {
      isFrozen: false;
      frozenOutput: null;
      frozenOutputKind: null;
    };

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

function readFiniteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function getCanvasNodeSortPosition(node: CanvasNodeLike | null | undefined) {
  return {
    x: readFiniteNumber(node?.position?.x),
    y: readFiniteNumber(node?.position?.y),
  };
}

function getExplicitCanvasImageStackItems(
  node: CanvasNodeLike | null | undefined
) {
  const images = node?.data?.images;
  if (!Array.isArray(images)) {
    return [];
  }

  return getCanvasImageStackItems({ images });
}

function getExplicitCanvasImageStackOutputs(
  node: CanvasNodeLike | null | undefined
) {
  return getExplicitCanvasImageStackItems(node).map((item) => item.imageSrc);
}

export function getCanvasOutputKindForTargetHandle(
  targetHandle: string | null | undefined
): CanvasOutputKind {
  return targetHandle === "img-in" ? "image" : "text";
}

export function getCanvasTextOutput(node: CanvasNodeLike) {
  const data = node.data ?? {};
  return (
    readString(data.text) ??
    readString(data.prompt) ??
    readString(data.generatedPrompt) ??
    null
  );
}

export function getCanvasImageOutput(node: CanvasNodeLike) {
  const stackOutput = getExplicitCanvasImageStackOutputs(node)[0] ?? null;
  if (stackOutput) {
    return stackOutput;
  }

  const data = node.data ?? {};
  return (
    readString(data.image) ??
    readString(data.preview) ??
    readString(data.imageSrc) ??
    readString(data.sourceImage) ??
    null
  );
}

export function getCanvasImageOutputs(node: CanvasNodeLike | null | undefined) {
  if (!node) return [];

  const stackOutputs = getExplicitCanvasImageStackOutputs(node);
  if (stackOutputs.length > 0) {
    return stackOutputs;
  }

  const image = getCanvasImageOutput(node);
  return image ? [image] : [];
}

function getOrderedCanvasImageSourceEdges(input: {
  targetNodeId: string;
  nodes: readonly CanvasNodeLike[];
  edges: readonly CanvasEdgeLike[];
}) {
  const nodesById = new Map(input.nodes.map((node) => [node.id, node]));

  return input.edges
    .map((edge, edgeIndex) => ({
      edge,
      edgeIndex,
      node: nodesById.get(edge.source) ?? null,
    }))
    .filter(
      ({ edge }) =>
        edge.target === input.targetNodeId &&
        getCanvasOutputKindForTargetHandle(edge.targetHandle) === "image"
    )
    .sort((a, b) => {
      const aPosition = getCanvasNodeSortPosition(a.node);
      const bPosition = getCanvasNodeSortPosition(b.node);
      const deltaX = aPosition.x - bPosition.x;

      if (
        Math.abs(deltaX) > CANVAS_IMAGE_INPUT_COLUMN_THRESHOLD_PX
      ) {
        return deltaX;
      }

      const deltaY = aPosition.y - bPosition.y;
      if (deltaY !== 0) {
        return deltaY;
      }

      return a.edgeIndex - b.edgeIndex;
    });
}

const activeRunOutputsStack: Array<ReadonlyMap<string, string>> = [];

export async function withActiveRunOutputs<T>(
  outputs: ReadonlyMap<string, string>,
  fn: () => Promise<T> | T
): Promise<T> {
  activeRunOutputsStack.push(outputs);
  try {
    return await fn();
  } finally {
    const idx = activeRunOutputsStack.lastIndexOf(outputs);
    if (idx >= 0) {
      activeRunOutputsStack.splice(idx, 1);
    }
  }
}

export function getActiveRunOutputs(): ReadonlyMap<string, string> | null {
  return activeRunOutputsStack[activeRunOutputsStack.length - 1] ?? null;
}

export function resolveOrderedCanvasImageInputs(input: {
  targetNodeId: string;
  nodes: readonly CanvasNodeLike[];
  edges: readonly CanvasEdgeLike[];
  runtimeOutputs?: ReadonlyMap<string, string> | null;
}) {
  const runtimeOutputs =
    input.runtimeOutputs === undefined
      ? getActiveRunOutputs()
      : input.runtimeOutputs;
  const sourceEdges = getOrderedCanvasImageSourceEdges(input);
  const items: CanvasOrderedImageInputItem[] = [];

  sourceEdges.forEach(({ edge, node }, sourceIndex) => {
    const frozenOutput = getFrozenCanvasNodeOutput(node, edge.targetHandle);
    const freshRuntimeOutput = !frozenOutput
      ? readString(runtimeOutputs?.get(edge.source))
      : null;
    const stackItems = frozenOutput
      ? [
          {
            imageSrc: frozenOutput,
            imageAsset: null,
          },
        ]
      : freshRuntimeOutput
        ? [
            {
              imageSrc: freshRuntimeOutput,
              imageAsset: null,
            },
          ]
        : getCanvasImageStackItems(node?.data);
    const sourceNodeLabel =
      readString(node?.data?.label) ?? readString(node?.data?.title) ?? null;

    stackItems.forEach((item, stackIndex) => {
      items.push({
        imageSrc: item.imageSrc,
        imageAsset: item.imageAsset ?? null,
        sourceNodeId: edge.source,
        sourceNodeType: node?.type ?? null,
        sourceNodeLabel,
        sourceEdgeId: edge.id,
        sourceIndex,
        stackIndex: stackItems.length > 1 ? stackIndex : null,
        stackCount: stackItems.length,
      });
    });
  });

  const imageInputs = items.map((item) => item.imageSrc);

  return {
    items,
    imageInputs,
    imageInput: imageInputs[0] ?? null,
    sourceEdges: sourceEdges.map(({ edge }) => edge),
  };
}

export function getCanvasNodeOutput(
  node: CanvasNodeLike | null | undefined,
  targetHandle: string | null | undefined
) {
  if (!node) return null;

  return getCanvasOutputKindForTargetHandle(targetHandle) === "image"
    ? getCanvasImageOutput(node)
    : getCanvasTextOutput(node);
}

export function getFrozenCanvasNodeOutput(
  node: CanvasNodeLike | null | undefined,
  targetHandle: string | null | undefined
) {
  if (!node?.data?.isFrozen) return null;

  const output = readString(node.data.frozenOutput);
  const outputKind = node.data.frozenOutputKind;
  const requiredKind = getCanvasOutputKindForTargetHandle(targetHandle);

  return output && outputKind === requiredKind ? output : null;
}

export function getCanvasNodePrimaryOutput(node: CanvasNodeLike) {
  const image = getCanvasImageOutput(node);
  if (image) {
    return { kind: "image" as const, output: image };
  }

  const text = getCanvasTextOutput(node);
  if (text) {
    return { kind: "text" as const, output: text };
  }

  return null;
}

export function canFreezeCanvasNode(node: CanvasNodeLike) {
  return Boolean(getCanvasNodePrimaryOutput(node));
}

export function buildCanvasFreezePatch(node: CanvasNodeLike): FreezePatch {
  const primaryOutput = getCanvasNodePrimaryOutput(node);

  if (!primaryOutput) {
    return {
      isFrozen: false,
      frozenOutput: null,
      frozenOutputKind: null,
    };
  }

  return {
    isFrozen: true,
    frozenOutput: primaryOutput.output,
    frozenOutputKind: primaryOutput.kind,
  };
}

export function buildCanvasUnfreezePatch(): FreezePatch {
  return {
    isFrozen: false,
    frozenOutput: null,
    frozenOutputKind: null,
  };
}

export function collectExistingConnectedInputs(input: {
  targetNodeId: string;
  nodes: readonly CanvasNodeLike[];
  edges: readonly CanvasEdgeLike[];
  runtimeOutputs?: ReadonlyMap<string, string> | null;
}) {
  const runtimeOutputs =
    input.runtimeOutputs === undefined
      ? getActiveRunOutputs()
      : input.runtimeOutputs;
  const sourceEdges = input.edges.filter(
    (edge) => edge.target === input.targetNodeId
  );
  const nodesById = new Map(input.nodes.map((node) => [node.id, node]));
  const textInputs: string[] = [];
  const imageInputs: string[] = [];
  let imageInput: string | null = null;

  for (const edge of sourceEdges) {
    const sourceNode = nodesById.get(edge.source);
    const frozenOutput = getFrozenCanvasNodeOutput(
      sourceNode,
      edge.targetHandle
    );
    const freshRuntimeOutput = !frozenOutput
      ? readString(runtimeOutputs?.get(edge.source))
      : null;
    const output =
      frozenOutput ??
      freshRuntimeOutput ??
      getCanvasNodeOutput(sourceNode, edge.targetHandle);

    if (!output) {
      continue;
    }

    if (getCanvasOutputKindForTargetHandle(edge.targetHandle) === "image") {
      const outputs = freshRuntimeOutput
        ? [freshRuntimeOutput]
        : getCanvasImageOutputs(sourceNode);
      const nextImageInputs = outputs.length > 0 ? outputs : [output];
      imageInputs.push(...nextImageInputs);
      imageInput = imageInput ?? nextImageInputs[0] ?? output;
    } else {
      textInputs.push(output);
    }
  }

  return {
    textInputs,
    imageInput,
    imageInputs,
    sourceEdges,
  };
}

export async function collectRunToHereConnectedInputs(input: {
  targetNodeId: string;
  nodes: readonly CanvasNodeLike[];
  edges: readonly CanvasEdgeLike[];
  runSourceNode: (
    nodeId: string,
    edge: CanvasEdgeLike
  ) => MaybePromise<string | null | undefined>;
}) {
  const sourceEdges = input.edges.filter(
    (edge) => edge.target === input.targetNodeId
  );
  const nodesById = new Map(input.nodes.map((node) => [node.id, node]));
  const textSourceEdges = sourceEdges.filter(
    (edge) => getCanvasOutputKindForTargetHandle(edge.targetHandle) !== "image"
  );
  const imageSourceEdges = getOrderedCanvasImageSourceEdges({
    targetNodeId: input.targetNodeId,
    nodes: input.nodes,
    edges: sourceEdges,
  });
  const textInputs: string[] = [];
  const imageInputs: string[] = [];
  const missingSourceEdges: CanvasEdgeLike[] = [];
  let imageInput: string | null = null;

  for (const edge of textSourceEdges) {
    const sourceNode = nodesById.get(edge.source);
    const frozenOutput = getFrozenCanvasNodeOutput(
      sourceNode,
      edge.targetHandle
    );
    const runOutput =
      frozenOutput ?? (await input.runSourceNode(edge.source, edge));
    const output = readString(runOutput);
    const textOutput =
      output ?? (sourceNode ? getCanvasTextOutput(sourceNode) : null);

    if (textOutput) {
      textInputs.push(textOutput);
      continue;
    }

    missingSourceEdges.push(edge);
  }

  for (const { edge, node: sourceNode } of imageSourceEdges) {
    const frozenOutput = getFrozenCanvasNodeOutput(
      sourceNode,
      edge.targetHandle
    );
    const runOutput =
      frozenOutput ?? (await input.runSourceNode(edge.source, edge));
    const output = readString(runOutput);
    const explicitStackOutputs = getExplicitCanvasImageStackOutputs(sourceNode);
    const outputs =
      explicitStackOutputs.length > 0
        ? explicitStackOutputs
        : output
          ? [output]
          : getCanvasImageOutputs(sourceNode);

    if (outputs.length > 0) {
      imageInputs.push(...outputs);
      imageInput = imageInput ?? outputs[0] ?? null;
      continue;
    }

    missingSourceEdges.push(edge);
  }

  return {
    textInputs,
    imageInput,
    imageInputs,
    sourceEdges,
    missingSourceEdges,
  };
}
