"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import {
  CANVAS_NODE_MENU_GROUPS,
  type CanvasNodeMenuItem,
} from "@/components/canvas-space/canvas-node-registry";
import {
  CANVAS_NODE_TONE_CLASSES,
  CANVAS_SURFACE_CLASSES,
} from "@/components/canvas-space/canvas-visual-tokens";
import { cn } from "@/lib/utils";

type CanvasNodeMenuListProps = {
  onSelect: (type: string) => void;
  onClose?: () => void;
  autoFocusSearch?: boolean;
};

function matchesMenuQuery(item: CanvasNodeMenuItem, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  return (
    item.label.toLowerCase().includes(normalized) ||
    item.description.toLowerCase().includes(normalized) ||
    item.id.toLowerCase().includes(normalized) ||
    item.keywords.some((kw) => kw.toLowerCase().includes(normalized))
  );
}

function CanvasNodeMenuButton({
  item,
  highlighted,
  onSelect,
  onHover,
}: {
  item: CanvasNodeMenuItem;
  highlighted: boolean;
  onSelect: (type: string) => void;
  onHover: () => void;
}) {
  const tone = CANVAS_NODE_TONE_CLASSES[item.tone];
  const Icon = item.icon;

  return (
    <button
      type="button"
      onMouseEnter={onHover}
      className={cn(
        "canvas-node-menu-item group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
        item.implemented
          ? highlighted
            ? "bg-white/[0.09] text-white"
            : "text-[var(--canvas-text-primary)] hover:bg-white/[0.06]"
          : "cursor-not-allowed text-[var(--canvas-text-disabled)] opacity-55"
      )}
      disabled={!item.implemented}
      onClick={() => onSelect(item.id)}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          tone.iconBg
        )}
      >
        <Icon size={16} className={tone.iconText} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13px] font-semibold leading-tight">
          {item.label}
        </span>
        <span className="mt-0.5 truncate text-[11px] font-normal text-[var(--canvas-text-muted)]">
          {item.description}
        </span>
      </span>
      {item.implemented ? null : (
        <span className="rounded border border-[var(--canvas-border-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--canvas-text-muted)]">
          敬请期待
        </span>
      )}
    </button>
  );
}

export default function CanvasNodeMenuList({
  onSelect,
  onClose,
  autoFocusSearch = true,
}: CanvasNodeMenuListProps) {
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const filteredGroups = useMemo(
    () =>
      CANVAS_NODE_MENU_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => matchesMenuQuery(item, query)),
      })).filter((group) => group.items.length > 0),
    [query]
  );

  const selectableItems = useMemo(
    () =>
      filteredGroups
        .flatMap((group) => group.items)
        .filter((item) => item.implemented),
    [filteredGroups]
  );

  const safeHighlightIndex =
    selectableItems.length === 0
      ? -1
      : Math.min(highlightedIndex, selectableItems.length - 1);
  const highlightedItemId =
    safeHighlightIndex >= 0
      ? selectableItems[safeHighlightIndex]?.id ?? null
      : null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
      return;
    }

    if (selectableItems.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % selectableItems.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex(
        (prev) => (prev - 1 + selectableItems.length) % selectableItems.length
      );
      return;
    }

    if (event.key === "Enter" && highlightedItemId) {
      event.preventDefault();
      onSelect(highlightedItemId);
    }
  };

  return (
    <div
      onKeyDown={handleKeyDown}
      className={cn(
        "flex w-72 flex-col p-2 shadow-2xl shadow-black/50",
        CANVAS_SURFACE_CLASSES.menu,
        CANVAS_NODE_RADIUS_CLASSES.inner
      )}
    >
      <div className="mb-1.5 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-zinc-950/75 px-2.5 py-1.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        <input
          type="text"
          value={query}
          autoFocus={autoFocusSearch}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlightedIndex(0);
          }}
          placeholder="搜索节点（生图、改图、超分...）"
          aria-label="搜索画布节点"
          className="nodrag nowheel w-full bg-transparent text-xs text-zinc-100 outline-none placeholder:text-zinc-500"
        />
      </div>

      <div className="scrollbar-subtle nowheel flex max-h-[min(480px,calc(100dvh-116px))] flex-col gap-1.5 overflow-y-auto pr-0.5">
        {filteredGroups.length > 0 ? (
          filteredGroups.map((group) => (
            <section key={group.id} className="canvas-node-menu-section">
              <div className="px-2 pb-1 pt-1 text-[10px] font-semibold tracking-wider text-[var(--canvas-text-muted)]">
                {group.label}
              </div>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const selectableIdx = selectableItems.findIndex(
                    (candidate) => candidate.id === item.id
                  );
                  return (
                    <CanvasNodeMenuButton
                      key={item.id}
                      item={item}
                      highlighted={item.id === highlightedItemId}
                      onHover={() => {
                        if (selectableIdx >= 0) {
                          setHighlightedIndex(selectableIdx);
                        }
                      }}
                      onSelect={onSelect}
                    />
                  );
                })}
              </div>
            </section>
          ))
        ) : (
          <div className="px-3 py-6 text-center text-xs text-zinc-400">
            未找到匹配的节点类型
          </div>
        )}
      </div>
    </div>
  );
}
