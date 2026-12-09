import { withActiveRunOutputs } from "@/lib/canvas-space/run-modes";

export type CanvasRunMode = "current" | "to-node";

export type CanvasNodeRunContext = {
  path: string[];
  mode: CanvasRunMode;
  outputsByNodeId?: Map<string, string>;
  signal?: AbortSignal;
};

export type CanvasNodeRunner = (
  context: CanvasNodeRunContext
) => Promise<string | null>;

declare global {
  interface Window {
    __canvasNodeRunners?: Record<string, CanvasNodeRunner>;
  }
}

export function registerCanvasNodeRunner(
  nodeId: string,
  runner: CanvasNodeRunner
) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  window.__canvasNodeRunners = window.__canvasNodeRunners ?? {};
  window.__canvasNodeRunners[nodeId] = runner;

  return () => {
    if (window.__canvasNodeRunners?.[nodeId] === runner) {
      delete window.__canvasNodeRunners[nodeId];
    }
  };
}

export function createCanvasNodeRunContext(
  nodeId?: string,
  mode: CanvasRunMode = "to-node",
  options?: {
    outputsByNodeId?: Map<string, string>;
    signal?: AbortSignal;
  }
): CanvasNodeRunContext {
  return {
    path: nodeId ? [nodeId] : [],
    mode,
    outputsByNodeId: options?.outputsByNodeId ?? new Map<string, string>(),
    signal: options?.signal,
  };
}

export async function runCanvasNode(
  nodeId: string,
  context: CanvasNodeRunContext = createCanvasNodeRunContext()
) {
  if (context.signal?.aborted) {
    return null;
  }

  if (context.path.includes(nodeId)) {
    throw new Error(
      `Canvas pipeline contains a cycle: ${[...context.path, nodeId].join(
        " -> "
      )}`
    );
  }

  const outputsByNodeId =
    context.outputsByNodeId ?? new Map<string, string>();
  const nextContext: CanvasNodeRunContext = {
    path: [...context.path, nodeId],
    mode: context.mode,
    outputsByNodeId,
    signal: context.signal,
  };

  if (typeof window === "undefined") {
    return null;
  }

  const runner = window.__canvasNodeRunners?.[nodeId];
  if (!runner) {
    return null;
  }

  const output = await withActiveRunOutputs(outputsByNodeId, () =>
    runner(nextContext)
  );
  if (typeof output === "string" && output.trim()) {
    outputsByNodeId.set(nodeId, output);
  }

  return output ?? null;
}
