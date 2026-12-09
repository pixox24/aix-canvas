import type { Edge, Node } from "@xyflow/react";
import type { CanvasGroup, CanvasGroupBounds } from "@/lib/canvas-space/groups";
import { isStackableCanvasImageNode } from "@/lib/canvas-space/image-stack";

export type CanvasPoint = {
  x: number;
  y: number;
};

export type CanvasDuplicateDragState = {
  nodeIds: string[];
  originalNodes: Node[];
  originalNodePositions: Record<string, CanvasPoint>;
  originalGroup: CanvasGroup | null;
  warning: string | null;
  blockedMessage: string | null;
};

export type CanvasDuplicateDragOriginGhost = {
  nodes: Node[];
  group: CanvasGroup | null;
} | null;

export type SelectionMiddleMousePanState = {
  startClientX: number;
  startClientY: number;
  startViewport: {
    x: number;
    y: number;
    zoom: number;
  };
};

export type CanvasCloudAssetSummary = {
  id: string;
  name: string;
  thumbnailObjectKey?: string | null;
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  byteSize: number;
  versionNumber: number | null;
  updatedAt: string;
};

export type CanvasAssetApiResponse = {
  success?: boolean;
  error?: string;
  data?: {
    asset?: CanvasCloudAssetSummary & {
      snapshot?: {
        state?: unknown;
      };
    };
  };
};

export type LocalDraftStatus = "idle" | "saving" | "saved" | "error";

export type CanvasUserSelectionRect = {
  x: number;
  y: number;
  width: number;
  height: number;
} | null;

export function createInitialNodes(): Node[] {
  return [];
}

export function isDraftNewerThanAsset(
  draftUpdatedAt: string,
  assetUpdatedAt: string | null | undefined,
) {
  if (!assetUpdatedAt) {
    return true;
  }

  const draftTime = Date.parse(draftUpdatedAt);
  const assetTime = Date.parse(assetUpdatedAt);
  return Number.isFinite(draftTime) && Number.isFinite(assetTime)
    ? draftTime > assetTime
    : false;
}

export function getLocalDraftStatusLabel(status: LocalDraftStatus) {
  switch (status) {
    case "saving":
      return "自动保存中";
    case "saved":
      return "已存至本机";
    case "error":
      return "本地保存失败";
    default:
      return null;
  }
}

export function formatLocalDraftSavedAt(value: string | null) {
  if (!value) {
    return null;
  }

  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return null;
  }
}

export function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Failed to read image file."));
    };
    reader.readAsDataURL(file);
  });
}

export function createImageObjectUrlPreview(file: File) {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }

  return {
    objectUrl: URL.createObjectURL(file),
  };
}

export function revokeImageObjectUrlPreview(
  preview: { objectUrl: string } | null | undefined,
) {
  if (
    preview &&
    typeof URL !== "undefined" &&
    typeof URL.revokeObjectURL === "function"
  ) {
    URL.revokeObjectURL(preview.objectUrl);
  }
}

export function createClipboardNodeIdFactory(prefix: string) {
  return (node: { id: string }, index: number) =>
    `${node.id}-copy-${prefix}-${index}`;
}

export function createClipboardEdgeIdFactory(prefix: string) {
  return (edge: { id: string }, index: number) =>
    `${edge.id}-copy-${prefix}-${index}`;
}

export function findSelectedImageToolsNode(nodes: Node[]) {
  const selectedImageToolsNodes = nodes.filter(
    (node) => node.selected && node.type === "imageTools",
  );

  return selectedImageToolsNodes.length === 1
    ? selectedImageToolsNodes[0]
    : null;
}

export function findSelectedStackableImageNode(nodes: Node[]) {
  const selectedImageNodes = nodes.filter(
    (node) => node.selected && isStackableCanvasImageNode(node),
  );

  return selectedImageNodes.length === 1 ? selectedImageNodes[0] : null;
}

export function getCanvasNodeSize(node: Node) {
  const measured = (
    node as unknown as { measured?: { width?: number; height?: number } }
  ).measured;
  const width =
    measured?.width ??
    (typeof node.width === "number" ? node.width : null) ??
    (isStackableCanvasImageNode(node) ? 400 : 280);
  const height =
    measured?.height ??
    (typeof node.height === "number" ? node.height : null) ??
    (isStackableCanvasImageNode(node) ? 340 : 240);

  return { width, height };
}

export function findImageStackDropTarget(nodes: Node[], sourceNode: Node) {
  if (!isStackableCanvasImageNode(sourceNode)) {
    return null;
  }

  const sourceSize = getCanvasNodeSize(sourceNode);
  const sourceCenter = {
    x: sourceNode.position.x + sourceSize.width / 2,
    y: sourceNode.position.y + sourceSize.height / 2,
  };

  let bestTarget: { node: Node; distance: number } | null = null;

  for (const node of nodes) {
    if (node.id === sourceNode.id || !isStackableCanvasImageNode(node)) {
      continue;
    }

    const targetSize = getCanvasNodeSize(node);
    const padding = 24;
    const isWithinTarget =
      sourceCenter.x >= node.position.x - padding &&
      sourceCenter.x <= node.position.x + targetSize.width + padding &&
      sourceCenter.y >= node.position.y - padding &&
      sourceCenter.y <= node.position.y + targetSize.height + padding;

    if (!isWithinTarget) {
      continue;
    }

    const targetCenter = {
      x: node.position.x + targetSize.width / 2,
      y: node.position.y + targetSize.height / 2,
    };
    const distance =
      (sourceCenter.x - targetCenter.x) ** 2 +
      (sourceCenter.y - targetCenter.y) ** 2;

    if (!bestTarget || distance < bestTarget.distance) {
      bestTarget = { node, distance };
    }
  }

  return bestTarget?.node ?? null;
}

