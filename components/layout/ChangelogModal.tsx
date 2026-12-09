"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bug,
  CheckCircle2,
  FileText,
  History,
  Layers,
  Loader2,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  AIX_CANVAS_FEATURES,
  type CanvasFeatureGroup,
  type ChangelogRelease,
  type ChangelogSectionKind,
} from "@/lib/changelog";
import { cn } from "@/lib/utils";

type ChangelogTab = "releases" | "features";

function renderFormattedInlineText(text: string) {
  // Lightweight inline formatting for **bold** and `code` segments in CHANGELOG.md
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-zinc-100">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[11px] text-zinc-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function getKindBadge(kind: ChangelogSectionKind) {
  switch (kind) {
    case "feature":
      return {
        label: "新功能",
        icon: Sparkles,
        className:
          "border-emerald-400/25 bg-emerald-500/12 text-emerald-300",
      };
    case "improvement":
      return {
        label: "体验优化",
        icon: Zap,
        className:
          "border-sky-400/25 bg-sky-500/12 text-sky-300",
      };
    case "fix":
      return {
        label: "修复",
        icon: Bug,
        className:
          "border-amber-400/25 bg-amber-500/12 text-amber-300",
      };
    default:
      return {
        label: "记录",
        icon: FileText,
        className:
          "border-white/[0.12] bg-white/[0.05] text-zinc-300",
      };
  }
}

export default function ChangelogModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<ChangelogTab>("releases");
  const [releases, setReleases] = useState<ChangelogRelease[]>([]);
  const [features, setFeatures] =
    useState<readonly CanvasFeatureGroup[]>(AIX_CANVAS_FEATURES);
  const [sourcePath, setSourcePath] = useState("CHANGELOG.md");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setIsLoading(true);

    void fetch("/api/changelog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            data?: {
              sourcePath?: string;
              releases?: ChangelogRelease[];
              features?: CanvasFeatureGroup[];
            };
          } | null
        ) => {
          if (cancelled || !payload?.data) return;
          if (Array.isArray(payload.data.releases)) {
            setReleases(payload.data.releases);
          }
          if (Array.isArray(payload.data.features)) {
            setFeatures(payload.data.features);
          }
          if (payload.data.sourcePath) {
            setSourcePath(payload.data.sourcePath);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!mounted || !open) {
    return null;
  }

  return createPortal(
    <div
      data-canvas-modal=""
      role="dialog"
      aria-modal="true"
      aria-label="Aix画布 更新历史与功能总览"
      className="pointer-events-auto fixed inset-0 z-[1000] flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-black/72 backdrop-blur-sm"
        onClick={onClose}
      />

      <section className="relative flex max-h-[84vh] w-full max-w-[760px] flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#141417] shadow-2xl shadow-black/60">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] text-zinc-100">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
                Aix画布 · 更新历史与功能总览
              </h2>
              <p className="text-[11px] text-zinc-400">
                每次功能更新与 Bug 修复实时记录于项目根目录{" "}
                <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[10px] text-zinc-300">
                  {sourcePath}
                </code>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "releases"}
                onClick={() => setActiveTab("releases")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  activeTab === "releases"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                <History className="h-3.5 w-3.5" />
                更新记录
                {releases.length > 0 ? (
                  <span className="rounded-full bg-white/[0.08] px-1.5 py-0.2 text-[10px] tabular-nums text-zinc-300">
                    {releases.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "features"}
                onClick={() => setActiveTab("features")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  activeTab === "features"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                画布功能总览
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭更新历史"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {activeTab === "releases" ? (
            isLoading && releases.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-16 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在读取 {sourcePath}...
              </div>
            ) : releases.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] py-12 text-center text-xs text-zinc-400">
                暂无更新记录，请在项目根目录 {sourcePath} 中添加版本条目。
              </div>
            ) : (
              <div className="relative space-y-5 pl-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-white/[0.09]">
                {releases.map((release, index) => (
                  <article
                    key={`${release.version}-${release.date}-${index}`}
                    className="relative rounded-xl border border-white/[0.08] bg-[#19191d] p-4"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -left-[15px] top-5 h-2.5 w-2.5 rounded-full border-2 border-[#141417]",
                        index === 0 ? "bg-white" : "bg-zinc-500"
                      )}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold",
                            index === 0
                              ? "border-white/[0.24] bg-white/[0.1] text-white"
                              : "border-white/[0.1] bg-white/[0.04] text-zinc-300"
                          )}
                        >
                          {release.version}
                        </span>
                        {release.title ? (
                          <h3 className="text-[13.5px] font-semibold tracking-tight text-zinc-100">
                            {release.title}
                          </h3>
                        ) : null}
                      </div>
                      {release.date ? (
                        <time className="font-mono text-[11px] text-zinc-500">
                          {release.date}
                        </time>
                      ) : null}
                    </div>

                    <ul className="mt-3 space-y-2">
                      {release.items.map((item, itemIdx) => {
                        const badge = getKindBadge(item.kind);
                        const BadgeIcon = badge.icon;
                        return (
                          <li
                            key={itemIdx}
                            className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-300"
                          >
                            <span
                              className={cn(
                                "mt-0.5 inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium",
                                badge.className
                              )}
                            >
                              <BadgeIcon className="h-2.5 w-2.5" />
                              {badge.label}
                            </span>
                            <span className="min-w-0 flex-1">
                              {renderFormattedInlineText(item.text)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </article>
                ))}
              </div>
            )
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {features.map((group) => (
                <section
                  key={group.category}
                  className="flex flex-col rounded-xl border border-white/[0.08] bg-[#19191d] p-4"
                >
                  <h3 className="text-[13px] font-semibold text-zinc-100">
                    {group.category}
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    {group.summary}
                  </p>
                  <ul className="mt-3 space-y-2 border-t border-white/[0.06] pt-3">
                    {group.capabilities.map((cap, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-[11.5px] leading-relaxed text-zinc-300"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between border-t border-white/[0.08] bg-black/25 px-5 py-3 text-[11px] text-zinc-500">
          <span>
            数据源：
            <code className="ml-1 font-mono text-zinc-400">
              ./{sourcePath}
            </code>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            关闭
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
