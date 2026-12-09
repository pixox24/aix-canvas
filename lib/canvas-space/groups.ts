import type { Edge, Node } from "@xyflow/react";

export type CanvasGroupColor =
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "cyan"
  | "violet";

export type CanvasGroupBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CanvasGroup = {
  id: string;
  bounds: CanvasGroupBounds;
  color: CanvasGroupColor;
  createdAt: string;
  name?: string;
  nodeIds?: string[];
};

export type NodeGroupMembership = Record<string, string>;

const EMPTY_NODE_GROUP_MEMBERSHIP: NodeGroupMembership = Object.freeze({});

export type CanvasNodeGeometryLike = Pick<
  Node,
  "id" | "position" | "width" | "height" | "measured"
> & {
  id: string;
  position: { x: number; y: number };
  width?: number | null;
  height?: number | null;
  measured?: {
    width?: number;
    height?: number;
  } | null;
};

export type CanvasDependencyLike = Pick<Edge, "id" | "source" | "target">;

export const CANVAS_GROUP_COLORS: Record<
  CanvasGroupColor,
  {
    border: string;
    borderHover: string;
    borderSelected: string;
    fill: string;
    fillHover: string;
    glow: string;
    rail: string;
  }
> = {
  indigo: {
    border: "rgba(79, 71, 229, 0.45)",
    borderHover: "rgba(79, 71, 229, 0.82)",
    borderSelected: "rgba(79, 71, 229, 0.95)",
    fill: "rgba(79, 71, 229, 0.05)",
    fillHover: "rgba(79, 71, 229, 0.05)",
    glow: "rgba(79, 71, 229, 0.24)",
    rail: "rgba(79, 71, 229, 0.72)",
  },
  emerald: {
    border: "rgba(29, 217, 98, 0.45)",
    borderHover: "rgba(29, 217, 98, 0.82)",
    borderSelected: "rgba(29, 217, 98, 0.95)",
    fill: "rgba(29, 217, 98, 0.05)",
    fillHover: "rgba(29, 217, 98, 0.05)",
    glow: "rgba(29, 217, 98, 0.24)",
    rail: "rgba(29, 217, 98, 0.72)",
  },
  amber: {
    border: "rgba(245, 158, 11, 0.45)",
    borderHover: "rgba(245, 158, 11, 0.82)",
    borderSelected: "rgba(245, 158, 11, 0.95)",
    fill: "rgba(245, 158, 11, 0.05)",
    fillHover: "rgba(245, 158, 11, 0.05)",
    glow: "rgba(245, 158, 11, 0.24)",
    rail: "rgba(245, 158, 11, 0.72)",
  },
  rose: {
    border: "rgba(244, 63, 94, 0.45)",
    borderHover: "rgba(244, 63, 94, 0.82)",
    borderSelected: "rgba(244, 63, 94, 0.95)",
    fill: "rgba(244, 63, 94, 0.05)",
    fillHover: "rgba(244, 63, 94, 0.05)",
    glow: "rgba(244, 63, 94, 0.24)",
    rail: "rgba(244, 63, 94, 0.72)",
  },
  cyan: {
    border: "rgba(6, 182, 212, 0.45)",
    borderHover: "rgba(6, 182, 212, 0.82)",
    borderSelected: "rgba(6, 182, 212, 0.95)",
    fill: "rgba(6, 182, 212, 0.05)",
    fillHover: "rgba(6, 182, 212, 0.05)",
    glow: "rgba(6, 182, 212, 0.24)",
    rail: "rgba(6, 182, 212, 0.72)",
  },
  violet: {
    border: "rgba(139, 92, 246, 0.45)",
    borderHover: "rgba(139, 92, 246, 0.82)",
    borderSelected: "rgba(139, 92, 246, 0.95)",
    fill: "rgba(139, 92, 246, 0.05)",
    fillHover: "rgba(139, 92, 246, 0.05)",
    glow: "rgba(139, 92, 246, 0.24)",
    rail: "rgba(139, 92, 246, 0.72)",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readPositiveNumber(value: unknown) {
  return isFiniteNumber(value) && value > 0 ? value : null;
}

function readGroupColor(value: unknown): CanvasGroupColor | null {
  if (
    value === "indigo" ||
    value === "emerald" ||
    value === "amber" ||
    value === "rose" ||
    value === "cyan" ||
    value === "violet"
  ) {
    return value;
  }

  return null;
}

function readNodeWidth(node: CanvasNodeGeometryLike) {
  const width = readPositiveNumber(node.width);
  const measuredWidth = readPositiveNumber(node.measured?.width);

  if (width === null) {
    return measuredWidth;
  }

  if (measuredWidth === null) {
    return width;
  }

  return Math.max(width, measuredWidth);
}

function readNodeHeight(node: CanvasNodeGeometryLike) {
  const height = readPositiveNumber(node.height);
  const measuredHeight = readPositiveNumber(node.measured?.height);

  if (height === null) {
    return measuredHeight;
  }

  if (measuredHeight === null) {
    return height;
  }

  return Math.max(height, measuredHeight);
}

export function measureCanvasNodeBounds(node: CanvasNodeGeometryLike) {
  const width = readNodeWidth(node);
  const height = readNodeHeight(node);

  if (width === null || height === null) {
    return null;
  }

  return {
    x: node.position.x,
    y: node.position.y,
    width,
    height,
  } satisfies CanvasGroupBounds;
}

export function measureCanvasNodesBounds(nodes: CanvasNodeGeometryLike[]) {
  const measuredBounds = nodes
    .map(measureCanvasNodeBounds)
    .filter((bounds): bounds is CanvasGroupBounds => Boolean(bounds));

  if (measuredBounds.length === 0) {
    return null;
  }

  const left = Math.min(...measuredBounds.map((bounds) => bounds.x));
  const top = Math.min(...measuredBounds.map((bounds) => bounds.y));
  const right = Math.max(
    ...measuredBounds.map((bounds) => bounds.x + bounds.width)
  );
  const bottom = Math.max(
    ...measuredBounds.map((bounds) => bounds.y + bounds.height)
  );

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  } satisfies CanvasGroupBounds;
}

export function expandCanvasGroupBounds(
  bounds: CanvasGroupBounds,
  padding: number
) {
  return {
    x: bounds.x - padding,
    y: bounds.y - padding,
    width: bounds.width + padding * 2,
    height: bounds.height + padding * 2,
  } satisfies CanvasGroupBounds;
}

export function mergeCanvasGroupBounds(
  bounds: readonly CanvasGroupBounds[]
) {
  if (bounds.length === 0) {
    return null;
  }

  const left = Math.min(...bounds.map((item) => item.x));
  const top = Math.min(...bounds.map((item) => item.y));
  const right = Math.max(...bounds.map((item) => item.x + item.width));
  const bottom = Math.max(...bounds.map((item) => item.y + item.height));

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  } satisfies CanvasGroupBounds;
}

