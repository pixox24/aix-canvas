import { useMemo } from "react";
import { useNodesData } from "@xyflow/react";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import type { CanvasNodeLike } from "@/lib/canvas-space/run-modes";
import { getCanvasTextOutput } from "@/lib/canvas-space/run-modes";

export type ImageGeneratorPromptSource = "local" | "upstream";

export function resolveImageGeneratorPromptState({
  hasTextConnection,
  upstreamPromptPreview,
  localPrompt,
}: {
  hasTextConnection: boolean;
  upstreamPromptPreview: string;
  localPrompt: string;
}) {
  const normalizedUpstreamPrompt = upstreamPromptPreview.trim();
  const hasResolvedUpstreamText = normalizedUpstreamPrompt.length > 0;
  const promptSource: ImageGeneratorPromptSource = hasTextConnection
    ? "upstream"
    : "local";
  const resolvedPrompt = hasTextConnection
    ? normalizedUpstreamPrompt
    : localPrompt;

  return {
    hasTextConnection,
    hasResolvedUpstreamText,
    resolvedPrompt,
    promptDisplayValue: hasTextConnection ? normalizedUpstreamPrompt : localPrompt,
    upstreamPromptPreview: normalizedUpstreamPrompt,
    isPromptEditable: !hasTextConnection,
    promptSource,
  };
}

export function useImageGeneratorResolvedInputs({
  nodeId,
  localPrompt,
}: {
  nodeId: string;
  localPrompt: string;
}) {
  const textInputEdges = useCanvasNodeActiveEdges(nodeId, {
    direction: "incoming",
    targetHandle: "text-in",
  });
  const sourceNodesData = useNodesData(
    textInputEdges.map((edge) => edge.source)
  );

  const upstreamPromptPreview = useMemo(
    () =>
      (sourceNodesData ?? [])
        .map((node) => getCanvasTextOutput(node as unknown as CanvasNodeLike) ?? "")
        .map((value) => value.trim())
        .filter(Boolean)
        .join("\n\n"),
    [sourceNodesData]
  );

  const promptState = resolveImageGeneratorPromptState({
    hasTextConnection: textInputEdges.length > 0,
    upstreamPromptPreview,
    localPrompt,
  });

  return {
    ...promptState,
    hasUpstreamText: promptState.hasTextConnection,
    sourceEdges: textInputEdges,
  };
}
