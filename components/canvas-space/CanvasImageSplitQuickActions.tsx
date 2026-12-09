"use client";

import type { SyntheticEvent } from "react";
import {
  IMAGE_SPLIT_GRIDS,
  type ImageSplitGrid,
  type ImageSplitRect,
} from "@/lib/canvas-space/image-split";
import { cn } from "@/lib/utils";

type CanvasImageSplitQuickActionsProps = {
  visible: boolean;
  isSplitOpen: boolean;
  grid: ImageSplitGrid;
  isCreating: boolean;
  visibleImageRect: ImageSplitRect | null;
  onToggleSplit: () => void;
  onGridChange: (grid: ImageSplitGrid) => void;
  onCreateSplitNodes: () => void;
};

const IMAGE_SPLIT_MATRIX_SIZE = 6;
const IMAGE_SPLIT_PRESET_LAYOUT: Record<
  ImageSplitGrid,
  { buttonClassName: string; labelClassName: string }
> = {
  2: { buttonClassName: "left-[27px]", labelClassName: "left-[3px]" },
  3: { buttonClassName: "left-[59px]", labelClassName: "left-[2px]" },
  4: { buttonClassName: "left-[91px]", labelClassName: "left-[2px]" },
  5: { buttonClassName: "left-[123px]", labelClassName: "left-[3px]" },
  6: { buttonClassName: "left-[155px]", labelClassName: "left-[3px]" },
};
const IMAGE_SPLIT_ENTRY_DOTS = [
  { className: "left-[8px] top-[8px] size-[3px] rounded-[0.6px]" },
  { className: "left-[15px] top-[8px] size-[3px] rounded-[0.621px]" },
  { className: "left-[22px] top-[8px] size-[3px] rounded-[0.642px]" },
  { className: "left-[8px] top-[15px] size-[3.105px] rounded-[0.621px]" },
  { className: "left-[15px] top-[15px] size-[3px] rounded-[0.621px]" },
  { className: "left-[22px] top-[15px] size-[3px] rounded-[0.642px]" },
  { className: "left-[8px] top-[22px] size-[3px] rounded-[0.6px]" },
  { className: "left-[15px] top-[22px] size-[3px] rounded-[0.642px]" },
  { className: "left-[22px] top-[22px] size-[3px] rounded-[0.642px]" },
];

function stopCanvasEventPropagation(event: SyntheticEvent<HTMLElement>) {
  event.stopPropagation();
}

function isImageSplitCellActive({
  row,
  column,
  grid,
}: {
  row: number;
  column: number;
  grid: ImageSplitGrid;
}) {
  return row < grid && column < grid;
}

function readMatrixGrid(row: number, column: number): ImageSplitGrid {
  const grid = Math.max(row, column) + 1;
  return grid < 2 ? 2 : (grid as ImageSplitGrid);
}

function CanvasImageSplitEntryIcon() {
  return (
    <span aria-hidden="true" className="relative size-[32px]">
      {IMAGE_SPLIT_ENTRY_DOTS.map((dot, index) => (
        <span
          key={index}
          className={cn("absolute bg-[#d9d9d9]", dot.className)}
        />
      ))}
    </span>
  );
}

export function CanvasImageSplitPreviewOverlay({
  grid,
  visibleImageRect,
}: {
  grid: ImageSplitGrid;
  visibleImageRect: ImageSplitRect | null;
}) {
  if (!visibleImageRect) {
    return null;
  }

  const lineIndexes = Array.from({ length: grid - 1 }, (_, index) => index + 1);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-30"
      style={{
        left: visibleImageRect.x,
        top: visibleImageRect.y,
        width: visibleImageRect.width,
        height: visibleImageRect.height,
      }}
    >
      {lineIndexes.map((index) => (
        <div
          key={`v-${index}`}
          className="absolute top-0 h-full w-px bg-white/75 shadow-[0_0_0_1px_rgba(0,0,0,0.22)]"
          style={{ left: `${(index / grid) * 100}%` }}
        />
      ))}
      {lineIndexes.map((index) => (
        <div
          key={`h-${index}`}
          className="absolute left-0 h-px w-full bg-white/75 shadow-[0_0_0_1px_rgba(0,0,0,0.22)]"
          style={{ top: `${(index / grid) * 100}%` }}
        />
      ))}
    </div>
  );
}