export function findImageStackNodeAtFlowPoint(
  nodes: Node[],
  flowPoint: { x: number; y: number },
  sourceNodeId?: string,
) {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    if (
      !node ||
      node.id === sourceNodeId ||
      !isStackableCanvasImageNode(node)
    ) {
      continue;
    }

    const size = getCanvasNodeSize(node);
    const isWithinNode =
      flowPoint.x >= node.position.x &&
      flowPoint.x <= node.position.x + size.width &&
      flowPoint.y >= node.position.y &&
      flowPoint.y <= node.position.y + size.height;

    if (isWithinNode) {
      return node;
    }
  }

  return null;
}

export function isFlowPointInsideNode(
  node: Node,
  flowPoint: { x: number; y: number },
) {
  const size = getCanvasNodeSize(node);
  return (
    flowPoint.x >= node.position.x &&
    flowPoint.x <= node.position.x + size.width &&
    flowPoint.y >= node.position.y &&
    flowPoint.y <= node.position.y + size.height
  );
}

export function findCanvasNodeAtFlowPoint(
  nodes: Node[],
  flowPoint: { x: number; y: number },
  sourceNodeId?: string,
) {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    if (!node || node.id === sourceNodeId) {
      continue;
    }

    if (isFlowPointInsideNode(node, flowPoint)) {
      return node;
    }
  }

  return null;
}

export function doCanvasRectsIntersect(
  a: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  b: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
) {
  return (
    a.left <= b.right &&
    a.right >= b.left &&
    a.top <= b.bottom &&
    a.bottom >= b.top
  );
}

export function getCanvasElementScreenRect(element: Element) {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? rect : null;
}

export function doesCanvasEdgeIntersectBounds(
  edgeElement: Element,
  bounds: DOMRect,
) {
  const edgePaths = edgeElement.querySelectorAll<SVGPathElement>(
    "[data-canvas-edge-hit-area], .react-flow__edge-interaction, .react-flow__edge-path",
  );

  for (const edgePath of edgePaths) {
    const pathRect = getCanvasElementScreenRect(edgePath);
    if (pathRect && doCanvasRectsIntersect(pathRect, bounds)) {
      return true;
    }
  }

  const edgeRect = getCanvasElementScreenRect(edgeElement);
  return Boolean(edgeRect && doCanvasRectsIntersect(edgeRect, bounds));
}

export function areCanvasGroupBoundsEqual(
  a: CanvasGroupBounds | null,
  b: CanvasGroupBounds | null,
) {
  if (a === b) {
    return true;
  }

  if (!a || !b) {
    return false;
  }

  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

export function areSelectedCanvasNodesEqual(a: Node[], b: Node[]) {
  if (a === b) {
    return true;
  }

  if (a.length !== b.length) {
    return false;
  }

  for (let index = 0; index < a.length; index += 1) {
    const aNode = a[index];
    const bNode = b[index];

    if (!aNode || !bNode) {
      return false;
    }

    if (
      aNode.id !== bNode.id ||
      aNode.position.x !== bNode.position.x ||
      aNode.position.y !== bNode.position.y ||
      aNode.width !== bNode.width ||
      aNode.height !== bNode.height ||
      aNode.measured?.width !== bNode.measured?.width ||
      aNode.measured?.height !== bNode.measured?.height
    ) {
      return false;
    }
  }

  return true;
}

export function escapeCanvasCssIdentifier(value: string) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }

  return value.replace(/["\\]/g, "\\$&");
}

export function applyImageStackAbsorptionToNodes(
  currentNodes: Node[],
  sourceNodeId: string,
  targetNodeId: string,
  mergedData: Record<string, unknown>,
) {
  return currentNodes
    .filter((node) => node.id !== sourceNodeId)
    .map((node) =>
      node.id === targetNodeId
        ? {
            ...node,
            selected: true,
            data: {
              ...node.data,
              ...mergedData,
            },
          }
        : node.selected
          ? { ...node, selected: false }
          : node,
    );
}

export function applyImageStackAbsorptionToEdges(
  currentEdges: Edge[],
  sourceNodeId: string,
  targetNodeId: string,
  timestamp: number,
) {
  const nextEdges: Edge[] = [];
  const seenConnections = new Set<string>();

  for (const edge of currentEdges) {
    if (edge.target === sourceNodeId) {
      continue;
    }

    if (edge.source === sourceNodeId) {
      if (edge.target === targetNodeId) {
        continue;
      }

      const reconnectedEdge = {
        ...edge,
        id: `${edge.id}-stack-${timestamp}`,
        source: targetNodeId,
      };
      const key = [
        reconnectedEdge.source,
        reconnectedEdge.sourceHandle ?? "",
        reconnectedEdge.target,
        reconnectedEdge.targetHandle ?? "",
      ].join("|");

      if (!seenConnections.has(key)) {
        seenConnections.add(key);
        nextEdges.push(reconnectedEdge);
      }
      continue;
    }

    const key = [
      edge.source,
      edge.sourceHandle ?? "",
      edge.target,
      edge.targetHandle ?? "",
    ].join("|");
    seenConnections.add(key);
    nextEdges.push(edge);
  }

  return nextEdges;
}
