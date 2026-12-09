"use client";

import { ArrowUpRight } from "lucide-react";
import type { CanvasStarterTemplateMeta } from "@/lib/canvas-space/starter-templates";
import { cn } from "@/lib/utils";

export default function StarterTemplateCard({
  template,
  onSelect,
  density = "default",
  className,
}: {
  template: CanvasStarterTemplateMeta;
  onSelect: (templateId: CanvasStarterTemplateMeta["id"]) => void;
  density?: "default" | "compact";
  className?: string;
}) {
  const isCompact = density === "compact";

  return (
    <button
      type="button"
      onClick={() => onSelect(template.id)}
      className={cn(
        "template-shimmer-card group relative flex flex-col rounded-2xl border border-white/[0.08] bg-[#161619] text-left transition-[transform,border-color,background-color,box-shadow] duration-300 ease-out",
        "hover:-translate-y-[2px] hover:border-white/[0.15] hover:bg-[#19191d] hover:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.88)]",
        "focus-visible:outline-none focus-visible:border-white/30",
        className
      )}
    >
      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden rounded-[15px]">
        {/* Editorial Artwork Thumbnail + Floating Topology Overlay */}
        <div
          className={cn(
            "relative w-full overflow-hidden bg-[#111114]",
            isCompact ? "aspect-[16/9]" : "aspect-[16/10]"
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={template.thumbnailSrc}
            alt={template.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.045]"
          />

          {/* Subtle top & bottom gradient scrim for crisp contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161619] via-[#161619]/25 to-black/20"
          />

          {/* Top Floating Metadata Strip */}
          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-md border border-white/[0.14] bg-black/55 px-2 py-0.5 text-[10px] font-medium tracking-wide text-zinc-100 backdrop-blur-md">
              {template.badge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-black/50 px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-300 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-300/80" />
              {template.nodeCount} 节点
            </span>
          </div>

          {/* Bottom Floating Minimalist Node Pipeline Strip */}
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2">
            <div className="flex items-center gap-1 overflow-hidden rounded-lg border border-white/[0.09] bg-black/58 px-2 py-1 backdrop-blur-md">
              {template.flowSteps.map((step, index) => (
                <div
                  key={`${template.id}-step-${index}`}
                  className="flex min-w-0 items-center gap-1"
                >
                  {index > 0 ? (
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-[9px] text-zinc-500"
                    >
                      →
                    </span>
                  ) : null}
                  <span className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] font-medium text-zinc-200/92">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1 w-1 shrink-0 rounded-full",
                        index === template.flowSteps.length - 1
                          ? "bg-white"
                          : "bg-zinc-400/85"
                      )}
                    />
                    <span className="truncate">{step}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Copy Area */}
        <div
          className={cn(
            "flex flex-1 flex-col justify-between",
            isCompact ? "px-3 pb-3 pt-2.5" : "px-3.5 pb-3.5 pt-3"
          )}
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3
                className={cn(
                  "font-semibold tracking-tight text-zinc-100 transition-colors group-hover:text-white",
                  isCompact ? "text-[12.5px] leading-snug" : "text-[13.5px] leading-snug"
                )}
              >
                {template.title}
              </h3>
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-zinc-100" />
            </div>
            <p
              className={cn(
                "mt-1 line-clamp-2 text-zinc-400",
                isCompact ? "text-[11px] leading-[1.45]" : "text-[11.5px] leading-[1.5]"
              )}
            >
              {template.subtitle}
            </p>
          </div>
        </div>
      </div>
    </button>
  );
}
