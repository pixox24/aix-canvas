"use client";

import type { ReactNode } from "react";
import { NodeToolbar, Position } from "@xyflow/react";
import { cn } from "@/lib/utils";

export function NodeFloatingToolbar({
  children,
  isVisible,
  className,
  contentClassName,
  offset = 12,
}: {
  children: ReactNode;
  isVisible: boolean;
  className?: string;
  contentClassName?: string;
  offset?: number;
}) {
  return (
    <NodeToolbar
      isVisible={isVisible}
      position={Position.Top}
      offset={offset}
      className={cn("flex", className)}
    >
      <div
        className={cn(
          "pointer-events-auto flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#1a1a1c] p-1 backdrop-blur-md",
          contentClassName
        )}
      >
        {children}
      </div>
    </NodeToolbar>
  );
}
