import type { Node } from "@xyflow/react";
import { escapeCanvasCssIdentifier } from "./canvas-geometry-helpers";

type CanvasProfilerRuntimeNode = Node & {
  initialWidth?: number;
  initialHeight?: number;
  measured?: {
    width?: number;
    height?: number;
  };
  data: Node["data"] & {
    width?: unknown;
    height?: unknown;
  };
};

function formatCanvasProfilerSize(width: unknown, height: unknown) {
  const normalizedWidth =
    typeof width === "number" && Number.isFinite(width)
      ? Math.round(width)
      : "?";
  const normalizedHeight =
    typeof height === "number" && Number.isFinite(height)
      ? Math.round(height)
      : "?";

  return `${normalizedWidth}x${normalizedHeight}`;
}

function formatCanvasProfilerElementRect(
  label: string,
  element: Element | null,
) {
  if (!element) {
    return `${label}:missing`;
  }

  const rect = element.getBoundingClientRect();
  return `${label}:${formatCanvasProfilerSize(rect.width, rect.height)}`;
}

export function summarizeCanvasReactFlowChanges(
  changes: Array<{
    id?: string;
    type: string;
    dimensions?: { width?: number; height?: number };
  }>,
) {
  const changeTypes = changes.map((change) => change.type).join(",");

  return {
    changeCount: changes.length,
    changeTypes,
    selectChangeCount: changes.filter((change) => change.type === "select")
      .length,
    positionChangeCount: changes.filter((change) => change.type === "position")
      .length,
    dimensionsChangeCount: changes.filter(
      (change) => change.type === "dimensions",
    ).length,
    dimensionSamples: changes
      .filter((change) => change.type === "dimensions" && change.dimensions)
      .slice(0, 5)
      .map((change) => {
        const width =
          typeof change.dimensions?.width === "number"
            ? Math.round(change.dimensions.width)
            : "?";
        const height =
          typeof change.dimensions?.height === "number"
            ? Math.round(change.dimensions.height)
            : "?";
        return `${change.id ?? "unknown"}:${width}x${height}`;
      })
      .join(","),
  };
}

export function collectCanvasNodeDimensionGeometrySamples({
  changes,
  nodes,
  rootElement,
}: {
  changes: Array<{
    id?: string;
    type: string;
    dimensions?: { width?: number; height?: number };
  }>;
  nodes: Node[];
  rootElement: HTMLElement | null;
}) {
  if (!rootElement) {
    return "";
  }

  const dimensionsChanges = changes
    .filter((change) => change.type === "dimensions")
    .slice(0, 3);

  if (dimensionsChanges.length === 0) {
    return "";
  }

  return dimensionsChanges
    .map((change) => {
      const nodeId = change.id ?? "unknown";
      const node = nodes.find(
        (candidate) => candidate.id === change.id,
      ) as CanvasProfilerRuntimeNode | undefined;
      const nodeElement =
        change.id && rootElement
          ? rootElement.querySelector(
              `.react-flow__node[data-id="${escapeCanvasCssIdentifier(
                change.id,
              )}"]`,
            )
          : null;

      const geometryParts = [
        `id:${nodeId}`,
        `change:${formatCanvasProfilerSize(
          change.dimensions?.width,
          change.dimensions?.height,
        )}`,
        `data:${formatCanvasProfilerSize(node?.data?.width, node?.data?.height)}`,
        `initial:${formatCanvasProfilerSize(
          node?.initialWidth,
          node?.initialHeight,
        )}`,
        `measured:${formatCanvasProfilerSize(
          node?.measured?.width,
          node?.measured?.height,
        )}`,
        formatCanvasProfilerElementRect("wrapper", nodeElement),
        formatCanvasProfilerElementRect(
          "shell",
          nodeElement?.querySelector("[data-canvas-node-shell]") ?? null,
        ),
        formatCanvasProfilerElementRect(
          "content",
          nodeElement?.querySelector("[data-canvas-node-content]") ?? null,
        ),
        formatCanvasProfilerElementRect(
          "body",
          nodeElement?.querySelector("[data-canvas-node-body]") ?? null,
        ),
        formatCanvasProfilerElementRect(
          "preview",
          nodeElement?.querySelector(
            "[data-canvas-node-asset-preview-surface]",
          ) ?? null,
        ),
        formatCanvasProfilerElementRect(
          "title",
          nodeElement?.querySelector("[data-canvas-node-outside-title]") ??
            null,
        ),
      ];

      return geometryParts.join("|");
    })
    .join(",");
}