export function getCanvasRectangleOverlapArea(
  a: CanvasGroupBounds,
  b: CanvasGroupBounds
) {
  const overlapWidth = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  );
  const overlapHeight = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  );

  return overlapWidth * overlapHeight;
}

function getCanvasRectangleCenter(bounds: CanvasGroupBounds) {
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
}

function isCanvasPointInsideBounds(
  point: { x: number; y: number },
  bounds: CanvasGroupBounds
) {
  return (
    point.x >= bounds.x &&
    point.x <= bounds.x + bounds.width &&
    point.y >= bounds.y &&
    point.y <= bounds.y + bounds.height
  );
}

function isCanvasNodeCenterInsideGroup(
  nodeBounds: CanvasGroupBounds,
  groupBounds: CanvasGroupBounds
) {
  return isCanvasPointInsideBounds(
    getCanvasRectangleCenter(nodeBounds),
    groupBounds
  );
}

export function pinCanvasGroupMembership({
  membership,
  nodeIds,
  groupId,
}: {
  membership: NodeGroupMembership;
  nodeIds: string[];
  groupId: string;
}) {
  const nextMembership = { ...membership };

  for (const nodeId of nodeIds) {
    nextMembership[nodeId] = groupId;
  }

  return nextMembership;
}

function isCanvasGroup(value: unknown): value is CanvasGroup {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isRecord(value.bounds) &&
    isFiniteNumber(value.bounds.x) &&
    isFiniteNumber(value.bounds.y) &&
    readPositiveNumber(value.bounds.width) !== null &&
    readPositiveNumber(value.bounds.height) !== null &&
    readGroupColor(value.color) !== null &&
    typeof value.createdAt === "string"
  );
}

