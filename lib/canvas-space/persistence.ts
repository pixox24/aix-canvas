import type { CanvasGroup } from "@/lib/canvas-space/groups";
import { sanitizeCanvasGroups } from "@/lib/canvas-space/groups";
import { sanitizeCanvasNodeDataForPersistence } from "@/lib/canvas-space/image-persistence";

export const CANVAS_SPACE_STATE_VERSION = 2;
export const CANVAS_ASSET_LOCAL_DRAFT_VERSION = 2;

export type CanvasPersistedNode = {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data?: Record<string, unknown>;
};

export type CanvasPersistedEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  type?: string;
  data?: Record<string, unknown>;
};

export type CanvasPersistedViewport = {
  x: number;
  y: number;
  zoom: number;
};

export type CanvasPersistedState = {
  version: typeof CANVAS_SPACE_STATE_VERSION;
  savedAt: string;
  nodes: CanvasPersistedNode[];
  edges: CanvasPersistedEdge[];
  viewport?: CanvasPersistedViewport;
  groups?: CanvasGroup[];
};

export type CanvasAssetLocalDraft = {
  schemaVersion: typeof CANVAS_ASSET_LOCAL_DRAFT_VERSION;
  assetId: string;
  baseVersionNumber: number | null;
  updatedAt: string;
  state: CanvasPersistedState;
};

export function buildCanvasStorageKey(userId: string | null | undefined) {
  const normalizedUserId = userId?.trim();
  return normalizedUserId
    ? `ooxoo:canvas-space:v2:user:${normalizedUserId}`
    : "ooxoo:canvas-space:v2:anonymous";
}

export function buildCanvasAssetDraftStorageKey(
  userStorageKey: string,
  assetId: string
) {
  return `${userStorageKey}:asset-draft:${assetId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPosition(value: unknown): value is { x: number; y: number } {
  return isRecord(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isViewport(value: unknown): value is CanvasPersistedViewport {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.zoom) &&
    value.zoom > 0
  );
}

function isNode(value: unknown): value is CanvasPersistedNode {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isPosition(value.position) &&
    (value.type === undefined || typeof value.type === "string") &&
    (value.data === undefined || isRecord(value.data))
  );
}

function hasValidImageSourceMode(node: CanvasPersistedNode) {
  if (node.type !== "image") {
    return true;
  }

  return node.data?.sourceMode === "generate";
}

function hasSupportedNodeType(node: CanvasPersistedNode) {
  return (
    node.type !== "imageGenerator" &&
    node.type !== "uploadedImage" &&
    node.type !== "staticImage"
  );
}

function normalizeNode(node: CanvasPersistedNode): CanvasPersistedNode {
  return {
    id: node.id,
    ...(node.type === undefined ? {} : { type: node.type }),
    position: {
      x: node.position.x,
      y: node.position.y,
    },
    ...(node.data === undefined
      ? {}
      : {
          data: sanitizeCanvasNodeDataForPersistence(
            node.data
          ) as Record<string, unknown>,
        }),
  };
}

function migrateLegacyUploadImageNode(
  node: CanvasPersistedNode
): CanvasPersistedNode {
  if (node.type !== "image" || node.data?.sourceMode !== "upload") {
    return node;
  }

  const nextData: Record<string, unknown> = {
    ...(node.data ?? {}),
    type: "imageAsset",
  };
  delete nextData.sourceMode;

  return {
    ...node,
    type: "imageAsset",
    data: nextData,
  };
}

function isEdge(value: unknown): value is CanvasPersistedEdge {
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

function normalizeEdge(edge: CanvasPersistedEdge): CanvasPersistedEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(edge.sourceHandle === undefined ? {} : { sourceHandle: edge.sourceHandle }),
    ...(edge.targetHandle === undefined ? {} : { targetHandle: edge.targetHandle }),
    ...(edge.type === undefined ? {} : { type: edge.type }),
    ...(edge.data === undefined ? {} : { data: edge.data }),
  };
}

export function serializeCanvasState(input: {
  nodes: CanvasPersistedNode[];
  edges: CanvasPersistedEdge[];
  viewport?: CanvasPersistedViewport;
  groups?: CanvasGroup[];
  now?: () => Date;
}) {
  const nodes = input.nodes.map(normalizeNode);
  const edges = input.edges.map(normalizeEdge);
  const groups = sanitizeCanvasGroups(input.groups);

  return JSON.stringify({
    version: CANVAS_SPACE_STATE_VERSION,
    savedAt: (input.now ?? (() => new Date()))().toISOString(),
    nodes,
    edges,
    ...(groups ? { groups } : {}),
    ...(input.viewport ? { viewport: input.viewport } : {}),
  } satisfies CanvasPersistedState);
}

export function parseCanvasState(raw: string | null): CanvasPersistedState | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !isRecord(parsed) ||
      parsed.version !== CANVAS_SPACE_STATE_VERSION ||
      typeof parsed.savedAt !== "string" ||
      !Array.isArray(parsed.nodes) ||
      !Array.isArray(parsed.edges) ||
      !parsed.nodes.every(isNode) ||
      !parsed.edges.every(isEdge) ||
      (parsed.groups !== undefined && !Array.isArray(parsed.groups)) ||
      (parsed.viewport !== undefined && !isViewport(parsed.viewport))
    ) {
      return null;
    }

    const nodes = parsed.nodes
      .map(normalizeNode)
      .map(migrateLegacyUploadImageNode);

    if (!nodes.every(hasSupportedNodeType) || !nodes.every(hasValidImageSourceMode)) {
      return null;
    }

    const groups = sanitizeCanvasGroups(parsed.groups);

    return {
      version: CANVAS_SPACE_STATE_VERSION,
      savedAt: parsed.savedAt,
      nodes,
      edges: parsed.edges.map(normalizeEdge),
      ...(groups ? { groups } : {}),
      ...(parsed.viewport === undefined ? {} : { viewport: parsed.viewport }),
    };
  } catch {
    return null;
  }
}

export function serializeCanvasAssetLocalDraft(input: {
  assetId: string;
  baseVersionNumber: number | null;
  state: CanvasPersistedState;
  now?: () => Date;
}) {
  return JSON.stringify({
    schemaVersion: CANVAS_ASSET_LOCAL_DRAFT_VERSION,
    assetId: input.assetId,
    baseVersionNumber: input.baseVersionNumber,
    updatedAt: (input.now ?? (() => new Date()))().toISOString(),
    state: input.state,
  } satisfies CanvasAssetLocalDraft);
}

export function parseCanvasAssetLocalDraft(
  raw: string | null,
  expectedAssetId: string
): CanvasAssetLocalDraft | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !isRecord(parsed) ||
      parsed.schemaVersion !== CANVAS_ASSET_LOCAL_DRAFT_VERSION ||
      parsed.assetId !== expectedAssetId ||
      typeof parsed.updatedAt !== "string" ||
      (parsed.baseVersionNumber !== null &&
        !(
          typeof parsed.baseVersionNumber === "number" &&
          Number.isInteger(parsed.baseVersionNumber) &&
          parsed.baseVersionNumber >= 0
        ))
    ) {
      return null;
    }

    const state = parseCanvasState(JSON.stringify(parsed.state ?? null));
    if (!state) {
      return null;
    }

    return {
      schemaVersion: CANVAS_ASSET_LOCAL_DRAFT_VERSION,
      assetId: expectedAssetId,
      baseVersionNumber: parsed.baseVersionNumber,
      updatedAt: parsed.updatedAt,
      state,
    };
  } catch {
    return null;
  }
}
