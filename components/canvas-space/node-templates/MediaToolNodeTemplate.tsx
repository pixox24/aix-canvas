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

export type MediaToolNodeTemplateProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  badges?: readonly CanvasNodeShellBadge[];
  handles?: ReactNode;
  toolbar?: ReactNode;
  resizeControls?: ReactNode;
  preview?: ReactNode;
  tools?: ReactNode;
  controls?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  status?: CanvasNodeShellStatus | null;
  titleOverlay?: ReactNode;
  titlePlacement?: "inside" | "outside";
  hideHeader?: boolean;
  borderless?: boolean;
  topLeftOverlay?: ReactNode;
  topRightOverlay?: ReactNode;
  bodyOverlay?: ReactNode;
  style?: CSSProperties;
  bodyProps?: HTMLAttributes<HTMLDivElement>;
  className?: string;
  bodyClassName?: string;
  bodyTestId?: string;
  completionStatus?: string;
};

export function MediaToolNodeTemplate({
  title,
  icon,
  tone,
  selected,
  badges,
  handles,
  toolbar,
  resizeControls,
  preview,
  tools,
  controls,
  children,
  footer,
  status,
  titleOverlay,
  titlePlacement,
  hideHeader,
  borderless,
  topLeftOverlay,
  topRightOverlay,
  bodyOverlay,
  style,
  bodyProps,
  className,
  bodyClassName,
  bodyTestId,
  completionStatus,
}: MediaToolNodeTemplateProps) {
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
        topLeftOverlay={topLeftOverlay}
        topRightOverlay={topRightOverlay}
        bodyOverlay={bodyOverlay}
        style={style}
        bodyProps={bodyProps}
        bodyTestId={bodyTestId}
        bodyClassName={cn("flex min-h-0 flex-1 flex-col", bodyClassName)}
        className={className}
        completionStatus={completionStatus}
      >
        {children ?? (
          <>
            {preview || tools ? (
              <div className="flex min-h-0 flex-1 gap-3 overflow-hidden p-3">
                {preview ? (
                  <NodeTemplateSlot
                    slot="preview"
                    layout="fill"
                    className="flex-col gap-2"
                  >
                    {preview}
                  </NodeTemplateSlot>
                ) : null}
                {tools ? (
                  <NodeTemplateSlot slot="tools" layout="shrink">
                    {tools}
                  </NodeTemplateSlot>
                ) : null}
              </div>
            ) : null}
            {controls ? (
              <NodeTemplateSlot slot="controls">{controls}</NodeTemplateSlot>
            ) : null}
          </>
        )}
      </CanvasNodeShell>
    </>
  );
}
