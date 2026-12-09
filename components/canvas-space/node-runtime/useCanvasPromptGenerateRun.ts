"use client";

import { useCallback } from "react";
import type { CanvasRuntime } from "@/components/canvas-space/runtime/types";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeRunTask } from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";
import {
  executeCanvasNodeRunTask,
  type CanvasNodeRunTaskLifecycle,
} from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";

type CanvasPromptGenerateRunLifecycle = {
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
};

export async function executeCanvasPromptGenerateRun({
  nodeId,
  prompt,
  modelKey,
  runPromptGenerate,
  runLifecycle,
  onDelta,
  onError,
}: {
  nodeId: string;
  prompt: string;
  modelKey?: string;
  runPromptGenerate: CanvasRuntime["runPromptGenerate"];
  runLifecycle: CanvasNodeRunTaskLifecycle;
  onDelta?: (accumulatedText: string) => void;
  onError?: (message: string, error: unknown) => void;
}) {
  return await executeCanvasNodeRunTask({
    runLifecycle,
    task: async (run) => {
      const result = await runPromptGenerate({
        nodeId,
        prompt,
        modelKey,
        signal: run.signal,
        onDelta: onDelta
          ? (partial) => {
              if (runLifecycle.isLatestRun(run.runId)) {
                onDelta(partial);
              }
            }
          : undefined,
      });

      if (result.kind !== "text") {
        throw new Error("Prompt generation did not return text.");
      }

      return result.text;
    },
    options: {
      errorMessage: (error) =>
        error instanceof Error ? error.message : "Prompt generation failed",
      onError,
      throwOnError: false,
    },
  });
}

export function useCanvasPromptGenerateRun({
  nodeId,
  runPromptGenerate,
  runLifecycle,
  onDelta,
  onError,
}: {
  nodeId: string;
  runPromptGenerate: CanvasRuntime["runPromptGenerate"];
  runLifecycle: CanvasPromptGenerateRunLifecycle;
  onDelta?: (accumulatedText: string) => void;
  onError?: (message: string, error: unknown) => void;
}) {
  const runTask = useCanvasNodeRunTask({ runLifecycle });

  return useCallback(
    async ({
      prompt,
      modelKey,
    }: {
      prompt: string;
      modelKey?: string;
    }): Promise<string | null> => {
      return await executeCanvasPromptGenerateRun({
        nodeId,
        prompt,
        modelKey,
        runPromptGenerate,
        runLifecycle,
        onDelta,
        onError,
      });
    },
    [nodeId, onDelta, onError, runLifecycle, runPromptGenerate]
  );
}
