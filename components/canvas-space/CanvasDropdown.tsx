"use client";

import type { ReactNode } from "react";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import { CANVAS_SURFACE_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import { cn } from "@/lib/utils";

export function CanvasDropdown({
  children,
  className,
  contentClassName,
}: {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      data-canvas-dropdown=""
      className={cn(
        "rounded-lg p-1.5",
        CANVAS_SURFACE_CLASSES.menu,
        CANVAS_NODE_RADIUS_CLASSES.inner,
        className
      )}
    >
      <div
        data-canvas-dropdown-content=""
        className={cn(
          "scrollbar-subtle flex max-h-[220px] flex-col overflow-y-auto nowheel",
          contentClassName
        )}
      >
        {children}
      </div>
    </div>
  );
}

export default CanvasDropdown;
