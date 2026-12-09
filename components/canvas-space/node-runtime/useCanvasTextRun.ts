"use client";

import { useCallback } from "react";
import type { CanvasRuntime } from "@/components/canvas-space/runtime/types";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeRunTask } from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";
import {
  executeCanvasNodeRunTask,
  type CanvasNodeRunTaskLifecycle,
} from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";

type CanvasTextRunLifecycle = {
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
};

export async function executeCanvasTextRun({
  nodeId,
  text,
  runTranslate,
  runLifecycle,
  onDelta,
  onError,
}: {
  nodeId: string;
  text: string;
  runTranslate: CanvasRuntime["runTranslate"];
  runLifecycle: CanvasNodeRunTaskLifecycle;
  onDelta?: (accumulatedText: string) => void;
  onError?: (message: string, error: unknown) => void;
}) {
  return await executeCanvasNodeRunTask({
    runLifecycle,
    task: async (run) => {
      const result = await runTranslate({
        nodeId,
        text,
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
        throw new Error("Translation did not return text.");
      }

      return result.text;
    },
    options: {
      errorMessage: (error) =>
        error instanceof Error ? error.message : "Translation failed",
      onError,
      throwOnError: false,
    },
  });
}

export function useCanvasTextRun({
  nodeId,
  runTranslate,
  runLifecycle,
  onDelta,
  onError,
}: {
  nodeId: string;
  runTranslate: CanvasRuntime["runTranslate"];
  runLifecycle: CanvasTextRunLifecycle;
  onDelta?: (accumulatedText: string) => void;
  onError?: (message: string, error: unknown) => void;
}) {
  const runTask = useCanvasNodeRunTask({ runLifecycle });

  return useCallback(
    async ({ text }: { text: string }): Promise<string | null> => {
      return await executeCanvasTextRun({
        nodeId,
        text,
        runTranslate,
        runLifecycle,
        onDelta,
        onError,
      });
    },
    [nodeId, onDelta, onError, runLifecycle, runTranslate]
  );
}
