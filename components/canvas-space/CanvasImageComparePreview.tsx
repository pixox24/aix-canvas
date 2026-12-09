"use client";

import { useCallback, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import OptimizedImage from "@/components/shared/OptimizedImage";

export const CANVAS_ALPHA_CHECKERBOARD_STYLE: CSSProperties = {
  backgroundColor: "#17171a",
  backgroundImage:
    "linear-gradient(45deg, #25252b 25%, transparent 25%), linear-gradient(-45deg, #25252b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #25252b 75%), linear-gradient(-45deg, transparent 75%, #25252b 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
};

type CanvasImageComparePreviewProps = {
  beforeImage: string;
  afterImage: string;
  splitPosition: number;
  onSplitPositionChange: (position: number) => void;
  beforeLabel?: string;
  afterLabel?: string;
  afterCheckerboard?: boolean;
};

function clampSplitPosition(value: number) {
  return Math.max(0, Math.min(100, value));
}

export default function CanvasImageComparePreview({
  beforeImage,
  afterImage,
  splitPosition,
  onSplitPositionChange,
  beforeLabel = "原图",
  afterLabel = "结果",
  afterCheckerboard = false,
}: CanvasImageComparePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingPointerId, setDraggingPointerId] = useState<number | null>(
    null
  );

  const updateSplitFromClientX = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;

      const nextPosition = ((clientX - rect.left) / rect.width) * 100;
      onSplitPositionChange(clampSplitPosition(nextPosition));
    },
    [onSplitPositionChange]
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingPointerId(event.pointerId);
    updateSplitFromClientX(event.clientX);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();
    updateSplitFromClientX(event.clientX);
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingPointerId(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let nextPosition: number | null = null;

    switch (event.key) {
      case "ArrowLeft":
        nextPosition = splitPosition - 5;
        break;
      case "ArrowRight":
        nextPosition = splitPosition + 5;
        break;
      case "Home":
        nextPosition = 0;
        break;
      case "End":
        nextPosition = 100;
        break;
      default:
        return;
    }

    event.stopPropagation();
    event.preventDefault();
    onSplitPositionChange(clampSplitPosition(nextPosition));
  };

  const clampedSplitPosition = clampSplitPosition(splitPosition);
  const afterClip = `inset(0 0 0 ${clampedSplitPosition}%)`;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden"
    >
      <OptimizedImage
        src={beforeImage}
        alt={beforeLabel}
        draggable={false}
        className={cn(
          "absolute inset-0 h-full w-full object-contain nodrag pointer-events-none",
          CANVAS_NODE_RADIUS_CLASSES.inner
        )}
      />
      {afterCheckerboard ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0",
            CANVAS_NODE_RADIUS_CLASSES.inner
          )}
          style={{
            ...CANVAS_ALPHA_CHECKERBOARD_STYLE,
            clipPath: afterClip,
          }}
        />
      ) : null}
      <OptimizedImage
        src={afterImage}
        alt={afterLabel}
        draggable={false}
        className={cn(
          "absolute inset-0 h-full w-full object-contain nodrag pointer-events-none",
          CANVAS_NODE_RADIUS_CLASSES.inner
        )}
        style={{ clipPath: afterClip }}
      />

      <span className="pointer-events-none absolute bottom-2 left-2 z-10 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-zinc-100 backdrop-blur-sm">
        {afterLabel}
      </span>

      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-white/55 shadow-[0_0_8px_rgba(0,0,0,0.45)]"
        style={{ left: `${clampedSplitPosition}%` }}
        aria-hidden="true"
      />
      <div
        role="slider"
        tabIndex={0}
        aria-label="拖动滑杆对比原图与处理结果"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(splitPosition)}
        className="nodrag nopan absolute inset-y-0 z-10 flex w-8 -translate-x-1/2 cursor-ew-resize items-center justify-center focus-visible:outline-none"
        style={{
          left: `${clampedSplitPosition}%`,
          touchAction: "none",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
      >
        <div
          className={cn(
            "flex h-6 w-3.5 items-center justify-center rounded-full border border-white/40 bg-zinc-900/80 text-zinc-100 shadow-md backdrop-blur-xl transition-transform",
            draggingPointerId !== null && "scale-110"
          )}
        >
          <svg
            aria-hidden="true"
            className="h-2.5 w-2.5 opacity-85"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M6 4v8" />
            <path d="M10 4v8" />
          </svg>
        </div>
      </div>
    </div>
  );
}
