import type { Node } from "@xyflow/react";
import { measureCanvasNodeBounds } from "@/lib/canvas-space/groups";
import { getCanvasNodeSize } from "@/lib/canvas-space/node-placement";

export type CanvasAlignmentMode =
  | "left"
  | "center-x"
  | "right"
  | "top"
  | "center-y"
  | "bottom";

export type CanvasDistributionAxis = "horizontal" | "vertical";

type ResolvedNodeBox = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

function resolveNodeBox(node: Node): ResolvedNodeBox {
  const measured = measureCanvasNodeBounds(node);
  if (measured) {
    return {
      id: node.id,
      x: measured.x,
      y: measured.y,
      width: measured.width,
      height: measured.height,
    };
  }

  const fallback = getCanvasNodeSize(node.type ?? "");
  return {
    id: node.id,
    x: node.position.x,
    y: node.position.y,
    width: fallback.width,
    height: fallback.height,
  };
}

export function alignCanvasNodes(
  nodes: readonly Node[],
  selectedNodeIds: ReadonlySet<string>,
  mode: CanvasAlignmentMode
): Node[] {
  const targets = nodes.filter((node) => selectedNodeIds.has(node.id));
  if (targets.length < 2) {
    return nodes as Node[];
  }

  const boxes = targets.map(resolveNodeBox);
  const minLeft = Math.min(...boxes.map((b) => b.x));
  const maxRight = Math.max(...boxes.map((b) => b.x + b.width));
  const minTop = Math.min(...boxes.map((b) => b.y));
  const maxBottom = Math.max(...boxes.map((b) => b.y + b.height));
  const midX = (minLeft + maxRight) / 2;
  const midY = (minTop + maxBottom) / 2;

  const boxById = new Map(boxes.map((b) => [b.id, b] as const));
  let changed = false;

  const nextNodes = nodes.map((node) => {
    const box = boxById.get(node.id);
    if (!box) {
      return node;
    }

    let nextX = box.x;
    let nextY = box.y;

    switch (mode) {
      case "left":
        nextX = minLeft;
        break;
      case "center-x":
        nextX = midX - box.width / 2;
        break;
      case "right":
        nextX = maxRight - box.width;
        break;
      case "top":
        nextY = minTop;
        break;
      case "center-y":
        nextY = midY - box.height / 2;
        break;
      case "bottom":
        nextY = maxBottom - box.height;
        break;
    }

    nextX = roundCoord(nextX);
    nextY = roundCoord(nextY);

    if (nextX === node.position.x && nextY === node.position.y) {
      return node;
    }

    changed = true;
    return {
      ...node,
      position: {
        x: nextX,
        y: nextY,
      },
    };
  });

  return changed ? nextNodes : (nodes as Node[]);
}

export function distributeCanvasNodes(
  nodes: readonly Node[],
  selectedNodeIds: ReadonlySet<string>,
  axis: CanvasDistributionAxis
): Node[] {
  const targets = nodes.filter((node) => selectedNodeIds.has(node.id));
  if (targets.length < 3) {
    return nodes as Node[];
  }

  const boxes = targets.map(resolveNodeBox);
  const sorted = [...boxes].sort((a, b) =>
    axis === "horizontal"
      ? a.x + a.width / 2 - (b.x + b.width / 2)
      : a.y + a.height / 2 - (b.y + b.height / 2)
  );

  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const nextPosById = new Map<string, { x: number; y: number }>();

  if (axis === "horizontal") {
    const totalSpan = last.x + last.width - first.x;
    const sumWidths = sorted.reduce((sum, item) => sum + item.width, 0);
    const gap = (totalSpan - sumWidths) / (sorted.length - 1);

    let cursorX = first.x;
    for (let index = 0; index < sorted.length; index += 1) {
      const item = sorted[index]!;
      const targetX = index === 0 ? first.x : index === sorted.length - 1 ? last.x : cursorX;
      nextPosById.set(item.id, { x: roundCoord(targetX), y: item.y });
      cursorX = targetX + item.width + gap;
    }
  } else {
    const totalSpan = last.y + last.height - first.y;
    const sumHeights = sorted.reduce((sum, item) => sum + item.height, 0);
    const gap = (totalSpan - sumHeights) / (sorted.length - 1);

    let cursorY = first.y;
    for (let index = 0; index < sorted.length; index += 1) {
      const item = sorted[index]!;
      const targetY = index === 0 ? first.y : index === sorted.length - 1 ? last.y : cursorY;
      nextPosById.set(item.id, { x: item.x, y: roundCoord(targetY) });
      cursorY = targetY + item.height + gap;
    }
  }

  let changed = false;
  const nextNodes = nodes.map((node) => {
    const nextPos = nextPosById.get(node.id);
    if (!nextPos) {
      return node;
    }
    if (nextPos.x === node.position.x && nextPos.y === node.position.y) {
      return node;
    }
    changed = true;
    return {
      ...node,
      position: nextPos,
    };
  });

  return changed ? nextNodes : (nodes as Node[]);
}
