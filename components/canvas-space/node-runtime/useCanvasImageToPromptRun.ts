"use client";

import { useCallback } from "react";
import type { CanvasRuntime } from "@/components/canvas-space/runtime/types";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { useCanvasNodeRunTask } from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";
import {
  executeCanvasNodeRunTask,
  type CanvasNodeRunTaskLifecycle,
} from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";

type CanvasImageToPromptRunLifecycle = {
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
};

export async function executeCanvasImageToPromptRun({
  nodeId,
  image,
  imageAsset,
  instructionPrompt,
  modelKey,
  runImageToPrompt,
  runLifecycle,
  onDelta,
  onError,
}: {
  nodeId: string;
  image: string;
  imageAsset?: CanvasImageAssetRef | null;
  instructionPrompt: string;
  modelKey?: string;
  runImageToPrompt: CanvasRuntime["runImageToPrompt"];
  runLifecycle: CanvasNodeRunTaskLifecycle;
  onDelta?: (accumulatedText: string) => void;
  onError?: (message: string, error: unknown) => void;
}) {
  return await executeCanvasNodeRunTask({
    runLifecycle,
    task: async (run) => {
      const result = await runImageToPrompt({
        nodeId,
        image,
        imageAsset,
        instructionPrompt,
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
        throw new Error("Image to prompt did not return text.");
      }

      return result.text;
    },
    options: {
      errorMessage: (error) =>
        error instanceof Error ? error.message : "Image to prompt failed",
      onError,
      throwOnError: false,
    },
  });
}

export function useCanvasImageToPromptRun({
  nodeId,
  runImageToPrompt,
  runLifecycle,
  onDelta,
  onError,
}: {
  nodeId: string;
  runImageToPrompt: CanvasRuntime["runImageToPrompt"];
  runLifecycle: CanvasImageToPromptRunLifecycle;
  onDelta?: (accumulatedText: string) => void;
  onError?: (message: string, error: unknown) => void;
}) {
  const runTask = useCanvasNodeRunTask({ runLifecycle });

  return useCallback(
    async ({
      image,
      imageAsset,
      instructionPrompt,
      modelKey,
    }: {
      image: string;
      imageAsset?: CanvasImageAssetRef | null;
      instructionPrompt: string;
      modelKey?: string;
    }): Promise<string | null> => {
      return await executeCanvasImageToPromptRun({
        nodeId,
        image,
        imageAsset,
        instructionPrompt,
        modelKey,
        runImageToPrompt,
        runLifecycle,
        onDelta,
        onError,
      });
    },
    [nodeId, onDelta, onError, runImageToPrompt, runLifecycle]
  );
}
