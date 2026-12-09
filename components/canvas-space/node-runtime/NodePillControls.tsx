"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  MouseEvent,
  PointerEvent,
  ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import CanvasSelectButton, {
  type CanvasSelectButtonProps,
} from "@/components/canvas-space/CanvasSelectButton";
import { CANVAS_NODE_PILL_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import { NodeRunButton } from "@/components/canvas-space/node-runtime/NodeRunButton";
import { cn } from "@/lib/utils";

export function NodePillControlGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-canvas-node-pill-control-group=""
      className={cn(CANVAS_NODE_PILL_CLASSES.group, className)}
    >
      {children}
    </div>
  );
}

export function NodePillSelect({
  className,
  ...props
}: CanvasSelectButtonProps) {
  return (
    <CanvasSelectButton
      {...props}
      data-canvas-node-pill-select=""
      className={cn(CANVAS_NODE_PILL_CLASSES.select, className)}
    />
  );
}

type PillControlEvent = MouseEvent<HTMLElement> | PointerEvent<HTMLElement>;

function stopCanvasEventPropagation(event: PillControlEvent) {
  event.stopPropagation();
  event.nativeEvent.stopImmediatePropagation();
}

export function NodePillIconButton({
  icon: Icon,
  iconSize = 14,
  ariaLabel,
  active,
  className,
  onClick,
  onMouseDown,
  onMouseDownCapture,
  onPointerDown,
  onPointerDownCapture,
  ...buttonProps
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: LucideIcon;
  iconSize?: number;
  ariaLabel: string;
  active?: boolean;
}) {
  return (
    <button
      {...buttonProps}
      type="button"
      data-canvas-node-pill-icon-button=""
      aria-label={ariaLabel}
      className={cn(
        CANVAS_NODE_PILL_CLASSES.iconButton,
        active && "text-zinc-100",
        className
      )}
      onPointerDownCapture={(event) => {
        stopCanvasEventPropagation(event);
        onPointerDownCapture?.(event);
      }}
      onPointerDown={(event) => {
        stopCanvasEventPropagation(event);
        onPointerDown?.(event);
      }}
      onMouseDownCapture={(event) => {
        stopCanvasEventPropagation(event);
        onMouseDownCapture?.(event);
      }}
      onMouseDown={(event) => {
        stopCanvasEventPropagation(event);
        onMouseDown?.(event);
      }}
      onClick={(event) => {
        stopCanvasEventPropagation(event);
        onClick?.(event);
      }}
    >
      <Icon size={iconSize} />
    </button>
  );
}

export function NodePillInput({
  active,
  invalid,
  className,
  onClick,
  onMouseDown,
  onMouseDownCapture,
  onPointerDown,
  onPointerDownCapture,
  onWheelCapture,
  ...inputProps
}: InputHTMLAttributes<HTMLInputElement> & {
  active?: boolean;
  invalid?: boolean;
}) {
  return (
    <input
      {...inputProps}
      data-canvas-node-pill-input=""
      className={cn(
        CANVAS_NODE_PILL_CLASSES.input,
        active &&
          !invalid &&
          "bg-[#2e2e2e] text-zinc-100 ring-1 ring-inset ring-[var(--canvas-accent)]/70",
        invalid &&
          "bg-[#32261f] text-amber-100 ring-1 ring-inset ring-amber-400/70",
        className,
      )}
      onPointerDownCapture={(event) => {
        stopCanvasEventPropagation(event);
        onPointerDownCapture?.(event);
      }}
      onPointerDown={(event) => {
        stopCanvasEventPropagation(event);
        onPointerDown?.(event);
      }}
      onMouseDownCapture={(event) => {
        stopCanvasEventPropagation(event);
        onMouseDownCapture?.(event);
      }}
      onMouseDown={(event) => {
        stopCanvasEventPropagation(event);
        onMouseDown?.(event);
      }}
      onClick={(event) => {
        stopCanvasEventPropagation(event);
        onClick?.(event);
      }}
      onWheelCapture={(event) => {
        event.stopPropagation();
        onWheelCapture?.(event);
      }}
    />
  );
}

