import { useCallback, useEffect, useRef, useState } from "react";

export type CanvasRunStatus =
  | "idle"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "partial_success";

export type CanvasRunHandle = {
  runId: string;
  signal: AbortSignal;
};

export function useCanvasNodeRunLifecycle() {
  const [status, setStatus] = useState<CanvasRunStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastRunCancelledRef = useRef(false);

  const cancelActiveRun = useCallback(() => {
    const hadActiveRun = Boolean(activeRunIdRef.current);
    if (hadActiveRun) {
      lastRunCancelledRef.current = true;
    }
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    activeRunIdRef.current = null;
    setActiveRunId(null);

    if (hadActiveRun) {
      setStatus("cancelled");
      setErrorMessage(null);
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelActiveRun();
    };
  }, [cancelActiveRun]);

  const startRun = useCallback((): CanvasRunHandle => {
    cancelActiveRun();
    lastRunCancelledRef.current = false;

    const controller = new AbortController();
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    abortControllerRef.current = controller;
    activeRunIdRef.current = runId;
    setActiveRunId(runId);
    setStatus("running");
    setErrorMessage(null);

    return {
      runId,
      signal: controller.signal,
    };
  }, [cancelActiveRun]);

  const isLatestRun = useCallback((runId: string) => {
    return activeRunIdRef.current === runId;
  }, []);

  const finishRun = useCallback(
    (runId: string) => {
      if (!isLatestRun(runId)) {
        return;
      }

      abortControllerRef.current = null;
      activeRunIdRef.current = null;
      setActiveRunId(null);
      setStatus("succeeded");
      setErrorMessage(null);
    },
    [isLatestRun]
  );

  const finishRunPartial = useCallback(
    (runId: string, message?: string) => {
      if (!isLatestRun(runId)) {
        return;
      }

      abortControllerRef.current = null;
      activeRunIdRef.current = null;
      setActiveRunId(null);
      setStatus("partial_success");
      setErrorMessage(message ?? null);
    },
    [isLatestRun]
  );

  const failRun = useCallback(
    (runId: string, message: string) => {
      if (!isLatestRun(runId)) {
        return;
      }

      abortControllerRef.current = null;
      activeRunIdRef.current = null;
      setActiveRunId(null);
      setStatus("failed");
      setErrorMessage(message);
    },
    [isLatestRun]
  );

  const resetRun = useCallback(() => {
    cancelActiveRun();
    lastRunCancelledRef.current = false;
    setStatus("idle");
    setErrorMessage(null);
  }, [cancelActiveRun]);

  const wasLatestRunCancelled = useCallback(() => {
    return lastRunCancelledRef.current;
  }, []);

  return {
    status,
    errorMessage,
    activeRunId,
    startRun,
    finishRun,
    finishRunPartial,
    failRun,
    cancelRun: cancelActiveRun,
    cancelActiveRun,
    wasLatestRunCancelled,
    isLatestRun,
    resetRun,
  };
}
