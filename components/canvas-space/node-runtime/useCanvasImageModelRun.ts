"use client";

import { useCallback } from "react";
import type { CanvasRuntime } from "@/components/canvas-space/runtime/types";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeRunTask } from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";
import type { CanvasRunResult } from "@/components/canvas-space/runtime/types";
import {
  executeCanvasNodeRunTask,
  type CanvasNodeRunTaskLifecycle,
} from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";
import type { FrontendModelConfig } from "@/lib/model-config";
import type { MediaCapability } from "@/lib/media/types";

type CanvasImageModelRunLifecycle = {
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
};

type CanvasImageModelRunInput = {
  capability: Extract<MediaCapability, "image_generate" | "image_edit">;
  model: FrontendModelConfig;
  prompt: string;
  ratio?: string;
  fieldValues: Record<string, string>;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
};

type CanvasImageRunResult = Extract<CanvasRunResult, { kind: "image" }>;

export async function executeCanvasImageModelRun({
  nodeId,
  runImageModel,
  runLifecycle,
  ...input
}: CanvasImageModelRunInput & {
  nodeId: string;
  runImageModel: CanvasRuntime["runImageModel"];
  runLifecycle: CanvasNodeRunTaskLifecycle;
}) {
  return await executeCanvasNodeRunTask({
    runLifecycle,
    task: async (run) => {
      const result = await runImageModel({
        nodeId,
        capability: input.capability,
        model: input.model,
        prompt: input.prompt,
        ratio: input.ratio,
        fieldValues: input.fieldValues,
        sourceImage: input.sourceImage,
        sourceImages: input.sourceImages,
        signal: run.signal,
        runId: run.runId,
        clientRequestId: `canvas:${nodeId}:${run.runId}`,
      });

      if (result.kind !== "image") {
        throw new Error("Canvas image run did not return an image.");
      }

      return result;
    },
    options: {
      errorMessage: (error) =>
        error instanceof Error ? error.message : "Canvas image run failed.",
    },
  });
}

export function useCanvasImageModelRun({
  nodeId,
  runImageModel,
  runLifecycle,
}: {
  nodeId: string;
  runImageModel: CanvasRuntime["runImageModel"];
  runLifecycle: CanvasImageModelRunLifecycle;
}) {
  const runTask = useCanvasNodeRunTask({ runLifecycle });

  return useCallback(
    async (
      input: CanvasImageModelRunInput
    ): Promise<CanvasImageRunResult | null> => {
      return await executeCanvasImageModelRun({
        nodeId,
        runImageModel,
        runLifecycle,
        ...input,
      });
    },
    [nodeId, runImageModel, runLifecycle]
  );
}
