export type CanvasPortRole = "source" | "target";

export type CanvasEdgeLike = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  data?: unknown;
};

export type CanvasEndpointRef = {
  nodeId: string;
  handleId?: string | null;
  role: CanvasPortRole;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function normalizeHandleId(handleId: string | null | undefined) {
  return handleId ?? null;
}

export function isCanvasEdgeFrozen(edge: Pick<CanvasEdgeLike, "data">) {
  return isRecord(edge.data) && edge.data.isFrozen === true;
}

export function getActiveCanvasEdges<T extends CanvasEdgeLike>(
  edges: ReadonlyArray<T>
) {
  return edges.filter((edge) => !isCanvasEdgeFrozen(edge));
}

export function isCanvasEdgeAttachedToEndpoint(
  edge: CanvasEdgeLike,
  endpoint: CanvasEndpointRef
) {
  if (endpoint.role === "source") {
    return (
      edge.source === endpoint.nodeId &&
      normalizeHandleId(edge.sourceHandle) === normalizeHandleId(endpoint.handleId)
    );
  }

  return (
    edge.target === endpoint.nodeId &&
    normalizeHandleId(edge.targetHandle) === normalizeHandleId(endpoint.handleId)
  );
}

export function getCanvasEdgesForEndpoint<T extends CanvasEdgeLike>(
  edges: ReadonlyArray<T>,
  endpoint: CanvasEndpointRef
) {
  return edges.filter((edge) => isCanvasEdgeAttachedToEndpoint(edge, endpoint));
}

export function getCanvasEndpointDisconnectTooltip(count: number) {
  return count > 1 ? `断开x${count}` : "断开";
}
