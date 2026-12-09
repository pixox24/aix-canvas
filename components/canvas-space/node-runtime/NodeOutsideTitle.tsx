"use client";

import type { HTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { NodeEditableTitle } from "@/components/canvas-space/node-runtime/NodeEditableTitle";
import type { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { cn } from "@/lib/utils";

export type CanvasNodeTitleState = ReturnType<typeof useCanvasNodeTitle>;

export function NodeOutsideTitle({
  titleState,
  icon: Icon,
  iconSize = 16,
  className,
  iconClassName,
  titleClassName,
  inputClassName,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  titleState: CanvasNodeTitleState;
  icon: LucideIcon;
  iconSize?: number;
  iconClassName?: string;
  titleClassName?: string;
  inputClassName?: string;
}) {
  return (
    <div
      {...props}
      data-canvas-node-outside-title=""
      className={cn(
        "pointer-events-none absolute -top-8 left-7 z-30 flex max-w-[calc(100%-56px)] select-none items-center gap-2",
        className,
      )}
    >
      <Icon
        size={iconSize}
        className={cn("shrink-0 text-zinc-100", iconClassName)}
      />
      <NodeEditableTitle
        titleState={titleState}
        className={cn(
          "pointer-events-auto max-w-[260px] text-[15px] font-semibold text-zinc-100",
          titleClassName,
        )}
        inputClassName={cn(
          "pointer-events-auto max-w-[260px] rounded-md border border-[#3a3a3a] bg-[#181818] px-2 py-1 text-sm font-semibold text-zinc-100 outline-none",
          inputClassName,
        )}
      />
    </div>
  );
}
