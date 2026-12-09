"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import CanvasNodeShell, {
  type CanvasNodeShellBadge,
  type CanvasNodeShellStatus,
} from "@/components/canvas-space/CanvasNodeShell";
import { NodeTemplateSlot } from "@/components/canvas-space/node-templates/NodeTemplateSlot";
import type { CanvasNodeTone } from "@/components/canvas-space/canvas-node-registry";
import { cn } from "@/lib/utils";

export type ReverseMediaNodeTemplateProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  badges?: readonly CanvasNodeShellBadge[];
  handles?: ReactNode;
  toolbar?: ReactNode;
  resizeControls?: ReactNode;
  inputPreview?: ReactNode;
  output?: ReactNode;
  controls?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  status?: CanvasNodeShellStatus | null;
  titleOverlay?: ReactNode;
  titlePlacement?: "inside" | "outside";
  hideHeader?: boolean;
  borderless?: boolean;
  className?: string;
  bodyClassName?: string;
  bodyTestId?: string;
};

export function ReverseMediaNodeTemplate({
  title,
  icon,
  tone,
  selected,
  badges,
  handles,
  toolbar,
  resizeControls,
  inputPreview,
  output,
  controls,
  children,
  footer,
  status,
  titleOverlay,
  titlePlacement,
  hideHeader,
  borderless,
  className,
  bodyClassName,
  bodyTestId,
}: ReverseMediaNodeTemplateProps) {
  return (
    <>
      {toolbar}
      <CanvasNodeShell
        title={title}
        icon={icon}
        tone={tone}
        selected={selected}
        badges={badges}
        handles={handles}
        resizeControls={resizeControls}
        footer={footer}
        status={status}
        titleOverlay={titleOverlay}
        titlePlacement={titlePlacement}
        hideHeader={hideHeader}
        borderless={borderless}
        bodyTestId={bodyTestId}
        bodyClassName={cn("flex min-h-0 flex-1 flex-col", bodyClassName)}
        className={className}
      >
        {children ?? (
          <>
            {inputPreview ? (
              <NodeTemplateSlot slot="input-preview" layout="shrink">
                {inputPreview}
              </NodeTemplateSlot>
            ) : null}
            {controls || output ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
                {controls ? (
                  <NodeTemplateSlot slot="controls" layout="shrink">
                    {controls}
                  </NodeTemplateSlot>
                ) : null}
                {output ? (
                  <NodeTemplateSlot slot="output" layout="fill">
                    {output}
                  </NodeTemplateSlot>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </CanvasNodeShell>
    </>
  );
}
