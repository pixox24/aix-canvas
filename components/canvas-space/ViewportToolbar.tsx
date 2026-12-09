"use client";

import { useEffect, useRef, useState } from "react";
import {
  Command,
  Hand,
  HelpCircle,
  LayoutGrid,
  Map as MapIcon,
  MousePointer2,
  Scan,
  X,
} from "lucide-react";
import { useReactFlow, useViewport } from "@xyflow/react";
import { useEditorTool } from "@/components/canvas-space/EditorContext";
import {
  getCanvasFitViewStrategy,
  getCanvasFitViewViewport,
  isCanvasFitViewMobile,
} from "@/lib/canvas-space/canvas-fit-view";
import { cn } from "@/lib/utils";

const VIEW_TOOLS = [
  { id: "pointer", icon: MousePointer2, title: "选择工具 (V)" },
  { id: "hand", icon: Hand, title: "抓手平移 (H / 按住空格)" },
] as const;

const SHORTCUT_ITEMS: readonly { keys: string; label: string }[] = [
  { keys: "⌘K / Tab", label: "打开命令面板 / 搜索节点" },
  { keys: "⌘Enter", label: "运行选中节点或整张画布" },
  { keys: "V / H / Space", label: "选择工具 / 抓手平移" },
  { keys: "⌘1 / ⌘0 / F", label: "适配全图 / 100% / 聚焦选中" },
  { keys: "⌘A / ⌘G", label: "全选节点 / 选中创建分组" },
  { keys: "⌘C / ⌘V / ⌘D", label: "复制 / 粘贴 / 快捷副本" },
  { keys: "⌘Z / ⌘⇧Z", label: "撤销 / 重做画布操作" },
  { keys: "Delete", label: "删除选中节点、连线或分组" },
];

