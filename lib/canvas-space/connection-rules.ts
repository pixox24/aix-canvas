export type CanvasPortKind = "text" | "image";
export type CanvasPortRole = "source" | "target";

type CanvasPortMap = Record<string, CanvasPortKind>;

const CANVAS_NODE_PORTS: Record<
  string,
  {
    source: CanvasPortMap;
    target: CanvasPortMap;
  }
> = {
  text: {
    source: { out: "text" },
    target: { in: "text" },
  },
  promptGenerator: {
    source: { out: "text" },
    target: { "text-in": "text" },
  },
  imageAsset: {
    source: { "img-out": "image" },
    target: {},
  },
  image: {
    source: { "img-out": "image" },
    target: {
      "text-in": "text",
    },
  },
  imageEdit: {
    source: { "img-out": "image" },
    target: {
      "text-in": "text",
      "img-in": "image",
    },
  },
  imageTools: {
    source: { "img-out": "image" },
    target: { "img-in": "image" },
  },
  imageUpscale: {
    source: { "img-out": "image" },
    target: { "img-in": "image" },
  },
  backgroundRemoval: {
    source: { "img-out": "image" },
    target: { "img-in": "image" },
  },
  imageToPrompt: {
    source: { out: "text" },
    target: { "img-in": "image" },
  },
  imageFrame: {
    source: { "img-out": "image" },
    target: { "img-in": "image" },
  },
};

function getNodePorts(nodeType: string | null | undefined) {
  if (!nodeType) {
    return null;
  }

  return CANVAS_NODE_PORTS[nodeType] ?? null;
}

export function getCanvasNodeHandleKind(
  nodeType: string | null | undefined,
  handleType: CanvasPortRole,
  handleId: string | null | undefined
): CanvasPortKind | null {
  if (!handleId) {
    return null;
  }

  return getNodePorts(nodeType)?.[handleType]?.[handleId] ?? null;
}

export function findCanvasCompatibleHandleId(
  nodeType: string | null | undefined,
  handleType: CanvasPortRole,
  desiredKind: CanvasPortKind | null | undefined
): string | null {
  if (!desiredKind) {
    return null;
  }

  const portMap = getNodePorts(nodeType)?.[handleType] ?? {};
  const entry = Object.entries(portMap).find(([, kind]) => kind === desiredKind);

  return entry?.[0] ?? null;
}

export function isCanvasConnectionAllowed(input: {
  sourceNodeType: string | null | undefined;
  sourceHandleId: string | null | undefined;
  targetNodeType: string | null | undefined;
  targetHandleId: string | null | undefined;
}) {
  const sourceKind = getCanvasNodeHandleKind(
    input.sourceNodeType,
    "source",
    input.sourceHandleId
  );
  const targetKind = getCanvasNodeHandleKind(
    input.targetNodeType,
    "target",
    input.targetHandleId
  );

  return Boolean(sourceKind && targetKind && sourceKind === targetKind);
}

export function wouldCreateCanvasConnectionCycle(input: {
  edges: ReadonlyArray<{
    source: string | null | undefined;
    target: string | null | undefined;
  }>;
  source: string | null | undefined;
  target: string | null | undefined;
}) {
  if (!input.source || !input.target) {
    return false;
  }

  if (input.source === input.target) {
    return true;
  }

  const adjacency = new Map<string, string[]>();
  for (const edge of input.edges) {
    if (!edge.source || !edge.target) {
      continue;
    }

    const targets = adjacency.get(edge.source) ?? [];
    targets.push(edge.target);
    adjacency.set(edge.source, targets);
  }

  const visited = new Set<string>();
  const stack = [input.target];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || visited.has(current)) {
      continue;
    }

    if (current === input.source) {
      return true;
    }

    visited.add(current);
    const nextTargets = adjacency.get(current);
    if (nextTargets) {
      stack.push(...nextTargets);
    }
  }

  return false;
}
