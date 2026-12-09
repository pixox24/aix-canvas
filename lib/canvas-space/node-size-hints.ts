import type { Node } from "@xyflow/react";

type CanvasNodeSize = {
  width: number;
  height: number;
};

type NodeWithRuntimeSize = Node & {
  initialWidth?: number;
  initialHeight?: number;
  measured?: {
    width?: number;
    height?: number;
  };
};

const CANVAS_NODE_DEFAULT_SIZE_HINTS: Record<string, CanvasNodeSize> = {
  image: { width: 600, height: 600 },
  text: { width: 400, height: 228 },
  imageAsset: { width: 400, height: 400 },
  imageFrame: { width: 280, height: 280 },
  imageEdit: { width: 600, height: 600 },
  imageToPrompt: { width: 500, height: 460 },
};

function readPositiveNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function readNodeDataSize(data: unknown): CanvasNodeSize | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }

  const record = data as Record<string, unknown>;
  const width = readPositiveNumber(record.width);
  const height = readPositiveNumber(record.height);

  return width !== null && height !== null ? { width, height } : null;
}

function readRuntimeSize(node: NodeWithRuntimeSize): CanvasNodeSize | null {
  const nodeWidth = readPositiveNumber(node.width);
  const nodeHeight = readPositiveNumber(node.height);
  if (nodeWidth !== null && nodeHeight !== null) {
    return {
      width: nodeWidth,
      height: nodeHeight,
    };
  }

  const initialWidth = readPositiveNumber(node.initialWidth);
  const initialHeight = readPositiveNumber(node.initialHeight);
  return initialWidth !== null && initialHeight !== null
    ? {
        width: initialWidth,
        height: initialHeight,
      }
    : null;
}

function resolveCanvasNodeSizeHint(node: NodeWithRuntimeSize) {
  const dataSize = readNodeDataSize(node.data);
  if (dataSize) {
    return dataSize;
  }

  const runtimeSize = readRuntimeSize(node);
  if (runtimeSize) {
    return runtimeSize;
  }

  return node.type ? (CANVAS_NODE_DEFAULT_SIZE_HINTS[node.type] ?? null) : null;
}

export function hydrateCanvasRuntimeNodeSizeHints<T extends Node>(node: T): T {
  const runtimeNode = node as NodeWithRuntimeSize;
  const sizeHint = resolveCanvasNodeSizeHint(runtimeNode);

  if (!sizeHint) {
    return node;
  }

  const measuredWidth = readPositiveNumber(runtimeNode.measured?.width);
  const measuredHeight = readPositiveNumber(runtimeNode.measured?.height);
  const hasMeasuredSize = measuredWidth !== null && measuredHeight !== null;

  return {
    ...node,
    initialWidth: readPositiveNumber(runtimeNode.initialWidth) ?? sizeHint.width,
    initialHeight:
      readPositiveNumber(runtimeNode.initialHeight) ?? sizeHint.height,
    measured: hasMeasuredSize
      ? runtimeNode.measured
      : {
          width: sizeHint.width,
          height: sizeHint.height,
        },
  };
}

export function hydrateCanvasRuntimeNodesSizeHints<T extends Node>(
  nodes: T[],
): T[] {
  return nodes.map((node) => hydrateCanvasRuntimeNodeSizeHints(node));
}
