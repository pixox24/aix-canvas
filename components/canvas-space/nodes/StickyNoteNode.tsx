"use client";

import React, { useEffect, useState } from "react";
import { type NodeProps, useReactFlow } from "@xyflow/react";
import { StickyNote } from "lucide-react";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import { NodePrimaryToolbarActions } from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import { cn } from "@/lib/utils";

type StickyNoteColor = "zinc" | "amber" | "indigo" | "emerald";

type StickyNoteNodeData = {
  label?: string;
  text?: string;
  noteColor?: StickyNoteColor;
  width?: number | null;
  height?: number | null;
};

const DEFAULT_NOTE_SIZE = { width: 320, height: 220 };
const MIN_NOTE_SIZE = { width: 220, height: 150 };

const NOTE_THEMES: Record<
  StickyNoteColor,
  {
    label: string;
    swatch: string;
    card: string;
    header: string;
    accent: string;
  }
> = {
  zinc: {
    label: "炭灰",
    swatch: "#a1a1aa",
    card: "border-white/[0.12] bg-[#1b1b1f]/95",
    header: "border-white/[0.08] bg-white/[0.03]",
    accent: "text-zinc-300",
  },
  amber: {
    label: "暖琥珀",
    swatch: "#f59e0b",
    card: "border-amber-400/25 bg-[#1f1b13]/95",
    header: "border-amber-400/15 bg-amber-400/[0.07]",
    accent: "text-amber-300",
  },
  indigo: {
    label: "静谧蓝",
    swatch: "#818cf8",
    card: "border-indigo-400/25 bg-[#161724]/95",
    header: "border-indigo-400/15 bg-indigo-400/[0.08]",
    accent: "text-indigo-300",
  },
  emerald: {
    label: "苔藓绿",
    swatch: "#34d399",
    card: "border-emerald-400/25 bg-[#131e19]/95",
    header: "border-emerald-400/15 bg-emerald-400/[0.08]",
    accent: "text-emerald-300",
  },
};

function StickyNoteNode({ data, selected, id }: NodeProps) {
  const nodeData = (data ?? {}) as StickyNoteNodeData;
  const { updateNodeData } = useReactFlow();
  const showToolbar = useCanvasNodeToolbarVisibility(selected);
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const handleDelete = useCanvasNodeDelete(id);

  const colorKey: StickyNoteColor =
    nodeData.noteColor && nodeData.noteColor in NOTE_THEMES
      ? nodeData.noteColor
      : "amber";
  const theme = NOTE_THEMES[colorKey];

  const [title, setTitle] = useState(nodeData.label || "便签注释");
  const [content, setContent] = useState(nodeData.text || "");

  useEffect(() => {
    if (typeof nodeData.label === "string" && nodeData.label !== title) {
      setTitle(nodeData.label);
    }
  }, [nodeData.label, title]);

  useEffect(() => {
    if (typeof nodeData.text === "string" && nodeData.text !== content) {
      setContent(nodeData.text);
    }
  }, [content, nodeData.text]);

  const { onResizeStart, sizeStyle } = useCanvasNodeResize({
    id,
    size: {
      width: nodeData.width,
      height: nodeData.height,
    },
    defaultSize: DEFAULT_NOTE_SIZE,
    minSize: MIN_NOTE_SIZE,
  });

  return (
    <div
      style={sizeStyle}
      className={cn(
        "group relative flex flex-col rounded-2xl border shadow-xl shadow-black/35 backdrop-blur-md transition-[border-color,box-shadow]",
        theme.card,
        selected ? "ring-1 ring-white/40 shadow-2xl shadow-black/50" : ""
      )}
    >
      <NodeFloatingToolbar isVisible={showToolbar}>
        <div className="flex items-center gap-1 rounded-md bg-zinc-950/60 px-1.5 py-0.5">
          {(Object.keys(NOTE_THEMES) as StickyNoteColor[]).map((key) => {
            const option = NOTE_THEMES[key];
            const active = key === colorKey;
            return (
              <button
                key={key}
                type="button"
                title={`便签颜色：${option.label}`}
                aria-label={`便签颜色：${option.label}`}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  updateNodeData(id, { noteColor: key });
                }}
                className={cn(
                  "h-4 w-4 rounded-full border transition-transform",
                  active
                    ? "scale-110 border-white"
                    : "border-white/20 hover:scale-110"
                )}
                style={{ backgroundColor: option.swatch }}
              />
            );
          })}
        </div>
        <NodePrimaryToolbarActions
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </NodeFloatingToolbar>

      <header
        className={cn(
          "flex items-center gap-2 rounded-t-[15px] border-b px-3.5 py-2.5",
          theme.header
        )}
      >
        <StickyNote className={cn("h-3.5 w-3.5 shrink-0", theme.accent)} />
        <input
          type="text"
          value={title}
          onChange={(event) => {
            const next = event.target.value;
            setTitle(next);
            updateNodeData(id, { label: next });
          }}
          aria-label="便签标题"
          placeholder="便签标题..."
          className="nodrag min-w-0 flex-1 bg-transparent text-xs font-semibold text-zinc-100 outline-none placeholder:text-zinc-500"
        />
      </header>

      <textarea
        value={content}
        onChange={(event) => {
          const next = event.target.value;
          setContent(next);
          updateNodeData(id, { text: next });
        }}
        aria-label="便签内容"
        placeholder="记录工作流说明、分镜脚本、风格参考笔记或审片意见..."
        className="scrollbar-subtle nodrag nowheel min-h-0 flex-1 resize-none bg-transparent px-3.5 py-3 text-xs leading-relaxed text-zinc-200 outline-none placeholder:text-zinc-500"
      />

      <CanvasResizeCorners
        visible={selected}
        onResizeStart={onResizeStart}
      />
    </div>
  );
}

export default React.memo(StickyNoteNode);
