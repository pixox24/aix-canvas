"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CopyPlus, Play, Snowflake, Square, Trash2 } from "lucide-react";
import {
  CanvasActionButton,
  CanvasActionDivider,
  CanvasActionTooltip,
} from "@/components/canvas-space/CanvasActionButton";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { cn } from "@/lib/utils";

export const NodeToolbarAction = CanvasActionButton;
export const NodeToolbarDivider = CanvasActionDivider;
export const NodeToolbarTooltip = CanvasActionTooltip;

function renderToolbarPart(
  part: ReactNode,
  key: string,
  renderedParts: ReactNode[]
) {
  if (!part) {
    return;
  }

  if (renderedParts.length > 0) {
    renderedParts.push(<NodeToolbarDivider key={`${key}-divider`} />);
  }

  renderedParts.push(<span key={key} className="inline-flex items-center gap-1">{part}</span>);
}

export function NodePrimaryToolbarActions({
  onRunCurrent,
  isRunning = false,
  onCancelRun,
  runDisabled = false,
  runChildren,
  runIcon: RunIcon = Play,
  isFrozen = false,
  canFreeze = false,
  onToggleFreeze,
  extraActions,
  onDuplicate,
  onDelete,
}: {
  onRunCurrent?: () => void;
  isRunning?: boolean;
  onCancelRun?: () => void;
  runDisabled?: boolean;
  runChildren?: ReactNode;
  runIcon?: LucideIcon;
  isFrozen?: boolean;
  canFreeze?: boolean;
  onToggleFreeze?: () => void;
  extraActions?: ReactNode;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const renderedParts: ReactNode[] = [];
  const canCancelRunning = isRunning && typeof onCancelRun === "function";

  renderToolbarPart(
    onRunCurrent ? (
      <NodeToolbarAction
        icon={canCancelRunning ? Square : runChildren ? undefined : RunIcon}
        label={canCancelRunning ? "停止运行" : CANVAS_ACTION_SHORTCUTS.runCurrent.label}
        description={
          canCancelRunning
            ? "中断当前正在执行的节点任务"
            : CANVAS_ACTION_SHORTCUTS.runCurrent.description
        }
        shortcut={canCancelRunning ? undefined : CANVAS_ACTION_SHORTCUTS.runCurrent.key}
        onClick={canCancelRunning ? onCancelRun : onRunCurrent}
        disabled={canCancelRunning ? false : runDisabled}
        tone={canCancelRunning ? "danger" : "primary"}
      >
        {canCancelRunning ? null : runChildren}
      </NodeToolbarAction>
    ) : null,
    "runCurrent",
    renderedParts
  );

  renderToolbarPart(
    onToggleFreeze ? (
      <NodeToolbarAction
        icon={Snowflake}
        label={CANVAS_ACTION_SHORTCUTS.freeze.label}
        description={CANVAS_ACTION_SHORTCUTS.freeze.description}
        shortcut={CANVAS_ACTION_SHORTCUTS.freeze.key}
        onClick={onToggleFreeze}
        disabled={!isFrozen && !canFreeze}
        className={cn(
          isFrozen && "bg-cyan-500/10 text-cyan-300 hover:text-cyan-200"
        )}
      />
    ) : null,
    "freeze",
    renderedParts
  );

  renderToolbarPart(extraActions, "extraActions", renderedParts);

  renderToolbarPart(
    <NodeToolbarAction
      icon={CopyPlus}
      label={CANVAS_ACTION_SHORTCUTS.duplicate.label}
      shortcut={CANVAS_ACTION_SHORTCUTS.duplicate.key}
      onClick={onDuplicate}
    />,
    "duplicate",
    renderedParts
  );

  renderToolbarPart(
    <NodeToolbarAction
      icon={Trash2}
      label={CANVAS_ACTION_SHORTCUTS.delete.label}
      shortcut={CANVAS_ACTION_SHORTCUTS.delete.key}
      onClick={onDelete}
      tone="danger"
    />,
    "delete",
    renderedParts
  );

  return <>{renderedParts}</>;
}
