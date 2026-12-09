"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Node } from "@xyflow/react";
import {
  Crosshair,
  History,
  LayoutGrid,
  Map as MapIcon,
  Play,
  Plus,
  Save,
  Scan,
  Search,
  SlidersHorizontal,
  StickyNote,
  X,
} from "lucide-react";
import {
  CANVAS_NODE_MENU_ITEMS,
  type CanvasNodeMenuType,
} from "@/components/canvas-space/canvas-node-registry";
import { cn } from "@/lib/utils";

type CommandEntry =
  | {
      id: string;
      group: "actions";
      label: string;
      description: string;
      keywords: string;
      shortcut?: string;
      icon: typeof Play;
      run: () => void;
    }
  | {
      id: string;
      group: "add-node";
      label: string;
      description: string;
      keywords: string;
      icon: typeof Plus;
      nodeType: CanvasNodeMenuType;
      run: () => void;
    }
  | {
      id: string;
      group: "jump-node";
      label: string;
      description: string;
      keywords: string;
      icon: typeof Crosshair;
      run: () => void;
    };

export default function CanvasCommandPalette({
  open,
  nodes,
  showMiniMap,
  onClose,
  onAddNode,
  onFocusNode,
  onRunAll,
  onAutoLayout,
  onFitView,
  onToggleMiniMap,
  onOpenSettings,
  onOpenChangelog,
  onOpenSaveDialog,
}: {
  open: boolean;
  nodes: readonly Node[];
  showMiniMap: boolean;
  onClose: () => void;
  onAddNode: (type: CanvasNodeMenuType) => void;
  onFocusNode: (nodeId: string) => void;
  onRunAll: () => void;
  onAutoLayout: () => void;
  onFitView: () => void;
  onToggleMiniMap: () => void;
  onOpenSettings: () => void;
  onOpenChangelog: () => void;
  onOpenSaveDialog: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  const allCommands = useMemo<CommandEntry[]>(() => {
    const actions: CommandEntry[] = [
      {
        id: "action:run-all",
        group: "actions",
        label: "运行整张画布工作流",
        description: "按 DAG 拓扑分层并发调度全部可执行节点",
        keywords: "run all play 执行 运行 全图 并发 队列",
        shortcut: "⌘↵",
        icon: Play,
        run: onRunAll,
      },
      {
        id: "action:auto-layout",
        group: "actions",
        label: "一键自动整理拓扑布局",
        description: "按上下游连线自动对齐节点行列，消除杂乱交叉",
        keywords: "layout tidy align organize 自动 排版 整理 布局",
        icon: LayoutGrid,
        run: onAutoLayout,
      },
      {
        id: "action:add-sticky",
        group: "actions",
        label: "新建便签注释块",
        description: "在画布中添加 4 色自由注释卡记录分镜与备注",
        keywords: "sticky note memo 便签 注释 备注 笔记",
        icon: StickyNote,
        run: () => onAddNode("stickyNote"),
      },
      {
        id: "action:toggle-minimap",
        group: "actions",
        label: showMiniMap ? "隐藏 MiniMap 小地图" : "显示 MiniMap 小地图",
        description: "在画布右下角显示或收起全局缩略导航地图",
        keywords: "minimap map nav 小地图 导航 缩略图",
        icon: MapIcon,
        run: onToggleMiniMap,
      },
      {
        id: "action:fit-view",
        group: "actions",
        label: "适配全图视野",
        description: "自动缩放居中展示全部节点",
        keywords: "fit view zoom center 适配 全图 居中",
        shortcut: "⌘1",
        icon: Scan,
        run: onFitView,
      },
      {
        id: "action:save",
        group: "actions",
        label: "保存或导出画板",
        description: "保存到本地 IndexedDB 或导出 .canvas.zip 便携包",
        keywords: "save export zip json 保存 导出",
        icon: Save,
        run: onOpenSaveDialog,
      },
      {
        id: "action:settings",
        group: "actions",
        label: "打开 AI 模型与服务商设置",
        description: "配置 API Key、自定义模型或一键拉取模型列表",
        keywords: "settings api key provider model 设置 模型",
        icon: SlidersHorizontal,
        run: onOpenSettings,
      },
      {
        id: "action:changelog",
        group: "actions",
        label: "查看更新历史与功能总览",
        description: "查看 Aix画布版本迭代记录与功能清单",
        keywords: "changelog history updates 更新 历史 功能",
        icon: History,
        run: onOpenChangelog,
      },
    ];

    const addNodes: CommandEntry[] = CANVAS_NODE_MENU_ITEMS.filter(
      (item) => item.implemented
    ).map((item) => ({
      id: `add:${item.id}`,
      group: "add-node",
      label: `添加节点 · ${item.label}`,
      description: item.description,
      keywords: `${item.label} ${item.description} ${item.keywords.join(" ")}`,
      icon: item.icon,
      nodeType: item.id,
      run: () => onAddNode(item.id),
    }));

    const jumpNodes: CommandEntry[] = nodes.map((node) => {
      const data = (node.data ?? {}) as Record<string, unknown>;
      const title =
        (typeof data.label === "string" && data.label.trim()) ||
        node.type ||
        node.id;
      const typeMeta = CANVAS_NODE_MENU_ITEMS.find(
        (item) => item.id === node.type
      );
      return {
        id: `jump:${node.id}`,
        group: "jump-node",
        label: title,
        description: `${typeMeta?.label ?? node.type ?? "节点"} · 跳转并聚焦`,
        keywords: `${title} ${node.type ?? ""} ${typeMeta?.label ?? ""} ${node.id}`,
        icon: Crosshair,
        run: () => onFocusNode(node.id),
      };
    });

    return [...actions, ...addNodes, ...jumpNodes];
  }, [
    nodes,
    onAddNode,
    onAutoLayout,
    onFitView,
    onFocusNode,
    onOpenChangelog,
    onOpenSaveDialog,
    onOpenSettings,
    onRunAll,
    onToggleMiniMap,
    showMiniMap,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allCommands;
    }
    return allCommands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q)
    );
  }, [allCommands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev + 1) % filtered.length : 0
        );
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0
            ? (prev - 1 + filtered.length) % filtered.length
            : 0
        );
        return;
      }
      if (event.key === "Enter") {
        const chosen = filtered[activeIndex];
        if (chosen) {
          event.preventDefault();
          onClose();
          chosen.run();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [activeIndex, filtered, onClose, open]);

  if (!mounted || !open) {
    return null;
  }

  const groupLabels: Record<CommandEntry["group"], string> = {
    actions: "画布动作",
    "add-node": "快速添加节点",
    "jump-node": `跳转画布内已有节点 (${nodes.length})`,
  };

  let flatCursor = -1;

  return createPortal(
    <div
      data-canvas-modal=""
      role="dialog"
      aria-modal="true"
      aria-label="Aix画布 全局命令面板"
      className="pointer-events-auto fixed inset-0 z-[1000] flex items-start justify-center px-4 pt-[12vh]"
    >
      <div
        className="absolute inset-0 bg-black/68 backdrop-blur-sm"
        onClick={onClose}
      />

      <section className="relative flex max-h-[68vh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#141417]/98 shadow-2xl shadow-black/70">
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索动作、添加节点，或跳转至画布内节点..."
            className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <kbd className="hidden rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭命令面板"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              未找到匹配「{query}」的动作或节点
            </div>
          ) : (
            (["actions", "add-node", "jump-node"] as const).map((groupKey) => {
              const items = filtered.filter((item) => item.group === groupKey);
              if (items.length === 0) return null;

              return (
                <div key={groupKey} className="mb-2 last:mb-0">
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {groupLabels[groupKey]}
                  </div>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      flatCursor += 1;
                      const currentIdx = flatCursor;
                      const isActive = currentIdx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          onClick={() => {
                            onClose();
                            item.run();
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                            isActive
                              ? "bg-white/[0.1] text-white"
                              : "text-zinc-300 hover:bg-white/[0.05]"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                                isActive
                                  ? "border-white/[0.18] bg-white/[0.08] text-white"
                                  : "border-white/[0.07] bg-white/[0.03] text-zinc-400"
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium">
                                {item.label}
                              </p>
                              <p className="truncate text-[11px] text-zinc-500">
                                {item.description}
                              </p>
                            </div>
                          </div>
                          {"shortcut" in item && item.shortcut ? (
                            <kbd className="shrink-0 rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              {item.shortcut}
                            </kbd>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-white/[0.07] bg-black/25 px-4 py-2 text-[10px] text-zinc-500">
          <span>↑↓ 选择 · Enter 执行</span>
          <span>快捷键：⌘K 或 Tab</span>
        </footer>
      </section>
    </div>,
    document.body
  );
}
