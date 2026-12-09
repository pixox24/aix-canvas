import type { Edge, Node } from "@xyflow/react";
import { getCanvasNodeSize } from "@/lib/canvas-space/node-placement";

const COLUMN_GAP = 128;
const ROW_GAP = 64;
const ORIGIN_X = 80;
const ORIGIN_Y = 80;

function readNodeDimensions(node: Node) {
  const fallback = getCanvasNodeSize(node.type ?? "");
  const width =
    typeof node.measured?.width === "number" && node.measured.width > 0
      ? node.measured.width
      : typeof node.width === "number" && node.width > 0
        ? node.width
        : fallback.width;
  const height =
    typeof node.measured?.height === "number" && node.measured.height > 0
      ? node.measured.height
      : typeof node.height === "number" && node.height > 0
        ? node.height
        : fallback.height;

  return { width, height };
}

/**
 * Computes a clean left-to-right layered DAG layout for all nodes in the canvas.
 * Preserves relative vertical order within each layer and places annotation sticky notes
 * cleanly above the workflow without overlapping functional nodes.
 */
export function computeCanvasAutoLayout({
  nodes,
  edges,
}: {
  nodes: readonly Node[];
  edges: readonly Edge[];
}): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (nodes.length === 0) {
    return positions;
  }

  const stickyNotes = nodes
    .filter((node) => node.type === "stickyNote")
    .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y);
  const flowNodes = nodes.filter((node) => node.type !== "stickyNote");

  const nodeById = new Map(flowNodes.map((node) => [node.id, node]));
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  for (const node of flowNodes) {
    inDegree.set(node.id, 0);
    outgoing.set(node.id, new Set());
    incoming.set(node.id, new Set());
  }

  for (const edge of edges) {
    if (
      edge.source !== edge.target &&
      nodeById.has(edge.source) &&
      nodeById.has(edge.target)
    ) {
      const targets = outgoing.get(edge.source)!;
      if (!targets.has(edge.target)) {
        targets.add(edge.target);
        incoming.get(edge.target)!.add(edge.source);
        inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
      }
    }
  }

  // Assign topological column (longest-path depth from roots)
  const depthById = new Map<string, number>();
  const queue = flowNodes
    .filter((node) => (inDegree.get(node.id) ?? 0) === 0)
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

  for (const root of queue) {
    depthById.set(root.id, 0);
  }

  const visitedOrder: Node[] = [];
  let cursor = 0;
  while (cursor < queue.length) {
    const current = queue[cursor++]!;
    visitedOrder.push(current);
    const currentDepth = depthById.get(current.id) ?? 0;

    for (const targetId of outgoing.get(current.id) ?? []) {
      const nextDepth = Math.max(depthById.get(targetId) ?? 0, currentDepth + 1);
      depthById.set(targetId, nextDepth);
      const remaining = (inDegree.get(targetId) ?? 1) - 1;
      inDegree.set(targetId, remaining);
      if (remaining === 0) {
        const targetNode = nodeById.get(targetId);
        if (targetNode) {
          queue.push(targetNode);
        }
      }
    }
  }

  // Handle any disconnected cyclic nodes safely
  if (visitedOrder.length < flowNodes.length) {
    const visitedIds = new Set(visitedOrder.map((n) => n.id));
    for (const node of flowNodes) {
      if (!visitedIds.has(node.id)) {
        depthById.set(node.id, 0);
      }
    }
  }

  // Group into columns
  const columns = new Map<number, Node[]>();
  for (const node of flowNodes) {
    const col = depthById.get(node.id) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(node);
    columns.set(col, list);
  }

  const sortedColumnKeys = Array.from(columns.keys()).sort((a, b) => a - b);

  // Determine vertical offset if sticky notes exist above
  let stickyNoteMaxHeight = 0;
  if (stickyNotes.length > 0) {
    let noteX = ORIGIN_X;
    for (const note of stickyNotes) {
      const dims = readNodeDimensions(note);
      positions.set(note.id, { x: Math.round(noteX), y: ORIGIN_Y });
      noteX += dims.width + 48;
      stickyNoteMaxHeight = Math.max(stickyNoteMaxHeight, dims.height);
    }
  }

  const flowStartY =
    stickyNotes.length > 0 ? ORIGIN_Y + stickyNoteMaxHeight + 88 : ORIGIN_Y;

  // First pass: sort each column by barycenter of upstream parents (or existing Y)
  const placedCenterY = new Map<string, number>();
  const columnHeights = new Map<number, number>();
  const columnWidths = new Map<number, number>();

  for (const colKey of sortedColumnKeys) {
    const colNodes = columns.get(colKey)!;
    colNodes.sort((a, b) => {
      const aParents = Array.from(incoming.get(a.id) ?? []);
      const bParents = Array.from(incoming.get(b.id) ?? []);
      const aBary =
        aParents.length > 0
          ? aParents.reduce((sum, id) => sum + (placedCenterY.get(id) ?? 0), 0) /
            aParents.length
          : a.position.y;
      const bBary =
        bParents.length > 0
          ? bParents.reduce((sum, id) => sum + (placedCenterY.get(id) ?? 0), 0) /
            bParents.length
          : b.position.y;
      return aBary - bBary || a.position.y - b.position.y;
    });

    let maxW = 0;
    let totalH = 0;
    colNodes.forEach((node, idx) => {
      const dims = readNodeDimensions(node);
      maxW = Math.max(maxW, dims.width);
      totalH += dims.height + (idx > 0 ? ROW_GAP : 0);
    });
    columnWidths.set(colKey, maxW);
    columnHeights.set(colKey, totalH);

    // Provisional Y centers for downstream barycenter ordering
    let tmpY = flowStartY;
    for (const node of colNodes) {
      const dims = readNodeDimensions(node);
      placedCenterY.set(node.id, tmpY + dims.height / 2);
      tmpY += dims.height + ROW_GAP;
    }
  }

  const maxColumnHeight = Math.max(
    0,
    ...Array.from(columnHeights.values())
  );

  // Final pass: center every column vertically around the tallest column
  let currentX = ORIGIN_X;
  for (const colKey of sortedColumnKeys) {
    const colNodes = columns.get(colKey)!;
    const colW = columnWidths.get(colKey) ?? 400;
    const colH = columnHeights.get(colKey) ?? 0;
    let currentY = flowStartY + Math.max(0, (maxColumnHeight - colH) / 2);

    for (const node of colNodes) {
      const dims = readNodeDimensions(node);
      positions.set(node.id, {
        x: Math.round(currentX),
        y: Math.round(currentY),
      });
      currentY += dims.height + ROW_GAP;
    }

    currentX += colW + COLUMN_GAP;
  }

  return positions;
}
