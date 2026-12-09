import type { ReactNode } from "react";
import type { CanvasNodeShellStatus } from "@/components/canvas-space/CanvasNodeShell";
import type { CanvasRunStatus } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { cn } from "@/lib/utils";

export function NodeEmptyState({ label }: { label: ReactNode }) {
  return (
    <div className="text-xs font-medium text-[#4f4f4f]" data-canvas-node-empty-state="">
      {label}
    </div>
  );
}

export function NodeLoadingState({ label }: { label: ReactNode }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-t-[26px] bg-[#0f0f0f]"
      data-canvas-node-loading-state=""
    >
      {label}
    </div>
  );
}

export function NodeErrorState({
  message,
  className,
}: {
  message: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-100",
        className
      )}
      data-canvas-node-error-state=""
    >
      {message}
    </div>
  );
}

export function buildNodeStatus(input: {
  runStatus: CanvasRunStatus;
  errorMessage?: string | null;
}): CanvasNodeShellStatus | null {
  if (input.runStatus === "partial_success") {
    return {
      id: `partial_success:${input.errorMessage ?? ""}`,
      message: input.errorMessage
        ? `Partial success: ${input.errorMessage}`
        : "Partial success",
      tone: "warning",
      autoDismissMs: 5000,
    };
  }

  if (input.errorMessage) {
    return {
      id: `error:${input.errorMessage}`,
      message: input.errorMessage,
      tone: "warning",
    };
  }

  return null;
}
