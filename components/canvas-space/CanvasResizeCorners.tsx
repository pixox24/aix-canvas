"use client";

import {
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useViewport } from "@xyflow/react";
import { cn } from "@/lib/utils";
import {
  CANVAS_RESIZE_CORNER_ARC_PATH,
  getCanvasResizeCornerStyle,
  type CanvasResizeCornerVariant,
} from "@/components/canvas-space/canvas-resize-tokens";
import type { CanvasResizeCorner } from "@/lib/canvas-space/node-resize";

const CORNERS: Array<{
  corner: CanvasResizeCorner;
  className: string;
  cursorClassName: string;
}> = [
  {
    corner: "top-left",
    className: "canvas-resize-corner-top-left",
    cursorClassName: "cursor-nwse-resize",
  },
  {
    corner: "top-right",
    className: "canvas-resize-corner-top-right",
    cursorClassName: "cursor-nesw-resize",
  },
  {
    corner: "bottom-left",
    className: "canvas-resize-corner-bottom-left",
    cursorClassName: "cursor-nesw-resize",
  },
  {
    corner: "bottom-right",
    className: "canvas-resize-corner-bottom-right",
    cursorClassName: "cursor-nwse-resize",
  },
];

type CanvasResizeCornersProps = {
  variant?: CanvasResizeCornerVariant;
  visible: boolean;
  onResizeStart: (
    corner: CanvasResizeCorner,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => void;
  className?: string;
  testIdPrefix?: string;
};

export default function CanvasResizeCorners({
  variant = "group",
  visible,
  onResizeStart,
  className,
  testIdPrefix,
}: CanvasResizeCornersProps) {
  const { zoom } = useViewport();
  const [activeCorner, setActiveCorner] = useState<CanvasResizeCorner | null>(
    null
  );
  const resizeCornerStyle = useMemo(
    () => getCanvasResizeCornerStyle(variant, zoom),
    [variant, zoom]
  );

  return (
    <div
      aria-hidden={!visible}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-visible z-20",
        `canvas-resize-corners-${variant}`,
        className
      )}
      style={resizeCornerStyle}
    >
      {CORNERS.map(({ corner, className: positionClassName, cursorClassName }) => (
        <button
          key={corner}
          type="button"
          tabIndex={visible ? 0 : -1}
          aria-label={`Resize ${corner.replace("-", " ")}`}
          data-testid={
            testIdPrefix ? `${testIdPrefix}-${corner}` : undefined
          }
          onPointerDown={(event) => {
            if (!visible || event.button !== 0) {
              return;
            }

            event.preventDefault();
            event.stopPropagation();

            setActiveCorner(corner);
            onResizeStart(corner, event);
          }}
          onPointerUp={() => setActiveCorner(null)}
          onPointerCancel={() => setActiveCorner(null)}
          onLostPointerCapture={() => setActiveCorner(null)}
          className={cn(
            "canvas-resize-corner absolute flex items-center justify-center",
            positionClassName,
            cursorClassName,
            visible ? "canvas-resize-corner-enabled" : "pointer-events-none",
            activeCorner === corner && "canvas-resize-corner-active"
          )}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 30 30"
            className="canvas-resize-corner-mark"
          >
            <path
              d={CANVAS_RESIZE_CORNER_ARC_PATH}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}
