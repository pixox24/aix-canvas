"use client";

import { useMemo } from "react";
import { useNodesData } from "@xyflow/react";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import {
  getCanvasTextOutput,
  type CanvasNodeLike,
} from "@/lib/canvas-space/run-modes";

export type TextNodeTextSource = "local" | "upstream";

export function resolveTextNodeDisplayState({
  hasTextConnection,
  upstreamTextPreview,
  localText,
}: {
  hasTextConnection: boolean;
  upstreamTextPreview: string;
  localText: string;
}) {
  const normalizedUpstreamText = upstreamTextPreview.trim();
  const hasResolvedUpstreamText = normalizedUpstreamText.length > 0;
  const textSource: TextNodeTextSource = hasTextConnection
    ? "upstream"
    : "local";
  const displayedText = hasTextConnection ? normalizedUpstreamText : localText;

  return {
    hasTextConnection,
    hasResolvedUpstreamText,
    displayedText,
    upstreamTextPreview: normalizedUpstreamText,
    isTextEditable: !hasTextConnection,
    textSource,
  };
}

export function resolveTextNodeCurrentText({
  hasUpstreamText,
  connectedTextInputs,
  localText,
}: {
  hasUpstreamText: boolean;
  connectedTextInputs: readonly string[];
  localText: string;
}) {
  if (connectedTextInputs.length > 0) {
    return connectedTextInputs.join("\n\n");
  }

  return hasUpstreamText ? "" : localText;
}

export function getTextNodeRunDisabledReason({
  isRunning,
  text,
  textSource = "local",
}: {
  isRunning: boolean;
  text: string;
  textSource?: TextNodeTextSource;
}) {
  if (isRunning) return "Already running";
  if (!text.trim()) {
    return textSource === "upstream"
      ? "Upstream text is empty"
      : "Add text or connect an upstream text output.";
  }

  return null;
}

export function useTextNodeResolvedInputs({
  nodeId,
  localText,
}: {
  nodeId: string;
  localText: string;
}) {
  const textInputEdges = useCanvasNodeActiveEdges(nodeId, {
    direction: "incoming",
    targetHandle: "in",
  });
  const sourceNodesData = useNodesData(
    textInputEdges.map((edge) => edge.source)
  );

  const upstreamTextPreview = useMemo(
    () =>
      (sourceNodesData ?? [])
        .map((node) => getCanvasTextOutput(node as unknown as CanvasNodeLike) ?? "")
        .map((value) => value.trim())
        .filter(Boolean)
        .join("\n\n"),
    [sourceNodesData]
  );

  const textState = resolveTextNodeDisplayState({
    hasTextConnection: textInputEdges.length > 0,
    upstreamTextPreview,
    localText,
  });

  return {
    ...textState,
    hasUpstreamText: textState.hasTextConnection,
    sourceEdges: textInputEdges,
  };
}