function normalizeCanvasGroup(group: CanvasGroup): CanvasGroup {
  const color = readGroupColor(group.color) ?? "indigo";
  const trimmedName =
    typeof group.name === "string" ? group.name.trim().slice(0, 60) : "";
  const normalizedNodeIds = Array.isArray(group.nodeIds)
    ? Array.from(
        new Set(
          group.nodeIds.filter(
            (id): id is string => typeof id === "string" && id.trim().length > 0
          )
        )
      )
    : undefined;

  return {
    id: group.id,
    bounds: {
      x: group.bounds.x,
      y: group.bounds.y,
      width: group.bounds.width,
      height: group.bounds.height,
    },
    color,
    createdAt: group.createdAt,
    ...(trimmedName ? { name: trimmedName } : {}),
    ...(normalizedNodeIds !== undefined ? { nodeIds: normalizedNodeIds } : {}),
  };
}

export function reconcileExplicitGroupMembershipOnNodeDrop({
  groups,
  node,
}: {
  groups: CanvasGroup[];
  node: CanvasNodeGeometryLike;
}): CanvasGroup[] {
  if (groups.length === 0) {
    return groups;
  }

  const bounds = measureCanvasNodeBounds(node);
  if (!bounds) {
    return groups;
  }

  let changed = false;
  let targetExplicitGroupId: string | null = null;

  for (const group of groups) {
    if (!Array.isArray(group.nodeIds)) {
      continue;
    }
    const isCurrentMember = group.nodeIds.includes(node.id);
    if (isCurrentMember) {
      if (getCanvasRectangleOverlapArea(bounds, group.bounds) > 0) {
        targetExplicitGroupId = group.id;
        break;
      }
    }
  }

  if (!targetExplicitGroupId) {
    for (const group of groups) {
      if (
        Array.isArray(group.nodeIds) &&
        isCanvasNodeCenterInsideGroup(bounds, group.bounds)
      ) {
        targetExplicitGroupId = group.id;
        break;
      }
    }
  }

  const nextGroups = groups.map((group) => {
    if (!Array.isArray(group.nodeIds)) {
      return group;
    }

    const hasNode = group.nodeIds.includes(node.id);
    const shouldHaveNode = group.id === targetExplicitGroupId;

    if (hasNode === shouldHaveNode) {
      return group;
    }

    changed = true;
    return {
      ...group,
      nodeIds: shouldHaveNode
        ? [...group.nodeIds, node.id]
        : group.nodeIds.filter((id) => id !== node.id),
    };
  });

  return changed ? nextGroups : groups;
}

