"use client";

import React, { useCallback, useEffect, useRef } from "react";

type CanvasProfilerScenarioStep = {
  name: string;
  durationMs: number;
};

type CanvasProfilerCommitSnapshot = {
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  selectedNodeCount: number;
  selectedEdgeCount: number;
  selectedGroupId: string | null;
  propertiesNodeId: string | null;
  viewportVersion: number;
  historyCounter: number;
};

type CanvasProfilerCommitSample = {
  id: string;
  phase: "mount" | "update" | "nested-update";
  actualDurationMs: number;
  commitTimeMs: number;
  snapshot: CanvasProfilerCommitSnapshot | null;
};

type CanvasProfilerScenarioEvent = {
  name: string;
  atMs: number;
  details?: Record<string, string | number | boolean | null | undefined>;
};

type CanvasProfilerScenarioResult = {
  name: string;
  ok: boolean;
  detail: string;
  commitCount: number;
  actualDurationMs: number;
  wallDurationMs: number;
  steps?: CanvasProfilerScenarioStep[];
  commitSamples?: CanvasProfilerCommitSample[];
  events?: CanvasProfilerScenarioEvent[];
};

type CanvasProfilerScenario = {
  name: string;
  startedAt: number;
  commitStartIndex: number;
  snapshotStartIndex: number;
  eventStartIndex: number;
};

type CanvasProfilerSample = {
  id: string;
  phase: "mount" | "update" | "nested-update";
  actualDuration: number;
  commitTime: number;
};

declare global {
  interface Window {
    __canvasProfilerQa?: {
      ready: boolean;
      recordScenarioStart: (name: string) => void;
      recordScenarioSteps: (
        name: string,
        steps: CanvasProfilerScenarioStep[],
      ) => void;
      recordCommitSnapshot: (snapshot: CanvasProfilerCommitSnapshot) => void;
      recordScenarioEvent: (
        event: Omit<CanvasProfilerScenarioEvent, "atMs">,
      ) => void;
      recordScenarioEnd: (name: string) => CanvasProfilerScenarioResult;
      getScenarioResults: () => CanvasProfilerScenarioResult[];
      reset: () => void;
    };
  }
}

function isCanvasProfilerQaEnabled() {
  return process.env.NEXT_PUBLIC_ENABLE_CANVAS_PROFILER_QA === "1";
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export default function CanvasProfilerBoundary({
  children,
  id,
}: {
  children: React.ReactNode;
  id: string;
}) {
  const samplesRef = useRef<CanvasProfilerSample[]>([]);
  const commitSnapshotsRef = useRef<CanvasProfilerCommitSnapshot[]>([]);
  const scenarioEventsRef = useRef<CanvasProfilerScenarioEvent[]>([]);
  const activeScenarioRef = useRef<CanvasProfilerScenario | null>(null);
  const resultsRef = useRef<CanvasProfilerScenarioResult[]>([]);
  const scenarioStepsRef = useRef<Record<string, CanvasProfilerScenarioStep[]>>(
    {},
  );

  const onRender = useCallback<React.ProfilerOnRenderCallback>(
    (profilerId, phase, actualDuration, _baseDuration, _startTime, commitTime) => {
      samplesRef.current.push({
        id: profilerId,
        phase,
        actualDuration,
        commitTime,
      });
    },
    [],
  );

  useEffect(() => {
    if (!isCanvasProfilerQaEnabled() || typeof window === "undefined") {
      return;
    }

    const bridge: NonNullable<Window["__canvasProfilerQa"]> = {
      ready: true,
      recordScenarioStart(name: string) {
        activeScenarioRef.current = {
          name,
          startedAt: now(),
          commitStartIndex: samplesRef.current.length,
          snapshotStartIndex: commitSnapshotsRef.current.length,
          eventStartIndex: scenarioEventsRef.current.length,
        };
      },
      recordScenarioSteps(
        name: string,
        steps: CanvasProfilerScenarioStep[],
      ) {
        scenarioStepsRef.current = {
          ...scenarioStepsRef.current,
          [name]: steps,
        };
      },
      recordCommitSnapshot(snapshot: CanvasProfilerCommitSnapshot) {
        commitSnapshotsRef.current.push(snapshot);
      },
      recordScenarioEvent(event: Omit<CanvasProfilerScenarioEvent, "atMs">) {
        scenarioEventsRef.current.push({
          ...event,
          atMs: now(),
        });
      },
      recordScenarioEnd(name: string) {
        const activeScenario = activeScenarioRef.current;
        const hasActiveScenario = activeScenario?.name === name;
        const sampleStartIndex =
          hasActiveScenario && activeScenario
            ? activeScenario.commitStartIndex
            : samplesRef.current.length;
        const snapshotStartIndex =
          hasActiveScenario && activeScenario
            ? activeScenario.snapshotStartIndex
            : commitSnapshotsRef.current.length;
        const eventStartIndex =
          hasActiveScenario && activeScenario
            ? activeScenario.eventStartIndex
            : scenarioEventsRef.current.length;
        const startedAt =
          hasActiveScenario && activeScenario ? activeScenario.startedAt : now();
        const samples = samplesRef.current.slice(sampleStartIndex);
        const snapshots = commitSnapshotsRef.current.slice(snapshotStartIndex);
        const events = scenarioEventsRef.current
          .slice(eventStartIndex)
          .map((event) => ({
            ...event,
            atMs: event.atMs - startedAt,
          }));
        const actualDurationMs = samples.reduce(
          (total, sample) => total + sample.actualDuration,
          0,
        );
        const wallDurationMs = now() - startedAt;
        const steps = scenarioStepsRef.current[name] ?? [];
        const commitSamples = samples.map((sample, index) => ({
          id: sample.id,
          phase: sample.phase,
          actualDurationMs: sample.actualDuration,
          commitTimeMs: sample.commitTime,
          snapshot: snapshots[index] ?? snapshots.at(-1) ?? null,
        }));
        const result = {
          name,
          ok: samples.length > 0 && wallDurationMs >= 0,
          detail: `commits=${samples.length}; actual=${actualDurationMs.toFixed(1)}ms; wall=${wallDurationMs.toFixed(1)}ms`,
          commitCount: samples.length,
          actualDurationMs,
          wallDurationMs,
          ...(steps.length > 0 ? { steps } : {}),
          ...(commitSamples.length > 0 ? { commitSamples } : {}),
          ...(events.length > 0 ? { events } : {}),
        } satisfies CanvasProfilerScenarioResult;

        resultsRef.current = [
          ...resultsRef.current.filter((current) => current.name !== name),
          result,
        ];
        const { [name]: _completedSteps, ...remainingSteps } =
          scenarioStepsRef.current;
        scenarioStepsRef.current = remainingSteps;
        activeScenarioRef.current = null;
        return result;
      },
      getScenarioResults() {
        return resultsRef.current;
      },
      reset() {
        samplesRef.current = [];
        commitSnapshotsRef.current = [];
        scenarioEventsRef.current = [];
        activeScenarioRef.current = null;
        resultsRef.current = [];
        scenarioStepsRef.current = {};
      },
    };

    window.__canvasProfilerQa = bridge;

    return () => {
      if (window.__canvasProfilerQa === bridge) {
        delete window.__canvasProfilerQa;
      }
    };
  }, []);

  if (!isCanvasProfilerQaEnabled()) {
    return <>{children}</>;
  }

  return (
    <React.Profiler id={id} onRender={onRender}>
      {children}
    </React.Profiler>
  );
}