export function CanvasImageSplitQuickActions({
  visible,
  isSplitOpen,
  grid,
  isCreating,
  visibleImageRect,
  onToggleSplit,
  onGridChange,
  onCreateSplitNodes,
}: CanvasImageSplitQuickActionsProps) {
  if (!visible) {
    return null;
  }

  return (
    <>
      <div
        className="nodrag nopan absolute right-[calc(100%+16px)] top-6 z-40"
        onPointerDownCapture={stopCanvasEventPropagation}
        onMouseDownCapture={stopCanvasEventPropagation}
        onClick={stopCanvasEventPropagation}
      >
        <button
          type="button"
          aria-label="切分图片"
          title="切分图片"
          aria-pressed={isSplitOpen}
          onClick={(event) => {
            event.stopPropagation();
            onToggleSplit();
          }}
          className="flex size-[32px] items-center justify-center rounded-[8.727px] bg-white/[0.15] text-[#d9d9d9] transition hover:bg-white/20"
        >
          <CanvasImageSplitEntryIcon />
        </button>
      </div>

      {isSplitOpen ? (
        <div
          className="nodrag nopan absolute right-[calc(100%+59px)] top-6 z-40 h-[264px] w-[200px] rounded-[12px] bg-[#1f1f1f] text-[#d4d4d8]"
          onPointerDownCapture={stopCanvasEventPropagation}
          onMouseDownCapture={stopCanvasEventPropagation}
          onClick={stopCanvasEventPropagation}
        >
          <div className="absolute left-[11px] top-[11px] h-[14px] w-[179px]">
            <span className="absolute left-px top-[2px] whitespace-nowrap text-[8px] font-normal leading-[normal] text-[#d4d4d8]">
              切分
            </span>
            {IMAGE_SPLIT_GRIDS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`${preset}x${preset} 切分`}
                aria-pressed={grid === preset}
                onClick={(event) => {
                  event.stopPropagation();
                  onGridChange(preset);
                }}
                className={cn(
                  "absolute top-0 h-[14px] w-[24px] rounded-[7px] text-[#d4d4d8] transition",
                  IMAGE_SPLIT_PRESET_LAYOUT[preset].buttonClassName,
                  grid === preset
                    ? "bg-[#707070]"
                    : "bg-transparent hover:bg-[#323232]"
                )}
              >
                <span
                  className={cn(
                    "absolute top-px h-[12px] whitespace-nowrap text-[10px] font-normal leading-[normal]",
                    IMAGE_SPLIT_PRESET_LAYOUT[preset].labelClassName
                  )}
                >
                  {preset}x{preset}
                </span>
              </button>
            ))}
          </div>

          <div className="absolute left-[13px] top-[39px] grid size-[174px] grid-cols-6 gap-[6px] overflow-hidden">
            {Array.from(
              { length: IMAGE_SPLIT_MATRIX_SIZE * IMAGE_SPLIT_MATRIX_SIZE },
              (_, index) => {
                const row = Math.floor(index / IMAGE_SPLIT_MATRIX_SIZE);
                const column = index % IMAGE_SPLIT_MATRIX_SIZE;
                const matrixGrid = readMatrixGrid(row, column);
                const isActive = isImageSplitCellActive({ row, column, grid });

                return (
                  <button
                    key={`${row}-${column}`}
                    type="button"
                    aria-label={`设置为 ${matrixGrid}x${matrixGrid} 切分`}
                    aria-pressed={isActive}
                    onClick={(event) => {
                      event.stopPropagation();
                      onGridChange(matrixGrid);
                    }}
                    className={cn(
                      "size-[24px] rounded-[5.333px] border border-[#71717a] p-0 transition-colors",
                      isActive
                        ? "bg-[#707070] hover:bg-[#7a7a7a]"
                        : "bg-[#2e2e2e] hover:bg-[#3a3a3a]"
                    )}
                  />
                );
              }
            )}
          </div>

          <div className="absolute left-[13px] top-[228px] h-[24px] w-[174px]">
            <button
              type="button"
              disabled={isCreating || !visibleImageRect}
              onClick={(event) => {
                event.stopPropagation();
                onCreateSplitNodes();
              }}
              className="absolute left-0 top-0 h-[24px] w-[68px] rounded-[12px] bg-[#323232] text-[#d4d4d8] transition hover:bg-[#3b3b3b] disabled:cursor-not-allowed disabled:text-zinc-500"
            >
              <span className="absolute left-[11px] top-[6px] whitespace-nowrap text-[9.333px] font-normal leading-[normal]">
                {isCreating ? "创建中" : "创建新节点"}
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
