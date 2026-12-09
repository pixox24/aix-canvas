"use client";

import { useViewport } from "@xyflow/react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  CopyPlus,
  Layers3,
  Play,
  Trash2,
} from "lucide-react";
import {
  CanvasActionButton,
  CanvasActionDivider,
} from "@/components/canvas-space/CanvasActionButton";
import type { CanvasGroupBounds } from "@/lib/canvas-space/groups";
import type {
  CanvasAlignmentMode,
  CanvasDistributionAxis,
} from "@/lib/canvas-space/node-alignment";

const TOOLBAR_OFFSET = 16;
const TOOLBAR_GAP = 8;

type MultiSelectionToolbarProps = {
  bounds: CanvasGroupBounds;
  selectedCount?: number;
  groupActionLabel: string;
  groupActionDisabled?: boolean;
  onRun: () => void;
  onGroupAction: () => void;
  onAlign?: (mode: CanvasAlignmentMode) => void;
  onDistribute?: (axis: CanvasDistributionAxis) => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export default function MultiSelectionToolbar({
  bounds,
  selectedCount = 2,
  groupActionLabel,
  groupActionDisabled,
  onRun,
  onGroupAction,
  onAlign,
  onDistribute,
  onDuplicate,
  onDelete,
}: MultiSelectionToolbarProps) {
  const { x: viewportX, y: viewportY, zoom } = useViewport();
  const x = bounds.x * zoom + viewportX + (bounds.width * zoom) / 2;
  const y = bounds.y * zoom + viewportY - TOOLBAR_OFFSET - TOOLBAR_GAP;

  return (
    <div
      className="absolute z-[120]"
      style={{
        pointerEvents: "all",
        transform: `translate(-50%, -100%) translate(${x}px, ${y}px)`,
      }}
    >
      <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/92 p-1 shadow-xl shadow-black/30 backdrop-blur-md">
        <CanvasActionButton
          label="按拓扑顺序运行选中节点"
          onClick={onRun}
          tone="primary"
        >
          <Play size={14} fill="currentColor" />
        </CanvasActionButton>

        <CanvasActionDivider />

        <CanvasActionButton
          label={groupActionLabel}
          onClick={onGroupAction}
          disabled={groupActionDisabled}
        >
          <Layers3 size={14} />
        </CanvasActionButton>

        {onAlign ? (
          <>
            <CanvasActionDivider />
            <CanvasActionButton
              label="左对齐"
              onClick={() => onAlign("left")}
            >
              <AlignStartVertical size={14} />
            </CanvasActionButton>
            <CanvasActionButton
              label="水平居中对齐"
              onClick={() => onAlign("center-x")}
            >
              <AlignCenterVertical size={14} />
            </CanvasActionButton>
            <CanvasActionButton
              label="右对齐"
              onClick={() => onAlign("right")}
            >
              <AlignEndVertical size={14} />
            </CanvasActionButton>
            <CanvasActionButton
              label="顶部对齐"
              onClick={() => onAlign("top")}
            >
              <AlignStartHorizontal size={14} />
            </CanvasActionButton>
            <CanvasActionButton
              label="垂直居中对齐"
              onClick={() => onAlign("center-y")}
            >
              <AlignCenterHorizontal size={14} />
            </CanvasActionButton>
            <CanvasActionButton
              label="底部对齐"
              onClick={() => onAlign("bottom")}
            >
              <AlignEndHorizontal size={14} />
            </CanvasActionButton>
          </>
        ) : null}

        {onDistribute && selectedCount >= 3 ? (
          <>
            <CanvasActionDivider />
            <CanvasActionButton
              label="水平等距分布"
              onClick={() => onDistribute("horizontal")}
            >
              <AlignHorizontalSpaceAround size={14} />
            </CanvasActionButton>
            <CanvasActionButton
              label="垂直等距分布"
              onClick={() => onDistribute("vertical")}
            >
              <AlignVerticalSpaceAround size={14} />
            </CanvasActionButton>
          </>
        ) : null}

        <CanvasActionDivider />

        <CanvasActionButton
          label="复制选中节点 (⌘D)"
          onClick={onDuplicate}
        >
          <CopyPlus size={14} />
        </CanvasActionButton>

        <CanvasActionDivider />

        <CanvasActionButton
          label="删除选中节点"
          onClick={onDelete}
          tone="danger"
        >
          <Trash2 size={14} />
        </CanvasActionButton>
      </div>
    </div>
  );
}
