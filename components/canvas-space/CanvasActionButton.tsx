"use client";

import type {
  ButtonHTMLAttributes,
  MouseEvent,
  PointerEvent,
  ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type CanvasActionTone = "default" | "danger" | "primary";

export function CanvasActionTooltip({
  label,
  description,
  shortcut,
  placement = "top",
  align = "center",
  size = "default",
}: {
  label: string;
  description?: string;
  shortcut?: string;
  placement?: "top" | "bottom";
  align?: "center" | "end";
  size?: "default" | "compact";
}) {
  return (
    <span
      role="tooltip"
      className={cn(
        "pointer-events-none absolute z-50 flex items-center whitespace-nowrap border border-white/10 bg-zinc-950/95 font-medium text-zinc-100 opacity-0 backdrop-blur transition duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100",
        align === "end"
          ? "right-0 translate-x-0"
          : "left-1/2 -translate-x-1/2",
        size === "compact"
          ? "rounded px-2 py-1 text-[10px]"
          : "rounded-md px-2.5 py-1.5 text-[11px]",
        placement === "bottom"
          ? "top-full mt-2 translate-y-1"
          : "bottom-full mb-2 -translate-y-1"
      )}
    >
      <span className="flex items-center gap-1.5 whitespace-nowrap">
        <span>{label}</span>
        {description ? (
          <span className="text-[10px] font-normal leading-none text-zinc-400">
            {description}
          </span>
        ) : null}
      </span>
      {shortcut ? (
        <kbd className="ml-2 shrink-0 rounded border border-white/10 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-zinc-300">
          {shortcut}
        </kbd>
      ) : null}
    </span>
  );
}

export function CanvasActionButton({
  label,
  description,
  shortcut,
  icon: Icon,
  children,
  className,
  tone = "default",
  disabled,
  onClick,
  onMouseDown,
  onMouseDownCapture,
  onPointerDown,
  onPointerDownCapture,
  ...buttonProps
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  label: string;
  description?: string;
  shortcut?: string;
  icon?: LucideIcon;
  children?: ReactNode;
  tone?: CanvasActionTone;
}) {
  const ariaLabel = shortcut ? `${label} (${shortcut})` : label;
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
        disabled={disabled}
        aria-label={ariaLabel}
        onPointerDownCapture={handlePointerDownCapture}
        onPointerDown={handlePointerDown}
        onMouseDownCapture={handleMouseDownCapture}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors",
          "hover:bg-zinc-800 hover:text-zinc-100",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(79,70,229,0.7)] focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
          "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-zinc-400",
          tone === "danger" && "hover:bg-red-500/10 hover:text-red-400",
          tone === "primary" &&
            "bg-[var(--canvas-accent)] text-white hover:bg-[var(--canvas-accent)]/90 hover:text-white",
          className
        )}
      >
        {children ?? (Icon ? <Icon size={14} /> : null)}
      </button>
      <CanvasActionTooltip
        label={label}
        description={description}
        shortcut={shortcut}
      />
    </span>
  );
}

export function CanvasActionDivider() {
  return <div className="mx-1 h-4 w-px bg-zinc-800" aria-hidden="true" />;
}
