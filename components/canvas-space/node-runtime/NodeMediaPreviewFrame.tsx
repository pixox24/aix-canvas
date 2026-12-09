"use client";

import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const NodeMediaPreviewFrame = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(function NodeMediaPreviewFrame({ children, className, ...props }, ref) {
  return (
    <div
      {...props}
      ref={ref}
      data-canvas-node-media-preview-frame=""
      className={cn(
        "relative flex min-h-0 flex-1 items-center justify-center overflow-hidden",
        className,
      )}
    >
      {children}
    </div>
  );
});