export default function ViewportToolbar({
  showMiniMap = false,
  onToggleMiniMap,
  onOpenCommandPalette,
  onAutoLayout,
  isShortcutsOpen: externalShortcutsOpen,
  onShortcutsOpenChange,
}: {
  showMiniMap?: boolean;
  onToggleMiniMap?: () => void;
  onOpenCommandPalette?: () => void;
  onAutoLayout?: () => void;
  isShortcutsOpen?: boolean;
  onShortcutsOpenChange?: (open: boolean) => void;
}) {
  const { activeTool, setActiveTool } = useEditorTool();
  const { screenToFlowPosition, setViewport, zoomTo } = useReactFlow();
  const { zoom } = useViewport();
  const zoomPercent = Math.round(zoom * 100);
  const [internalShortcutsOpen, setInternalShortcutsOpen] = useState(false);
  const shortcutsRef = useRef<HTMLDivElement>(null);

  const isShortcutsOpen = externalShortcutsOpen ?? internalShortcutsOpen;
  const setShortcutsOpen = (next: boolean) => {
    if (onShortcutsOpenChange) {
      onShortcutsOpenChange(next);
    } else {
      setInternalShortcutsOpen(next);
    }
  };

  useEffect(() => {
    if (!isShortcutsOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!shortcutsRef.current?.contains(event.target as Node)) {
        setShortcutsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShortcutsOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isShortcutsOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFitView = () => {
    const flowRoot = document.querySelector(".react-flow");
    const nodeElements = Array.from(
      document.querySelectorAll<HTMLElement>(".react-flow__node")
    ).filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });

    if (!flowRoot || nodeElements.length === 0) {
      return;
    }

    const rootRect = flowRoot.getBoundingClientRect();
    const bounds = nodeElements.reduce(
      (acc, node) => {
        const rect = node.getBoundingClientRect();
        const topLeft = screenToFlowPosition({ x: rect.left, y: rect.top });
        const bottomRight = screenToFlowPosition({
          x: rect.right,
          y: rect.bottom,
        });

        return {
          minX: Math.min(acc.minX, topLeft.x),
          minY: Math.min(acc.minY, topLeft.y),
          maxX: Math.max(acc.maxX, bottomRight.x),
          maxY: Math.max(acc.maxY, bottomRight.y),
        };
      },
      {
        minX: Number.POSITIVE_INFINITY,
        minY: Number.POSITIVE_INFINITY,
        maxX: Number.NEGATIVE_INFINITY,
        maxY: Number.NEGATIVE_INFINITY,
      }
    );
    const viewportSize = {
      width: rootRect.width,
      height: rootRect.height,
    };
    const strategy = getCanvasFitViewStrategy(viewportSize);
    const nextViewport = getCanvasFitViewViewport({
      bounds,
      viewport: viewportSize,
      strategy,
    });
    const isMobileFitView = isCanvasFitViewMobile(viewportSize);

    void setViewport(nextViewport, {
      duration: isMobileFitView ? 220 : 260,
    });
  };

  return (
    <div
      ref={shortcutsRef}
      className="nodrag nopan nowheel pointer-events-auto absolute bottom-4 right-4 z-50 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6"
    >
      {isShortcutsOpen ? (
        <div className="w-[310px] rounded-xl border border-white/[0.12] bg-[#141417]/96 p-3.5 shadow-2xl shadow-black/60 backdrop-blur-xl">
          <div className="mb-2.5 flex items-center justify-between border-b border-white/[0.07] pb-2">
            <span className="text-xs font-semibold text-zinc-100">
              快捷键速查
            </span>
            <button
              type="button"
              onClick={() => setShortcutsOpen(false)}
              aria-label="关闭快捷键速查"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-1.5">
            {SHORTCUT_ITEMS.map((item) => (
              <div
                key={item.keys}
                className="flex items-center justify-between gap-2 text-[11px]"
              >
                <span className="text-zinc-400">{item.label}</span>
                <kbd className="shrink-0 rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950/90 p-1.5 shadow-xl shadow-black/30 backdrop-blur-md sm:gap-1.5 sm:p-2">
        <div className="flex items-center gap-1">
          {VIEW_TOOLS.map((tool) => {
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg border transition-colors sm:h-10 sm:w-10",
                  isActive
                    ? "border-zinc-700 bg-zinc-800 text-white"
                    : "border-transparent text-zinc-400 hover:border-zinc-800 hover:bg-zinc-900 hover:text-zinc-100"
                )}
                title={tool.title}
                aria-label={tool.title}
                aria-pressed={isActive}
              >
                <tool.icon size={18} strokeWidth={isActive ? 2.4 : 2} />
              </button>
            );
          })}
        </div>

        <div className="mx-0.5 h-6 w-px bg-zinc-800" />

        {onOpenCommandPalette ? (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-zinc-300 transition-colors hover:border-zinc-800 hover:bg-zinc-900 hover:text-white sm:h-10 sm:w-10"
            title="命令面板与节点搜索 (⌘K / Tab)"
            aria-label="打开命令面板"
          >
            <Command size={17} strokeWidth={2} />
          </button>
        ) : null}

        {onAutoLayout ? (
          <button
            type="button"
            onClick={onAutoLayout}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-zinc-300 transition-colors hover:border-zinc-800 hover:bg-zinc-900 hover:text-white sm:h-10 sm:w-10"
            title="一键自动整理拓扑布局"
            aria-label="自动整理拓扑布局"
          >
            <LayoutGrid size={17} strokeWidth={2} />
          </button>
        ) : null}

        {onToggleMiniMap ? (
          <button
            type="button"
            onClick={onToggleMiniMap}
            aria-pressed={showMiniMap}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg border transition-colors sm:h-10 sm:w-10",
              showMiniMap
                ? "border-zinc-700 bg-zinc-800 text-white"
                : "border-transparent text-zinc-300 hover:border-zinc-800 hover:bg-zinc-900 hover:text-white"
            )}
            title={showMiniMap ? "隐藏小地图" : "显示 MiniMap 小地图"}
            aria-label="切换小地图"
          >
            <MapIcon size={17} strokeWidth={2} />
          </button>
        ) : null}

        <button
          type="button"
          onClick={handleFitView}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-zinc-300 transition-colors hover:border-zinc-800 hover:bg-zinc-900 hover:text-white sm:h-10 sm:w-10"
          title="适配全图 (⌘1)"
          aria-label="适配全图"
        >
          <Scan size={18} strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={() => void zoomTo(1, { duration: 200 })}
          title="重置为 100% 缩放 (⌘0)"
          aria-label={`当前缩放 ${zoomPercent}%，点击重置为 100%`}
          className="min-w-12 rounded-lg px-2 py-1.5 text-center text-xs font-semibold tabular-nums leading-none text-zinc-100 transition-colors hover:bg-zinc-900 sm:min-w-14 sm:text-sm"
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          onClick={() => setShortcutsOpen(!isShortcutsOpen)}
          aria-pressed={isShortcutsOpen}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg border transition-colors sm:h-10 sm:w-10",
            isShortcutsOpen
              ? "border-zinc-700 bg-zinc-800 text-white"
              : "border-transparent text-zinc-400 hover:border-zinc-800 hover:bg-zinc-900 hover:text-white"
          )}
          title="快捷键速查 (?)"
          aria-label="快捷键速查"
        >
          <HelpCircle size={17} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
