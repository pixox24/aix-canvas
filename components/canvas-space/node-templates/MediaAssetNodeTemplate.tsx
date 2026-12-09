"use client";

import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import CanvasNodeShell, {
  type CanvasNodeShellStatus,
} from "@/components/canvas-space/CanvasNodeShell";
import type { CanvasNodeTone } from "@/components/canvas-space/canvas-node-registry";
import { cn } from "@/lib/utils";

export type MediaAssetNodeTemplateProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  handles?: ReactNode;
  toolbar?: ReactNode;
  resizeControls?: ReactNode;
  preview?: ReactNode;
  metadata?: ReactNode;
  controls?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  status?: CanvasNodeShellStatus | null;
  className?: string;
  bodyClassName?: string;
  bodyTestId?: string;
  style?: CSSProperties;
  hideHeader?: boolean;
  borderless?: boolean;
  titlePlacement?: "inside" | "outside";
  titleOverlay?: ReactNode;
  topLeftOverlay?: ReactNode;
  topRightOverlay?: ReactNode;
  bodyOverlay?: ReactNode;
};

export function MediaAssetNodeTemplate({
  title,
  icon,
  tone,
  selected,
  handles,
  toolbar,
  resizeControls,
  preview,
  metadata,
  controls,
  children,
  footer,
  status,
  className,
  bodyClassName,
  bodyTestId,
  style,
  hideHeader,
  borderless,
  titlePlacement,
  titleOverlay,
  topLeftOverlay,
  topRightOverlay,
  bodyOverlay,
}: MediaAssetNodeTemplateProps) {
  return (
    <>
      {toolbar}
      <CanvasNodeShell
        title={title}
        icon={icon}
        tone={tone}
        selected={selected}
        handles={handles}
        resizeControls={resizeControls}
        footer={footer}
        status={status}
        style={style}
        hideHeader={hideHeader}
        borderless={borderless}
        titlePlacement={titlePlacement}
        titleOverlay={titleOverlay}
        topLeftOverlay={topLeftOverlay}
        topRightOverlay={topRightOverlay}
        bodyOverlay={bodyOverlay}
        bodyTestId={bodyTestId}
        bodyClassName={cn("flex min-h-0 flex-1 flex-col", bodyClassName)}
        className={className}
      >
        {children ?? (
          <>
            {preview}
            {metadata}
            {controls}
          </>
        )}
      </CanvasNodeShell>
    </>
  );
}
