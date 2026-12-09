type CanvasPerformanceDebugTarget = {
  localStorage?: Pick<Storage, "getItem">;
  console?: Pick<Console, "debug">;
  performance?: Pick<Performance, "now">;
};

export type CanvasPerformanceMeasureDetails = Record<
  string,
  string | number | boolean | null | undefined
>;

const CANVAS_PERFORMANCE_DEBUG_STORAGE_KEY = "ooxoo.canvas.performanceDebug";

function getTarget(input?: CanvasPerformanceDebugTarget) {
  if (input) {
    return input;
  }

  if (typeof window === "undefined") {
    return null;
  }

  return window;
}

export function isCanvasPerformanceDebugEnabled(
  target?: CanvasPerformanceDebugTarget
) {
  const resolvedTarget = getTarget(target);

  try {
    return (
      resolvedTarget?.localStorage?.getItem(
        CANVAS_PERFORMANCE_DEBUG_STORAGE_KEY
      ) === "1"
    );
  } catch {
    return false;
  }
}

export function getCanvasPerformanceNow() {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }

  return Date.now();
}

function roundMeasureValue(value: number) {
  return Math.round(value);
}

export function recordCanvasPerformanceMeasure({
  name,
  durationMs,
  details = {},
  target,
}: {
  name: string;
  durationMs: number;
  details?: CanvasPerformanceMeasureDetails;
  target?: CanvasPerformanceDebugTarget;
}) {
  const resolvedTarget = getTarget(target);
  if (!resolvedTarget || !isCanvasPerformanceDebugEnabled(resolvedTarget)) {
    return;
  }

  const roundedDetails = Object.fromEntries(
    Object.entries(details).map(([key, value]) => [
      key,
      typeof value === "number" ? roundMeasureValue(value) : value,
    ])
  );

  resolvedTarget.console?.debug("[canvas-perf]", {
    name,
    durationMs: roundMeasureValue(durationMs),
    ...roundedDetails,
  });
}
