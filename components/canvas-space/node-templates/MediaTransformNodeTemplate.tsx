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

export type MediaTransformNodeTemplateProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  badges?: readonly CanvasNodeShellBadge[];
  handles?: ReactNode;
  toolbar?: ReactNode;
  resizeControls?: ReactNode;
  input?: ReactNode;
  preview?: ReactNode;
  controls?: ReactNode;
  controlsPlacement?: "body" | "footer";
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
};

export function MediaTransformNodeTemplate({
  title,
  icon,
  tone,
  selected,
  badges,
  handles,
  toolbar,
  resizeControls,
  input,
  preview,
  controls,
  controlsPlacement = "body",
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
}: MediaTransformNodeTemplateProps) {
  const footerContent =
    controlsPlacement === "footer" && controls ? controls : footer;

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
        footer={footerContent}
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
      >
        {children ?? (
          <>
            {input ? (
              <NodeTemplateSlot slot="input">{input}</NodeTemplateSlot>
            ) : null}
            {preview ? (
              <NodeTemplateSlot slot="preview" className="contents">
                {preview}
              </NodeTemplateSlot>
            ) : null}
            {controls && controlsPlacement === "body" ? (
              <NodeTemplateSlot slot="controls" className="contents">
                {controls}
              </NodeTemplateSlot>
            ) : null}
          </>
        )}
      </CanvasNodeShell>
    </>
  );
}
