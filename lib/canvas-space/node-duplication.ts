import type { Edge, Node } from "@xyflow/react";
import type {
  CanvasPersistedEdge,
  CanvasPersistedNode,
} from "@/lib/canvas-space/persistence";
import { sanitizeCanvasNodeDataForPersistence } from "@/lib/canvas-space/image-persistence";

export const CANVAS_NODE_DUPLICATE_OFFSET = { x: 32, y: 32 } as const;

export const CANVAS_NODE_CLIPBOARD_MIME =
  "application/x-ooxoo-canvas-nodes";

export const CANVAS_NODE_DUPLICATE_SOFT_LIMIT = 50;
export const CANVAS_NODE_DUPLICATE_ACTION_LIMIT = 30;
export const CANVAS_NODE_TOTAL_LIMIT = 100;

export type CanvasNodeClipboardPayload = {
  version: 1;
  nodes: CanvasPersistedNode[];
  edges: CanvasPersistedEdge[];
};

export type CanvasNodeDuplicateLimitResult =
  | {
      allowed: true;
      warning: string | null;
    }
  | {
      allowed: false;
      message: string;
    };

type CanvasPoint = {
  x: number;
  y: number;
};

type DuplicateCanvasSubgraphOptions = {
  nodes: Node[];
  edges: Edge[];
  idFactory: (node: Node, index: number) => string;
  edgeIdFactory: (edge: Edge, index: number) => string;
  offset?: CanvasPoint;
};

type DuplicateCanvasClipboardPayloadOptions = {
  payload: CanvasNodeClipboardPayload;
  idFactory: (node: CanvasPersistedNode, index: number) => string;
  edgeIdFactory: (edge: CanvasPersistedEdge, index: number) => string;
  offset?: CanvasPoint;
};

export function evaluateCanvasNodeDuplicateLimits({
  currentNodeCount,
  duplicateNodeCount,
}: {
  currentNodeCount: number;
  duplicateNodeCount: number;
}): CanvasNodeDuplicateLimitResult {
  if (duplicateNodeCount <= 0) {
    return { allowed: true, warning: null };
  }

  if (duplicateNodeCount > CANVAS_NODE_DUPLICATE_ACTION_LIMIT) {
    return {
      allowed: false,
      message: `You can duplicate up to ${CANVAS_NODE_DUPLICATE_ACTION_LIMIT} nodes at once. Try duplicating a smaller selection.`,
    };
  }

  const nextNodeCount = currentNodeCount + duplicateNodeCount;
  if (nextNodeCount > CANVAS_NODE_TOTAL_LIMIT) {
    return {
      allowed: false,
      message: `This canvas supports up to ${CANVAS_NODE_TOTAL_LIMIT} nodes. This duplicate would create ${nextNodeCount} nodes.`,
    };
  }

  if (nextNodeCount > CANVAS_NODE_DUPLICATE_SOFT_LIMIT) {
    return {
      allowed: true,
      warning: `This canvas will have ${nextNodeCount} nodes. More nodes may reduce canvas performance.`,
    };
  }

  return { allowed: true, warning: null };
}

function cloneValue<T>(value: T): T {
  if (typeof globalThis.structuredClone === "function") {
    return globalThis.structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value)) as T;
}

const TRANSIENT_NODE_DATA_KEYS = new Set([
  "stackDropPreview",
  "isStackDropSource",
  "onStackThumbnailDragStart",
  "onStackThumbnailDragMove",
  "onStackThumbnailDragEnd",
]);

