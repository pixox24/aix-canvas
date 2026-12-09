"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import type { CanvasRuntime } from "@/components/canvas-space/runtime/types";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasImageModelRun } from "@/components/canvas-space/node-runtime/useCanvasImageModelRun";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import type { FrontendModelConfig } from "@/lib/model-config";

type CanvasMediaTransformRunLifecycle = {
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
};

type CanvasMediaTransformRunOptions = {
  fieldValues?: Record<string, string>;
  preflightMessage?: string | null;
};

type CanvasMediaTransformImageRunInput = {
  capability: "image_generate" | "image_edit";
  model: FrontendModelConfig;
  prompt: string;
  ratio?: string;
  fieldValues: Record<string, string>;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
};

type CanvasMediaTransformImageRunResult = {
  imageUrl: string;
  imageAsset?: CanvasImageAssetRef | null;
};

type CanvasMediaTransformResult = {
  imageUrl: string;
  imageAsset: CanvasImageAssetRef | null;
};

export async function executeCanvasMediaTransformRun({
  nodeId,
  runCanvasImageModel,
  updateNodeData,
  model,
  fieldValues,
  isFrozen,
  missingSourceMessage,
  missingModelMessage,
  failureMessage,
  prompt = "",
  ratio = "1:1",
  source,
  options = {},
  onToastError = (message: string) => {
    toast.error(message);
  },
}: {
  nodeId: string;
  runCanvasImageModel: (
    input: CanvasMediaTransformImageRunInput
  ) => Promise<CanvasMediaTransformImageRunResult | null>;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  model: FrontendModelConfig | null;
  fieldValues: Record<string, string>;
  isFrozen: boolean;
  missingSourceMessage: string;
  missingModelMessage: string;
  failureMessage: string;
  prompt?: string;
  ratio?: string;
  source: string | null;
  options?: CanvasMediaTransformRunOptions;
  onToastError?: (message: string) => void;
}): Promise<CanvasMediaTransformResult | null> {
  const finalImage = source?.trim() ? source : null;
  if (!finalImage) {
    onToastError(missingSourceMessage);
    return null;
  }

  if (!model) {
    onToastError(missingModelMessage);
    return null;
  }

  if (options.preflightMessage) {
    onToastError(options.preflightMessage);
    return null;
  }

  try {
    updateNodeData(nodeId, { errorMessage: null });
    const result = await runCanvasImageModel({
      capability: "image_edit",
      model,
      prompt,
      ratio,
      fieldValues: options.fieldValues ?? fieldValues,
      sourceImage: finalImage,
      sourceImages: [finalImage],
    });
    if (!result) {
      return null;
    }

    const resultImageAsset = result.imageAsset ?? null;
    updateNodeData(nodeId, {
      image: result.imageUrl,
      preview: result.imageUrl,
      imageSrc: result.imageUrl,
      imageAsset: resultImageAsset,
      errorMessage: null,
      ...(isFrozen
        ? {
            frozenOutput: result.imageUrl,
            frozenOutputKind: "image",
          }
        : {}),
    });

    return {
      imageUrl: result.imageUrl,
      imageAsset: resultImageAsset,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : failureMessage;
    updateNodeData(nodeId, { errorMessage: message });
    onToastError(message);
    return null;
  }
}

export function useCanvasMediaTransformRun({
  nodeId,
  runImageModel,
  runLifecycle,
  updateNodeData,
  model,
  fieldValues,
  isFrozen,
  missingSourceMessage,
  missingModelMessage,
  failureMessage,
  prompt = "",
  ratio = "1:1",
}: {
  nodeId: string;
  runImageModel: CanvasRuntime["runImageModel"];
  runLifecycle: CanvasMediaTransformRunLifecycle;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  model: FrontendModelConfig | null;
  fieldValues: Record<string, string>;
  isFrozen: boolean;
  missingSourceMessage: string;
  missingModelMessage: string;
  failureMessage: string;
  prompt?: string;
  ratio?: string;
}) {
  const runCanvasImageModel = useCanvasImageModelRun({
    nodeId,
    runImageModel,
    runLifecycle,
  });

  return useCallback(
    async (
      source: string | null,
      options: CanvasMediaTransformRunOptions = {}
    ): Promise<CanvasMediaTransformResult | null> => {
      return await executeCanvasMediaTransformRun({
        nodeId,
        runCanvasImageModel,
        updateNodeData,
        model,
        fieldValues,
        isFrozen,
        missingSourceMessage,
        missingModelMessage,
        failureMessage,
        prompt,
        ratio,
        source,
        options,
      });
    },
    [
      failureMessage,
      fieldValues,
      isFrozen,
      missingModelMessage,
      missingSourceMessage,
      model,
      nodeId,
      prompt,
      ratio,
      runCanvasImageModel,
      updateNodeData,
    ]
  );
}
