"use client";

import { useState, type MouseEvent, type PointerEvent } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function CanvasInlineCopyButton({
  value,
  label = "Copy prompt",
  shortcut = "Shift+C",
  successMessage = "Copied to clipboard",
  className,
  buttonClassName,
}: {
  value: string;
  label?: string;
  shortcut?: string;
  successMessage?: string;
  className?: string;
  buttonClassName?: string;
}) {
  const [copied, setCopied] = useState(false);
  const canCopy = value.trim().length > 0;

  if (!canCopy) {
    return null;
  }

  const stopCanvasEventPropagation = (
    event: MouseEvent<HTMLButtonElement> | PointerEvent<HTMLButtonElement>
  ) => {
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
  };

  const handleCopy = async (event: MouseEvent<HTMLButtonElement>) => {
    stopCanvasEventPropagation(event);
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(successMessage);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const ariaLabel = shortcut ? `${label} (${shortcut})` : label;

  return (
    <span
      className={cn(
        "group/copy absolute bottom-2 right-2 z-20 inline-flex opacity-0 transition-opacity duration-500",
        "group-hover/prompt:opacity-100 group-focus-within/prompt:opacity-100",
        "focus-within:opacity-100",
        className
      )}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        onPointerDown={stopCanvasEventPropagation}
        onMouseDown={stopCanvasEventPropagation}
        onClick={handleCopy}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950/90 text-zinc-400 backdrop-blur transition-colors",
          "hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(79,70,229,0.7)] focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
          buttonClassName
        )}
      >
        {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 mb-2 flex translate-y-1 items-center whitespace-nowrap rounded-md border border-white/10 bg-zinc-950/95 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 opacity-0 backdrop-blur transition duration-150 group-hover/copy:translate-y-0 group-hover/copy:opacity-100 group-focus-within/copy:translate-y-0 group-focus-within/copy:opacity-100"
      >
        <span>{label}</span>
        {shortcut ? (
          <kbd className="ml-2 rounded border border-white/10 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-zinc-300">
            {shortcut}
          </kbd>
        ) : null}
      </span>
    </span>
  );
}
