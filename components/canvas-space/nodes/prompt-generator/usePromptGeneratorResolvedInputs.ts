import { useMemo } from "react";
import { useNodesData } from "@xyflow/react";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import type { CanvasNodeLike } from "@/lib/canvas-space/run-modes";
import { getCanvasTextOutput } from "@/lib/canvas-space/run-modes";

export type PromptGeneratorPromptSource = "local" | "upstream";

export function resolvePromptGeneratorPromptState({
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
  const promptSource: PromptGeneratorPromptSource = hasTextConnection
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

export function resolvePromptGeneratorCurrentPrompt({
  hasUpstreamText,
  connectedTextInputs,
  localPrompt,
}: {
  hasUpstreamText: boolean;
  connectedTextInputs: readonly string[];
  localPrompt: string;
}) {
  if (connectedTextInputs.length > 0) {
    return connectedTextInputs.join("\n\n");
  }

  return hasUpstreamText ? "" : localPrompt;
}

export function getPromptGeneratorRunDisabledReason({
  isRunning,
  prompt,
  promptSource = "local",
  hasModel = true,
}: {
  isRunning: boolean;
  prompt: string;
  promptSource?: PromptGeneratorPromptSource;
  hasModel?: boolean;
}) {
  if (isRunning) return "Already running";
  if (!hasModel) return "No compatible prompt generation model is available.";
  if (!prompt.trim()) {
    return promptSource === "upstream"
      ? "Upstream text is empty"
      : "Add a prompt or connect an upstream text output.";
  }

  return null;
}

export function usePromptGeneratorResolvedInputs({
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

  const promptState = resolvePromptGeneratorPromptState({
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
