"use client";

import { useCallback } from "react";
import type { CanvasRunHandle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";

export type CanvasNodeRunTaskLifecycle = {
  startRun: () => CanvasRunHandle;
  finishRun: (runId: string) => void;
  failRun: (runId: string, message: string) => void;
  isLatestRun: (runId: string) => boolean;
};

export type CanvasNodeRunTaskOptions<T> = {
  errorMessage?: string | ((error: unknown) => string);
  finish?: boolean;
  onError?: (message: string, error: unknown) => void;
  onSuccess?: (result: T, run: CanvasRunHandle) => void | Promise<void>;
  throwOnError?: boolean;
};

function getRunTaskErrorMessage(
  error: unknown,
  fallback?: string | ((error: unknown) => string)
) {
  if (typeof fallback === "function") {
    return fallback(error);
  }

  if (fallback) {
    return fallback;
  }

  return error instanceof Error ? error.message : "Canvas node run failed.";
}

export async function executeCanvasNodeRunTask<T>({
  runLifecycle,
  task,
  options = {},
}: {
  runLifecycle: CanvasNodeRunTaskLifecycle;
  task: (run: CanvasRunHandle) => Promise<T>;
  options?: CanvasNodeRunTaskOptions<T>;
}): Promise<T | null> {
  const run = runLifecycle.startRun();

  try {
    const result = await task(run);

    if (run.signal.aborted || !runLifecycle.isLatestRun(run.runId)) {
      return null;
    }

    await options.onSuccess?.(result, run);

    if (run.signal.aborted || !runLifecycle.isLatestRun(run.runId)) {
      return null;
    }

    if (options.finish !== false) {
      runLifecycle.finishRun(run.runId);
    }

    return result;
  } catch (error) {
    if (run.signal.aborted) {
      return null;
    }

    const message = getRunTaskErrorMessage(error, options.errorMessage);
    options.onError?.(message, error);
    runLifecycle.failRun(run.runId, message);

    if (options.throwOnError === false) {
      return null;
    }

    throw error;
  }
}

export function useCanvasNodeRunTask({
  runLifecycle,
}: {
  runLifecycle: CanvasNodeRunTaskLifecycle;
}) {
  return useCallback(
    async <T>(
      task: (run: CanvasRunHandle) => Promise<T>,
      options: CanvasNodeRunTaskOptions<T> = {}
    ): Promise<T | null> => {
      return await executeCanvasNodeRunTask({
        runLifecycle,
        task,
        options,
      });
    },
    [runLifecycle]
  );
}