const DUPLICATED_NODE_OVERRIDDEN_KEYS = new Set([
  "data",
  "id",
  "position",
  "selected",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPosition(value: unknown): value is CanvasPoint {
  return isRecord(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isClipboardNode(value: unknown): value is CanvasPersistedNode {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isPosition(value.position) &&
    (value.type === undefined || typeof value.type === "string") &&
    (value.data === undefined || isRecord(value.data))
  );
}

function isClipboardEdge(value: unknown): value is CanvasPersistedEdge {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.source === "string" &&
    typeof value.target === "string" &&
    (value.sourceHandle === undefined ||
      value.sourceHandle === null ||
      typeof value.sourceHandle === "string") &&
    (value.targetHandle === undefined ||
      value.targetHandle === null ||
      typeof value.targetHandle === "string") &&
    (value.type === undefined || typeof value.type === "string") &&
    (value.data === undefined || isRecord(value.data))
  );
}

function appendCopySuffix(label: string) {
  return /\sCopy$/.test(label) ? label : `${label} Copy`;
}

function cloneSerializableNodeData<
  T extends Record<string, unknown> | undefined,
>(data: T): T {
  if (data === undefined) {
    return data;
  }

  const cloneInput = Object.fromEntries(
    Object.entries(data).filter(
      ([key, value]) =>
        !TRANSIENT_NODE_DATA_KEYS.has(key) && typeof value !== "function"
    )
  );

  return sanitizeCanvasNodeDataForPersistence(cloneValue(cloneInput)) as T;
}

function cloneNodeData<T extends Record<string, unknown> | undefined>(
  data: T
): T {
  if (data === undefined) {
    return data;
  }

  const nextData = cloneSerializableNodeData(data);

  if (isRecord(nextData) && typeof nextData.label === "string") {
    nextData.label = appendCopySuffix(nextData.label);
  }

  return nextData;
}

function cloneNodeRest(node: Node): Partial<Node> {
  return cloneValue(
    Object.fromEntries(
      Object.entries(node).filter(
        ([key]) => !DUPLICATED_NODE_OVERRIDDEN_KEYS.has(key)
      )
    )
  ) as Partial<Node>;
}

function normalizeClipboardNode(node: Node): CanvasPersistedNode {
  const persistedNode: CanvasPersistedNode = {
    id: node.id,
    position: {
      x: node.position.x,
      y: node.position.y,
    },
  };

  if (typeof node.type === "string") {
    persistedNode.type = node.type;
  }

  if (node.data !== undefined) {
    persistedNode.data = cloneSerializableNodeData(
      node.data as Record<string, unknown>
    );
  }

  return persistedNode;
}

function normalizeClipboardEdge(edge: Edge): CanvasPersistedEdge {
  const persistedEdge: CanvasPersistedEdge = {
    id: edge.id,
    source: edge.source,
    target: edge.target,
  };

  if (edge.sourceHandle !== undefined) {
    persistedEdge.sourceHandle = edge.sourceHandle;
  }

  if (edge.targetHandle !== undefined) {
    persistedEdge.targetHandle = edge.targetHandle;
  }

  if (edge.type !== undefined) {
    persistedEdge.type = edge.type;
  }

  if (edge.data !== undefined) {
    persistedEdge.data = cloneValue(edge.data as Record<string, unknown>);
  }

  return persistedEdge;
}

export function createCanvasNodeClipboardPayload({
  nodes,
  edges,
}: {
  nodes: Node[];
  edges: Edge[];
}): CanvasNodeClipboardPayload | null {
  const selectedNodes = nodes.filter((node) => node.selected);
  if (selectedNodes.length === 0) {
    return null;
  }

  const selectedNodeIds = new Set(selectedNodes.map((node) => node.id));
  const internalEdges = edges.filter(
    (edge) =>
      selectedNodeIds.has(edge.source) && selectedNodeIds.has(edge.target)
  );

  return {
    version: 1,
    nodes: selectedNodes.map(normalizeClipboardNode),
    edges: internalEdges.map(normalizeClipboardEdge),
  };
}

export function parseCanvasNodeClipboardPayload(
  raw: string | null | undefined
): CanvasNodeClipboardPayload | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.nodes) ||
      !Array.isArray(parsed.edges) ||
      parsed.nodes.length === 0 ||
      !parsed.nodes.every(isClipboardNode) ||
      !parsed.edges.every(isClipboardEdge)
    ) {
      return null;
    }

    const nodeIds = new Set(parsed.nodes.map((node) => node.id));
    if (!parsed.edges.every((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))) {
      return null;
    }

    return {
      version: 1,
      nodes: parsed.nodes.map((node) => ({
        id: node.id,
        ...(node.type === undefined ? {} : { type: node.type }),
        position: {
          x: node.position.x,
          y: node.position.y,
        },
        ...(node.data === undefined ? {} : { data: cloneValue(node.data) }),
      })),
      edges: parsed.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        ...(edge.sourceHandle === undefined
          ? {}
          : { sourceHandle: edge.sourceHandle }),
        ...(edge.targetHandle === undefined
          ? {}
          : { targetHandle: edge.targetHandle }),
        ...(edge.type === undefined ? {} : { type: edge.type }),
        ...(edge.data === undefined ? {} : { data: cloneValue(edge.data) }),
      })),
    };
  } catch {
    return null;
  }
}

export function duplicateCanvasSubgraph({
  nodes,
  edges,
  idFactory,
  edgeIdFactory,
  offset = CANVAS_NODE_DUPLICATE_OFFSET,
}: DuplicateCanvasSubgraphOptions) {
  const selectedNodeIds = new Set(nodes.map((node) => node.id));
  const idMap = new Map<string, string>();

  const duplicatedNodes = nodes.map((node, index) => {
    const nextId = idFactory(node, index);
    idMap.set(node.id, nextId);

    return {
      ...cloneNodeRest(node),
      id: nextId,
      selected: true,
      position: {
        x: node.position.x + offset.x,
        y: node.position.y + offset.y,
      },
      data: cloneNodeData(node.data as Record<string, unknown> | undefined),
    } as Node;
  });

  const duplicatedEdges = edges
    .filter(
      (edge) =>
        selectedNodeIds.has(edge.source) && selectedNodeIds.has(edge.target)
    )
    .map((edge, index) => {
      const nextSource = idMap.get(edge.source);
      const nextTarget = idMap.get(edge.target);
      if (!nextSource || !nextTarget) {
        return null;
      }

      const nextEdge: Edge = {
        ...cloneValue(edge),
        id: edgeIdFactory(edge, index),
        source: nextSource,
        target: nextTarget,
        selected: false,
        data: edge.data
          ? {
              ...(cloneValue(edge.data as Record<string, unknown>) as Record<
                string,
                unknown
              >),
              isRunning: false,
            }
          : undefined,
      };

      if (nextEdge.data && isRecord(nextEdge.data)) {
        delete nextEdge.data.isDisconnectPreviewed;
      }

      return nextEdge;
    })
    .filter((edge): edge is Edge => edge !== null);

  return { nodes: duplicatedNodes, edges: duplicatedEdges };
}

export function duplicateCanvasClipboardPayload({
  payload,
  idFactory,
  edgeIdFactory,
  offset = CANVAS_NODE_DUPLICATE_OFFSET,
}: DuplicateCanvasClipboardPayloadOptions) {
  const nodes = payload.nodes.map((node) => ({
    id: node.id,
    type: node.type,
    position: node.position,
    data: node.data,
  })) as Node[];

  const edges = payload.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: edge.type,
    data: edge.data,
  })) as Edge[];

  return duplicateCanvasSubgraph({
    nodes,
    edges,
    idFactory: (node, index) => idFactory(payload.nodes[index], index),
    edgeIdFactory: (_edge, index) => edgeIdFactory(payload.edges[index], index),
    offset,
  });
}
