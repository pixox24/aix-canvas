import {
  getCanvasNodePositionNextToAnchor,
  getCanvasNodeSize,
} from "@/lib/canvas-space/node-placement";
import type { CanvasEdgeLike } from "@/lib/canvas-space/run-modes";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  buildCanvasImageStackPatch,
  createCanvasImageStackItem,
  type CanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import {
  CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
  CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
  buildCanvasImageFitNodeSize,
} from "@/lib/canvas-space/node-resize";

type CanvasPoint = {
  x: number;
  y: number;
};

type CanvasNodeMeasuredSize = {
  width?: number;
  height?: number;
};

type CanvasNodeGeometry = {
  id?: string;
  type?: string;
  position: CanvasPoint;
  width?: number | null;
  height?: number | null;
  measured?: CanvasNodeMeasuredSize | null;
  data?: Record<string, unknown> | null;
};

type CanvasNodeSizeLike = {
  width: number;
  height: number;
};

export const CANVAS_IMAGE_OUTPUT_COLUMN_GAP = 160;
export const CANVAS_IMAGE_OUTPUT_STACK_GAP = 80;
const LEGACY_IMAGE_GENERATOR_OUTPUT_NODE_ID_PATTERN = /^imageFrame-\d+-\d+$/;

type ImageFrameNodeData = Record<string, unknown> & {
  label: string;
  imageAsset: CanvasImageAssetRef | null;
  aspect?: number;
};

