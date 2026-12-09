"use client";

import { Loader, Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";

export function NodeRunButton({
  isRunning,
  canRun,
  disabledReason,
  onRun,
  onCancel,
  label = "运行",
  runningLabel = "运行中",
  cancelLabel = "停止",
  cancelTitle = "点击停止当前运行",
  title,
  disabled,
  ariaDisabled,
  iconSize = 15,
  iconPosition = "trailing",
  iconClassName,
  className,
}: {
  isRunning: boolean;
  canRun: boolean;
  disabledReason: string | null;
  onRun: () => void;
  onCancel?: () => void;
  label?: string;
  runningLabel?: string;
  cancelLabel?: string;
  cancelTitle?: string;
  title?: string;
  disabled?: boolean;
  ariaDisabled?: boolean;
  iconSize?: number;
  iconPosition?: "leading" | "trailing";
  iconClassName?: string;
  className?: string;
}) {
  const canCancelRunning = isRunning && typeof onCancel === "function";
  const isDisabled = canCancelRunning ? false : disabled ?? !canRun;
  const renderedLabel = canCancelRunning
    ? cancelLabel
    : isRunning
      ? runningLabel ?? label
      : label;
  const renderedIconClassName =
    iconPosition === "trailing"
      ? cn("order-last ml-1.5", iconClassName)
      : cn("mr-1.5", iconClassName);

  return (
    <button
      className={cn(
        "canvas-node-run-button nodrag nopan flex h-9 min-w-[96px] items-center justify-center rounded-full px-4 text-xs font-semibold tracking-wide transition-colors",
        canCancelRunning
          ? "cursor-pointer border border-rose-500/45 bg-rose-500/15 text-rose-200 hover:border-rose-400/65 hover:bg-rose-500/25"
          : isRunning
            ? "cursor-not-allowed border border-white/[0.08] bg-zinc-800 text-zinc-300"
            : canRun
              ? "cursor-pointer bg-[#4f46e5] text-white shadow-sm shadow-indigo-950/50 hover:bg-[#4338ca]"
              : "cursor-not-allowed border border-white/[0.07] bg-zinc-800/80 text-zinc-500",
        className
      )}
      onClick={canCancelRunning ? onCancel : onRun}
      disabled={isDisabled}
      aria-disabled={canCancelRunning ? undefined : ariaDisabled ?? undefined}
      title={canCancelRunning ? cancelTitle : disabledReason ?? title ?? undefined}
      type="button"
    >
      {canCancelRunning ? (
        <Square
          size={Math.max(11, iconSize - 3)}
          fill="currentColor"
          className={renderedIconClassName}
        />
      ) : isRunning ? (
        <Loader
          size={iconSize}
          className={cn(renderedIconClassName, "animate-spin")}
        />
      ) : (
        <Play
          size={iconSize}
          fill="currentColor"
          className={renderedIconClassName}
        />
      )}
      {renderedLabel}
    </button>
  );
}
