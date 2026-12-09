"use client";

import { useViewport } from "@xyflow/react";
import { CopyPlus, Play, Trash2, Ungroup } from "lucide-react";
import {
  CanvasActionButton,
  CanvasActionDivider,
} from "@/components/canvas-space/CanvasActionButton";
import {
  CANVAS_GROUP_COLORS,
  type CanvasGroup,
  type CanvasGroupBounds,
  type CanvasGroupColor,
} from "@/lib/canvas-space/groups";
import { cn } from "@/lib/utils";

const TOOLBAR_OFFSET = 28;
const TOOLBAR_GAP = 10;

const GROUP_COLOR_SWATCHES: Array<{ color: CanvasGroupColor; label: string }> =
  [
    { color: "indigo", label: "靛蓝" },
    { color: "emerald", label: "翠绿" },
    { color: "amber", label: "琥珀" },
    { color: "rose", label: "玫红" },
    { color: "cyan", label: "青蓝" },
    { color: "violet", label: "紫罗兰" },
  ];

type GroupToolbarProps = {
  group: CanvasGroup;
  bounds: CanvasGroupBounds;
  onRun: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onChangeColor: (color: CanvasGroupColor) => void;
};

export default function GroupToolbar({
  group,
  bounds,
  onRun,
  onUngroup,
  onDuplicate,
  onDelete,
  onChangeColor,
}: GroupToolbarProps) {
  const { x: viewportX, y: viewportY, zoom } = useViewport();
  const x = bounds.x * zoom + viewportX + (bounds.width * zoom) / 2;
  const y = bounds.y * zoom + viewportY - TOOLBAR_OFFSET - TOOLBAR_GAP;

  return (
    <div
      className="absolute z-[130]"
      style={{
        pointerEvents: "all",
        transform: `translate(-50%, -100%) translate(${x}px, ${y}px)`,
      }}
    >
      <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/92 p-1 shadow-xl shadow-black/30 backdrop-blur-md">
        <div className="flex items-center gap-1 rounded-md bg-zinc-950/65 px-1.5 py-0.5">
          {GROUP_COLOR_SWATCHES.map(({ color, label }) => {
            const active = color === group.color;
            const token = CANVAS_GROUP_COLORS[color];
            return (
              <button
                key={color}
                type="button"
                aria-label={`分组颜色：${label}`}
                title={`分组颜色：${label}`}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onChangeColor(color);
                }}
                className={cn(
                  "h-5 w-5 rounded-full border transition-all",
                  active
                    ? "scale-110 border-white/75 outline outline-1 outline-offset-1"
                    : "border-white/15 hover:scale-110 hover:border-white/45"
                )}
                style={{
                  backgroundColor: token.borderSelected,
                  outlineColor: active ? token.borderSelected : undefined,
                }}
              />
            );
          })}
        </div>
        <CanvasActionDivider />
        <CanvasActionButton label="按序运行整组" onClick={onRun} tone="primary">
          <Play size={14} fill="currentColor" />
        </CanvasActionButton>
        <CanvasActionDivider />
        <CanvasActionButton label="解除分组" onClick={onUngroup}>
          <Ungroup size={14} />
        </CanvasActionButton>
        <CanvasActionDivider />
        <CanvasActionButton label="复制整组 (⌘D)" onClick={onDuplicate}>
          <CopyPlus size={14} />
        </CanvasActionButton>
        <CanvasActionDivider />
        <CanvasActionButton label="删除整组及节点" onClick={onDelete} tone="danger">
          <Trash2 size={14} />
        </CanvasActionButton>
      </div>
    </div>
  );
}
