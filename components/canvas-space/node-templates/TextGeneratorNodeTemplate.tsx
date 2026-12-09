"use client";

import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import CanvasNodeShell, {
  type CanvasNodeShellBadge,
  type CanvasNodeShellStatus,
} from "@/components/canvas-space/CanvasNodeShell";
import { NodeTemplateSlot } from "@/components/canvas-space/node-templates/NodeTemplateSlot";
import type { CanvasNodeTone } from "@/components/canvas-space/canvas-node-registry";
import { cn } from "@/lib/utils";

export type TextGeneratorNodeTemplateProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  badges?: readonly CanvasNodeShellBadge[];
  handles?: ReactNode;
  toolbar?: ReactNode;
  resizeControls?: ReactNode;
  input?: ReactNode;
  output?: ReactNode;
  controls?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  status?: CanvasNodeShellStatus | null;
  titleOverlay?: ReactNode;
  titlePlacement?: "inside" | "outside";
  hideHeader?: boolean;
  borderless?: boolean;
  style?: CSSProperties;
  bodyProps?: HTMLAttributes<HTMLDivElement>;
  className?: string;
  bodyClassName?: string;
  bodyTestId?: string;
};

export function TextGeneratorNodeTemplate({
  title,
  icon,
  tone,
  selected,
  badges,
  handles,
  toolbar,
  resizeControls,
  input,
  output,
  controls,
  children,
  footer,
  status,
  titleOverlay,
  titlePlacement,
  hideHeader,
  borderless,
  style,
  bodyProps,
  className,
  bodyClassName,
  bodyTestId,
}: TextGeneratorNodeTemplateProps) {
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
        style={style}
        bodyProps={bodyProps}
        bodyTestId={bodyTestId}
        bodyClassName={cn("flex min-h-0 flex-1 flex-col", bodyClassName)}
        className={className}
      >
        {children ?? (
          <>
            {output ? (
              <NodeTemplateSlot slot="output" layout="shrink">
                {output}
              </NodeTemplateSlot>
            ) : null}
            {input ? (
              <NodeTemplateSlot slot="input" layout="fill">
                {input}
              </NodeTemplateSlot>
            ) : null}
            {controls ? (
              <NodeTemplateSlot slot="controls" layout="shrink">
                {controls}
              </NodeTemplateSlot>
            ) : null}
          </>
        )}
      </CanvasNodeShell>
    </>
  );
}
