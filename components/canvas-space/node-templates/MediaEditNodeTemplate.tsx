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

export type MediaEditNodeTemplateProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  badges?: readonly CanvasNodeShellBadge[];
  handles?: ReactNode;
  toolbar?: ReactNode;
  resizeControls?: ReactNode;
  source?: ReactNode;
  preview?: ReactNode;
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

export function MediaEditNodeTemplate({
  title,
  icon,
  tone,
  selected,
  badges,
  handles,
  toolbar,
  resizeControls,
  source,
  preview,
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
}: MediaEditNodeTemplateProps) {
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
            {source ? (
              <NodeTemplateSlot slot="source" layout="shrink">
                {source}
              </NodeTemplateSlot>
            ) : null}
            {preview ? (
              <NodeTemplateSlot slot="preview" layout="fill">
                {preview}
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