export function NodePillRange({
  label,
  className,
  inputClassName,
  onClick,
  onMouseDown,
  onMouseDownCapture,
  onPointerDown,
  onPointerDownCapture,
  onWheelCapture,
  ...inputProps
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  inputClassName?: string;
}) {
  return (
    <div
      data-canvas-node-pill-range=""
      className={cn(
        CANVAS_NODE_PILL_CLASSES.surface,
        "gap-3 px-4 hover:bg-[#2e2e2e] focus-within:bg-[#2e2e2e] focus-within:ring-2 focus-within:ring-[var(--canvas-accent)]/70",
        inputProps.disabled && "cursor-not-allowed opacity-40",
        className,
      )}
      onPointerDownCapture={stopCanvasEventPropagation}
      onPointerDown={stopCanvasEventPropagation}
      onMouseDownCapture={stopCanvasEventPropagation}
      onMouseDown={stopCanvasEventPropagation}
      onClick={stopCanvasEventPropagation}
    >
      {label ? (
        <span className="shrink-0 text-[11px] font-medium text-zinc-400">
          {label}
        </span>
      ) : null}
      <input
        {...inputProps}
        data-canvas-node-pill-range-input=""
        type="range"
        className={cn(
          "nodrag nopan nowheel min-w-0 flex-1 bg-transparent outline-none",
          inputClassName,
        )}
        onPointerDownCapture={(event) => {
          stopCanvasEventPropagation(event);
          onPointerDownCapture?.(event);
        }}
        onPointerDown={(event) => {
          stopCanvasEventPropagation(event);
          onPointerDown?.(event);
        }}
        onMouseDownCapture={(event) => {
          stopCanvasEventPropagation(event);
          onMouseDownCapture?.(event);
        }}
        onMouseDown={(event) => {
          stopCanvasEventPropagation(event);
          onMouseDown?.(event);
        }}
        onClick={(event) => {
          stopCanvasEventPropagation(event);
          onClick?.(event);
        }}
        onWheelCapture={(event) => {
          event.stopPropagation();
          onWheelCapture?.(event);
        }}
      />
    </div>
  );
}

export function NodePillStepper({
  valueLabel,
  decrementLabel,
  incrementLabel,
  canDecrement,
  canIncrement,
  onDecrement,
  onIncrement,
  tooltip,
  className,
}: {
  valueLabel: ReactNode;
  decrementLabel: string;
  incrementLabel: string;
  canDecrement: boolean;
  canIncrement: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
  tooltip?: string;
  className?: string;
}) {
  return (
    <div className="relative group">
      <div
        data-canvas-node-pill-stepper=""
        className={cn(
          CANVAS_NODE_PILL_CLASSES.surface,
          "overflow-hidden",
          className
        )}
      >
        <button
          aria-label={decrementLabel}
          className={cn(CANVAS_NODE_PILL_CLASSES.stepperButton, "text-zinc-500")}
          onPointerDownCapture={stopCanvasEventPropagation}
          onPointerDown={stopCanvasEventPropagation}
          onMouseDownCapture={stopCanvasEventPropagation}
          onMouseDown={stopCanvasEventPropagation}
          onClick={(event) => {
            stopCanvasEventPropagation(event);
            onDecrement();
          }}
          disabled={!canDecrement}
          type="button"
        >
          -
        </button>
        <span className={CANVAS_NODE_PILL_CLASSES.stepperValue}>
          {valueLabel}
        </span>
        <button
          aria-label={incrementLabel}
          className={cn(CANVAS_NODE_PILL_CLASSES.stepperButton, "text-zinc-300")}
          onPointerDownCapture={stopCanvasEventPropagation}
          onPointerDown={stopCanvasEventPropagation}
          onMouseDownCapture={stopCanvasEventPropagation}
          onMouseDown={stopCanvasEventPropagation}
          onClick={(event) => {
            stopCanvasEventPropagation(event);
            onIncrement();
          }}
          disabled={!canIncrement}
          type="button"
        >
          +
        </button>
      </div>
      {tooltip ? (
        <div className="pointer-events-none absolute left-0 top-[calc(100%+8px)] z-[120] whitespace-nowrap rounded border border-zinc-700/50 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 opacity-0 transition-opacity group-hover:opacity-100">
          {tooltip}
        </div>
      ) : null}
    </div>
  );
}

export function NodePillRunButton({
  className,
  ...props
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
  return (
    <span
      data-canvas-node-pill-run-button=""
      onPointerDownCapture={stopCanvasEventPropagation}
      onPointerDown={stopCanvasEventPropagation}
      onMouseDownCapture={stopCanvasEventPropagation}
      onMouseDown={stopCanvasEventPropagation}
      onClick={stopCanvasEventPropagation}
    >
      <NodeRunButton
        {...props}
        className={cn(CANVAS_NODE_PILL_CLASSES.runButton, className)}
      />
    </span>
  );
}
