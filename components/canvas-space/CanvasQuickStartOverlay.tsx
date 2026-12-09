"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Hand,
  ImagePlus,
  Plus,
  Sparkles,
} from "lucide-react";
import StarterTemplateCard from "@/components/canvas-space/StarterTemplateCard";
import {
  CANVAS_STARTER_TEMPLATES,
  type CanvasStarterTemplateId,
} from "@/lib/canvas-space/starter-templates";

export default function CanvasQuickStartOverlay({
  onOpenNodeMenu,
  onSelectTemplate,
}: {
  onOpenNodeMenu?: (point: { x: number; y: number }) => void;
  onSelectTemplate?: (templateId: CanvasStarterTemplateId) => void;
}) {
  const [showAll, setShowAll] = useState(false);

  const visibleTemplates = useMemo(() => {
    if (showAll) {
      return CANVAS_STARTER_TEMPLATES;
    }
    return CANVAS_STARTER_TEMPLATES.filter((item) => item.featured);
  }, [showAll]);

  const hiddenCount = CANVAS_STARTER_TEMPLATES.length - visibleTemplates.length;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-4 py-14">
      <div className="flex max-h-full w-full max-w-[920px] flex-col items-center text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={(event) => {
              onOpenNodeMenu?.({
                x: event.clientX || window.innerWidth / 2,
                y: event.clientY || window.innerHeight / 2,
              });
            }}
            className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.14] bg-zinc-900/92 px-4 text-sm font-semibold text-zinc-100 shadow-xl shadow-black/30 backdrop-blur-md transition-colors hover:border-white/[0.28] hover:bg-zinc-800/95"
          >
            <Sparkles className="h-4 w-4 text-zinc-200" />
            双击空白画布
            <Plus className="h-3.5 w-3.5 text-zinc-400" />
          </button>
          <p className="text-base font-medium text-zinc-300 md:text-lg">
            自由创建节点，或一键载入预置工作流模板
          </p>
        </div>

        {onSelectTemplate ? (
          <div className="pointer-events-auto mt-5 flex w-full flex-col items-center">
            <div
              className={
                showAll
                  ? "scrollbar-subtle max-h-[60vh] w-full overflow-y-auto px-1 py-1.5"
                  : "scrollbar-subtle max-h-[66vh] w-full overflow-y-auto px-1 py-1.5"
              }
            >
              <div className="grid w-full gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
                {visibleTemplates.map((template) => (
                  <StarterTemplateCard
                    key={template.id}
                    template={template}
                    onSelect={onSelectTemplate}
                    density="compact"
                    className="bg-zinc-950/88 shadow-lg shadow-black/30 backdrop-blur-md"
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-zinc-950/85 px-3 text-xs font-medium text-zinc-300 shadow-md shadow-black/20 backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-zinc-900 hover:text-white"
            >
              {showAll ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
                  收起至精选 6 套
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  展开全部 {CANVAS_STARTER_TEMPLATES.length} 个模板（还有{" "}
                  {hiddenCount} 个）
                </>
              )}
            </button>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 px-3 py-1.5 backdrop-blur-md">
            <Hand className="h-3.5 w-3.5 text-zinc-400" />
            双指滑动平移 · 按住 Space 抓手拖拽
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 px-3 py-1.5 backdrop-blur-md">
            <ImagePlus className="h-3.5 w-3.5 text-zinc-400" />
            直接拖入或 ⌘V 粘贴本地图片
          </span>
        </div>
      </div>
    </div>
  );
}
