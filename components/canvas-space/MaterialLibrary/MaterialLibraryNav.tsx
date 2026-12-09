"use client";

import { HardDrive, History, Upload } from "lucide-react";
import {
  formatLocalBytesLabel,
  type LocalMaterialSummary,
} from "@/lib/local-store/material-library";
import { cn } from "@/lib/utils";

export type MaterialTab = "history" | "uploads";

export default function MaterialLibraryNav({
  activeTab,
  onTabChange,
  summary,
}: {
  activeTab: MaterialTab;
  onTabChange: (tab: MaterialTab) => void;
  summary: LocalMaterialSummary;
}) {
  return (
    <div
      className="bg-[#242424] flex flex-col gap-[4px] h-full overflow-auto px-[16px] py-[24px] rounded-[12px] shrink-0 w-[220px]"
      role="tablist"
      aria-label="本地素材库分类"
    >
      <button
        type="button"
        id="material-library-tab-history"
        role="tab"
        aria-selected={activeTab === "history"}
        aria-controls="material-library-panel-history"
        onClick={() => onTabChange("history")}
        className={cn(
          "flex gap-[8px] h-[34px] items-center px-[14px] rounded-[8px] shrink-0 w-full transition-colors",
          activeTab === "history"
            ? "bg-[rgba(255,255,255,0.15)] text-[#f5f5f5]"
            : "text-[#bdbdbd] hover:bg-[rgba(255,255,255,0.05)] hover:text-[#f5f5f5]"
        )}
      >
        <History className="h-[14px] w-[14px] shrink-0" />
        <span className="text-[12px] font-medium leading-[18px] whitespace-nowrap">
          生成与编辑
        </span>
        <span className="ml-auto rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] leading-none text-[#cfcfcf]">
          {summary.historyCount}
        </span>
      </button>

      <button
        type="button"
        id="material-library-tab-uploads"
        role="tab"
        aria-selected={activeTab === "uploads"}
        aria-controls="material-library-panel-uploads"
        onClick={() => onTabChange("uploads")}
        className={cn(
          "flex gap-[8px] h-[34px] items-center px-[14px] rounded-[8px] shrink-0 w-full transition-colors",
          activeTab === "uploads"
            ? "bg-[rgba(255,255,255,0.15)] text-[#f5f5f5]"
            : "text-[#bdbdbd] hover:bg-[rgba(255,255,255,0.05)] hover:text-[#f5f5f5]"
        )}
      >
        <Upload className="h-[14px] w-[14px] shrink-0" />
        <span className="text-[12px] font-medium leading-[18px] whitespace-nowrap">
          本地上传
        </span>
        <span className="ml-auto rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] leading-none text-[#cfcfcf]">
          {summary.uploadCount}
        </span>
      </button>

      <div className="mt-auto pt-4">
        <div className="rounded-xl border border-white/[0.06] bg-[#1b1b1b] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#d4d4d4]">
            <HardDrive className="h-3.5 w-3.5 text-[#8a8a8a]" />
            <span>本机离线素材库</span>
          </div>
          <p className="mt-1.5 text-[11px] leading-4 text-[#7d7d7d]">
            共 {summary.historyCount + summary.uploadCount} 张图片 ·{" "}
            {formatLocalBytesLabel(summary.totalBytes)}
          </p>
          <p className="mt-1 text-[10px] leading-4 text-[#5e5e5e]">
            画布上传、修图与生成图片自动保存在本机浏览器中，刷新后仍可复用。
          </p>
        </div>
      </div>
    </div>
  );
}
