"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const CANVAS_NODE_TEMPLATE_SLOT_LAYOUT_CLASSES = {
  default: "",
  shrink: "shrink-0",
  fill: "flex min-h-0 flex-1",
} as const;

export type CanvasNodeTemplateSlotLayout =
  keyof typeof CANVAS_NODE_TEMPLATE_SLOT_LAYOUT_CLASSES;

export function NodeTemplateSlot({
  slot,
  children,
  layout = "default",
  className,
}: {
  slot: string;
  children: ReactNode;
  layout?: CanvasNodeTemplateSlotLayout;
  className?: string;
}) {
  return (
    <div
      data-canvas-node-template-slot={slot}
      className={cn(CANVAS_NODE_TEMPLATE_SLOT_LAYOUT_CLASSES[layout], className)}
    >
      {children}
    </div>
  );
}