type AutoCanvasImageOutputEdgeData = {
  isRunning: boolean;
  isAutoOutput: true;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPositiveNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function readCanvasNodeGeometrySize(
  node: CanvasNodeGeometry,
  fallbackType: string
): CanvasNodeSizeLike {
  const fallbackSize = getCanvasNodeSize(fallbackType);

  return {
    width:
      readPositiveNumber(node.width) ??
      readPositiveNumber(node.measured?.width) ??
      fallbackSize.width,
    height:
      readPositiveNumber(node.height) ??
      readPositiveNumber(node.measured?.height) ??
      fallbackSize.height,
  };
}

export function buildStackedCanvasImageOutputPositions({
  anchorNode,
  anchorType,
  outputSizes,
  horizontalGap = CANVAS_IMAGE_OUTPUT_COLUMN_GAP,
  verticalGap = CANVAS_IMAGE_OUTPUT_STACK_GAP,
}: {
  anchorNode: CanvasNodeGeometry;
  anchorType: string;
  outputSizes: readonly CanvasNodeSizeLike[];
  horizontalGap?: number;
  verticalGap?: number;
}) {
  if (outputSizes.length === 0) {
    return [] satisfies CanvasPoint[];
  }

  const anchorSize = readCanvasNodeGeometrySize(anchorNode, anchorType);
  const columnX = anchorNode.position.x + anchorSize.width + horizontalGap;
  const totalHeight =
    outputSizes.reduce((sum, size) => sum + size.height, 0) +
    verticalGap * Math.max(0, outputSizes.length - 1);
  const startY =
    anchorNode.position.y + anchorSize.height / 2 - totalHeight / 2;

  let currentY = startY;
  return outputSizes.map((size) => {
    const position = {
      x: columnX,
      y: currentY,
    } satisfies CanvasPoint;
    currentY += size.height + verticalGap;
    return position;
  });
}

export function getOutgoingCanvasImageEdges<T extends CanvasEdgeLike>(
  edges: readonly T[],
  sourceNodeId: string
) {
  return edges.filter(
    (edge) =>
      edge.source === sourceNodeId &&
      (edge.sourceHandle === "img-out" ||
        (edge.sourceHandle == null &&
          (edge.targetHandle === "img-in" || edge.targetHandle == null)))
  );
}

export function buildAutoCanvasImageOutputEdgeData(
  isRunning = false
): AutoCanvasImageOutputEdgeData {
  return {
    isRunning,
    isAutoOutput: true,
  };
}

export function isAutoCanvasImageOutputEdge(
  edge: {
    source: string;
    sourceHandle?: string | null;
    targetHandle?: string | null;
    data?: unknown;
  },
  sourceNodeId?: string
) {
  if (sourceNodeId && edge.source !== sourceNodeId) {
    return false;
  }

  if (edge.sourceHandle !== "img-out" || edge.targetHandle !== "img-in") {
    return false;
  }

  return isRecord(edge.data) && edge.data.isAutoOutput === true;
}

export function isLegacyImageGeneratorAutoOutputEdge<
  TEdge extends CanvasEdgeLike,
  TNode extends { id: string; type?: string }
>(
  edge: TEdge,
  targetNode: TNode | null | undefined,
  sourceNodeId?: string
) {
  if (sourceNodeId && edge.source !== sourceNodeId) {
    return false;
  }

  if (edge.sourceHandle !== "img-out" || edge.targetHandle !== "img-in") {
    return false;
  }

  if (!targetNode || targetNode.type !== "imageFrame") {
    return false;
  }

  return LEGACY_IMAGE_GENERATOR_OUTPUT_NODE_ID_PATTERN.test(targetNode.id);
}

export function getAutoCanvasImageOutputEdgesForNode<
  TEdge extends CanvasEdgeLike & { data?: unknown },
  TNode extends { id: string; type?: string }
>({
  edges,
  nodes,
  sourceNodeId,
}: {
  edges: readonly TEdge[];
  nodes: readonly TNode[];
  sourceNodeId: string;
}) {
  const nodesById = new Map(nodes.map((node) => [node.id, node] as const));

  return edges.filter((edge) => {
    if (edge.source !== sourceNodeId) {
      return false;
    }

    if (isAutoCanvasImageOutputEdge(edge, sourceNodeId)) {
      return true;
    }

    const targetNode = nodesById.get(edge.target);
    return isLegacyImageGeneratorAutoOutputEdge(
      edge,
      targetNode,
      sourceNodeId
    );
  });
}

export function mergeCanvasImageOutputEdgesForRun<
  TEdge extends CanvasEdgeLike & { id: string; data?: unknown },
  TNode extends { id: string; type?: string }
>({
  existingEdges,
  nodes,
  sourceNodeId,
  newEdges,
}: {
  existingEdges: readonly TEdge[];
  nodes: readonly TNode[];
  sourceNodeId: string;
  newEdges: readonly TEdge[];
}) {
  const previousAutoOutputEdgeIds = new Set(
    getAutoCanvasImageOutputEdgesForNode({
      edges: existingEdges,
      nodes,
      sourceNodeId,
    }).map((edge) => edge.id)
  );

  return [
    ...existingEdges.filter((edge) => !previousAutoOutputEdgeIds.has(edge.id)),
    ...newEdges,
  ];
}

export function getIncompleteCanvasImageOutputCleanup<
  TNode extends { id: string },
  TEdge extends { id: string; target: string }
>({
  newNodes,
  newEdges,
  completedNodeIds,
}: {
  newNodes: readonly TNode[];
  newEdges: readonly TEdge[];
  completedNodeIds: ReadonlySet<string>;
}) {
  const incompleteNodeIds = new Set(
    newNodes
      .map((node) => node.id)
      .filter((nodeId) => !completedNodeIds.has(nodeId))
  );
  const incompleteEdgeIds = new Set(
    newEdges
      .filter((edge) => incompleteNodeIds.has(edge.target))
      .map((edge) => edge.id)
  );

  return {
    incompleteNodeIds,
    incompleteEdgeIds,
  };
}

export function buildImageFrameOutputNodeForCanvasImage({
  sourceNodeId,
  sourceNodeType,
  sourcePosition,
  imageUrl,
  imageAsset,
  label,
  aspect,
  width,
  height,
  timestamp,
}: {
  sourceNodeId: string;
  sourceNodeType: string;
  sourcePosition: CanvasPoint;
  imageUrl: string;
  imageAsset?: CanvasImageAssetRef | null;
  label: string;
  aspect?: number | null;
  width?: number | null;
  height?: number | null;
  timestamp: number;
}) {
  const nodeId = `imageFrame-${sourceNodeId}-${timestamp}`;
  const normalizedLabel = label.trim() || "Image Frame";
  const fitSize = buildCanvasImageFitNodeSize({
    aspect,
    minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
    maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
  });
  const data = {
    label: normalizedLabel,
    ...buildCanvasImageStackPatch([
      createCanvasImageStackItem({
        id: `${nodeId}-image-1`,
        imageSrc: imageUrl,
        label: normalizedLabel,
        imageAsset: imageAsset ?? null,
        aspect:
          typeof aspect === "number" && Number.isFinite(aspect) ? aspect : null,
        width,
        height,
      }),
    ]),
    ...(typeof aspect === "number" && Number.isFinite(aspect)
      ? { aspect }
      : {}),
    ...(fitSize ? { ...fitSize, sizeMode: "auto" } : {}),
  } as ImageFrameNodeData;

  return {
    node: {
      id: nodeId,
      type: "imageFrame",
      position: getCanvasNodePositionNextToAnchor({
        type: "imageFrame",
        anchorPosition: sourcePosition,
        anchorType: sourceNodeType,
        gap: 96,
      }),
      data,
    },
    edge: {
      id: `e-${sourceNodeId}-${nodeId}`,
      source: sourceNodeId,
      target: nodeId,
      sourceHandle: "img-out",
      targetHandle: "img-in",
      type: "custom",
      data: buildAutoCanvasImageOutputEdgeData(false),
    },
  };
}

export function buildImageFrameNodeFromCanvasImageStackItem({
  sourceNodeId,
  item,
  position,
  timestamp,
}: {
  sourceNodeId: string;
  item: CanvasImageStackItem;
  position: CanvasPoint;
  timestamp: number;
}) {
  const nodeId = `imageFrame-${sourceNodeId}-extracted-${timestamp}`;
  const label = item.label ?? "Image Frame";
  const fitSize = buildCanvasImageFitNodeSize({
    aspect: item.aspect,
    minSize: CANVAS_IMAGE_FRAME_FIT_MIN_SIZE,
    maxSize: CANVAS_IMAGE_FRAME_FIT_MAX_SIZE,
  });
  const data = {
    label,
    ...buildCanvasImageStackPatch([
      createCanvasImageStackItem({
        id: `${nodeId}-image-1`,
        imageSrc: item.imageSrc,
        label,
        imageAsset: item.imageAsset ?? null,
        aspect: item.aspect ?? null,
        width: item.width ?? null,
        height: item.height ?? null,
        mimeType: item.mimeType ?? null,
        bytes: item.bytes ?? null,
        createdAt: item.createdAt ?? null,
      }),
    ]),
    ...(typeof item.aspect === "number" && Number.isFinite(item.aspect)
      ? { aspect: item.aspect }
      : {}),
    ...(fitSize ? { ...fitSize, sizeMode: "auto" } : {}),
  } as ImageFrameNodeData;

  return {
    id: nodeId,
    type: "imageFrame",
    position,
    data,
  };
}
