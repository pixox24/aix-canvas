"use client";

import type {
  ButtonHTMLAttributes,
  MouseEvent,
  PointerEvent,
  ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import {
  CANVAS_CONTROL_SIZE_CLASSES,
  CANVAS_NODE_PILL_CLASSES,
  CANVAS_SURFACE_CLASSES,
} from "@/components/canvas-space/canvas-visual-tokens";
import { cn } from "@/lib/utils";

export type CanvasSelectButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  label: ReactNode;
  icon?: LucideIcon;
  iconClassName?: string;
  active?: boolean;
  ariaLabel?: string;
};

export function CanvasSelectButton({
  label,
  icon: Icon,
  iconClassName,
  active = false,
  ariaLabel,
  className,
  disabled,
  onClick,
  onMouseDown,
  onMouseDownCapture,
  onPointerDown,
  onPointerDownCapture,
  ...buttonProps
}: CanvasSelectButtonProps) {
  const resolvedAriaLabel =
    ariaLabel ?? (typeof label === "string" ? label : undefined);
  const stopCanvasEventPropagation = (
    event: MouseEvent<HTMLButtonElement> | PointerEvent<HTMLButtonElement>
  ) => {
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
  };
  const handlePointerDownCapture = (
    event: PointerEvent<HTMLButtonElement>
  ) => {
    stopCanvasEventPropagation(event);
    onPointerDownCapture?.(event);
  };
  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    stopCanvasEventPropagation(event);
    onPointerDown?.(event);
  };
  const handleMouseDownCapture = (event: MouseEvent<HTMLButtonElement>) => {
    stopCanvasEventPropagation(event);
    onMouseDownCapture?.(event);
  };
  const handleMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    stopCanvasEventPropagation(event);
    onMouseDown?.(event);
  };
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    stopCanvasEventPropagation(event);
    onClick?.(event);
  };

  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        {...buttonProps}
        aria-label={resolvedAriaLabel}
        aria-haspopup="menu"
        aria-expanded={active}
        disabled={disabled}
        onPointerDownCapture={handlePointerDownCapture}
        onPointerDown={handlePointerDown}
        onMouseDownCapture={handleMouseDownCapture}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        className={cn(
          "flex min-w-0 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors",
          CANVAS_CONTROL_SIZE_CLASSES.field,
          CANVAS_SURFACE_CLASSES.field,
          "hover:border-[var(--canvas-accent)]/60 hover:text-[var(--canvas-text-primary)]",
          active && CANVAS_NODE_PILL_CLASSES.active,
          disabled && "cursor-not-allowed opacity-60",
          className
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {Icon ? (
            <Icon
              size={12}
              className={cn("shrink-0 text-sky-300", iconClassName)}
            />
          ) : null}
          <span className="truncate">{label}</span>
        </span>
        <ChevronDown size={13} className="shrink-0 text-zinc-500" />
      </button>
    </span>
  );
}

export default CanvasSelectButton;