export function resolveCanvasGroupMembership({
  nodes,
  groups,
  previousMembership = {},
}: {
  nodes: CanvasNodeGeometryLike[];
  groups: CanvasGroup[];
  previousMembership?: NodeGroupMembership;
}) {
  if (groups.length === 0) {
    return EMPTY_NODE_GROUP_MEMBERSHIP;
  }

  const explicitGroupByNodeId = new Map<string, string>();
  const legacyGeometryGroups: CanvasGroup[] = [];
  for (const group of groups) {
    if (Array.isArray(group.nodeIds)) {
      for (const memberId of group.nodeIds) {
        if (typeof memberId === "string" && memberId) {
          explicitGroupByNodeId.set(memberId, group.id);
        }
      }
    } else {
      legacyGeometryGroups.push(group);
    }
  }

  if (legacyGeometryGroups.length === 0) {
    const nextMembership: NodeGroupMembership = {};
    for (const node of nodes) {
      const explicitGroupId = explicitGroupByNodeId.get(node.id);
      if (explicitGroupId) {
        nextMembership[node.id] = explicitGroupId;
      }
    }
    return nextMembership;
  }

  const nodeBounds = nodes
    .map((node) => [node.id, measureCanvasNodeBounds(node)] as const)
    .filter((entry): entry is [string, CanvasGroupBounds] => Boolean(entry[1]));
  const legacyGroupById = new Map(
    legacyGeometryGroups.map((group) => [group.id, group] as const)
  );
  const nextMembership: NodeGroupMembership = {};

  for (const [nodeId, bounds] of nodeBounds) {
    const explicitGroupId = explicitGroupByNodeId.get(nodeId);
    if (explicitGroupId) {
      nextMembership[nodeId] = explicitGroupId;
      continue;
    }

    const previousGroupId = previousMembership[nodeId];
    const previousGroup =
      previousGroupId === undefined
        ? null
        : legacyGroupById.get(previousGroupId) ?? null;

    if (
      previousGroup &&
      isCanvasNodeCenterInsideGroup(bounds, previousGroup.bounds)
    ) {
      nextMembership[nodeId] = previousGroup.id;
      continue;
    }

    let bestGroupId: string | null = null;

    for (const group of legacyGeometryGroups) {
      if (isCanvasNodeCenterInsideGroup(bounds, group.bounds)) {
        bestGroupId = group.id;
        break;
      }
    }

    if (bestGroupId) {
      nextMembership[nodeId] = bestGroupId;
    }
  }

  return nextMembership;
}

export function orderCanvasNodesByInternalDependencies<T extends { id: string }>({
  nodes,
  edges,
}: {
  nodes: T[];
  edges: CanvasDependencyLike[];
}) {
  const uniqueNodes: T[] = [];
  const seenNodeIds = new Set<string>();

  for (const node of nodes) {
    if (seenNodeIds.has(node.id)) {
      continue;
    }

    seenNodeIds.add(node.id);
    uniqueNodes.push(node);
  }

  const internalEdges = edges.filter(
    (edge) => seenNodeIds.has(edge.source) && seenNodeIds.has(edge.target)
  );
  if (internalEdges.length === 0) {
    return uniqueNodes;
  }

  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();

  for (const node of uniqueNodes) {
    inDegree.set(node.id, 0);
    outgoing.set(node.id, []);
  }

  for (const edge of internalEdges) {
    outgoing.get(edge.source)?.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue = uniqueNodes.filter((node) => (inDegree.get(node.id) ?? 0) === 0);
  const ordered: T[] = [];

  while (queue.length > 0) {
    const node = queue.shift()!;
    ordered.push(node);

    for (const targetId of outgoing.get(node.id) ?? []) {
      const nextDegree = (inDegree.get(targetId) ?? 0) - 1;
      inDegree.set(targetId, nextDegree);
      if (nextDegree === 0) {
        const nextNode = uniqueNodes.find((item) => item.id === targetId);
        if (nextNode && !queue.some((item) => item.id === nextNode.id)) {
          queue.push(nextNode);
        }
      }
    }
  }

  if (ordered.length !== uniqueNodes.length) {
    return uniqueNodes;
  }

  return ordered;
}

export function sanitizeCanvasGroups(rawGroups: unknown) {
  if (!Array.isArray(rawGroups)) {
    return undefined;
  }

  const sanitized = rawGroups.filter(isCanvasGroup).map(normalizeCanvasGroup);
  return sanitized;
}
