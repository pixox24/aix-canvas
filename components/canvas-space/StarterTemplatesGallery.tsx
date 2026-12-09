"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LayoutGrid, Rows3 } from "lucide-react";
import StarterTemplateCard from "@/components/canvas-space/StarterTemplateCard";
import {
  CANVAS_STARTER_TEMPLATES,
  CANVAS_STARTER_TEMPLATE_CATEGORIES,
  type CanvasStarterTemplateCategory,
  type CanvasStarterTemplateId,
} from "@/lib/canvas-space/starter-templates";
import { cn } from "@/lib/utils";

export default function StarterTemplatesGallery({
  onSelectTemplate,
}: {
  onSelectTemplate: (templateId: CanvasStarterTemplateId) => void;
}) {
  const [activeCategory, setActiveCategory] = useState<
    "all" | CanvasStarterTemplateCategory
  >("all");
  const [isExpandedGrid, setIsExpandedGrid] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);

  const visibleTemplates = useMemo(() => {
    if (activeCategory === "all") {
      return CANVAS_STARTER_TEMPLATES;
    }
    return CANVAS_STARTER_TEMPLATES.filter(
      (item) => item.category === activeCategory
    );
  }, [activeCategory]);

  // Show compact horizontal rail by default on "all", or crisp grid when expanded or filtered
  const showAsGrid = isExpandedGrid || activeCategory !== "all";

  function scrollRail(direction: "left" | "right") {
    const container = railRef.current;
    if (!container) {
      return;
    }
    const delta = Math.max(280, Math.round(container.clientWidth * 0.72));
    container.scrollBy({
      left: direction === "left" ? -delta : delta,
      behavior: "smooth",
    });
  }

  return (
    <div className="mb-7">
      {/* Section Header + Category Filter + Rail/Grid Toggle */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
              快速体验工作流模板
            </h2>
            <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] tabular-nums text-zinc-300">
              {visibleTemplates.length}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="工作流模板分类"
            className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.07] bg-white/[0.025] p-0.5"
          >
            {CANVAS_STARTER_TEMPLATE_CATEGORIES.map((category) => {
              const isSelected = activeCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveCategory(category.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                    isSelected
                      ? "bg-white/[0.12] text-white shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  )}
                >
                  {category.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!showAsGrid ? (
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                aria-label="向左浏览模板"
                onClick={() => scrollRail("left")}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-zinc-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="向右浏览模板"
                onClick={() => scrollRail("right")}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-zinc-100"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {activeCategory === "all" ? (
            <button
              type="button"
              onClick={() => setIsExpandedGrid((prev) => !prev)}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-white"
            >
              {isExpandedGrid ? (
                <>
                  <Rows3 className="h-3.5 w-3.5 text-zinc-400" />
                  收起为单行
                </>
              ) : (
                <>
                  <LayoutGrid className="h-3.5 w-3.5 text-zinc-400" />
                  展开全部 ({CANVAS_STARTER_TEMPLATES.length})
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Cards Container */}
      {showAsGrid ? (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {visibleTemplates.map((template) => (
            <StarterTemplateCard
              key={template.id}
              template={template}
              onSelect={onSelectTemplate}
            />
          ))}
        </div>
      ) : (
        <div className="relative -mx-1">
          <div
            ref={railRef}
            className="scrollbar-subtle flex gap-3.5 overflow-x-auto px-1 pb-2.5 pt-1 [scroll-snap-type:x_proximity]"
          >
            {visibleTemplates.map((template) => (
              <StarterTemplateCard
                key={template.id}
                template={template}
                onSelect={onSelectTemplate}
                className="w-[266px] shrink-0 [scroll-snap-align:start] sm:w-[280px]"
              />
            ))}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-10 bg-gradient-to-l from-panel via-panel/65 to-transparent"
          />
        </div>
      )}
    </div>
  );
}
