"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { X, type LucideIcon } from "lucide-react";
import { CANVAS_NODE_RADIUS_CLASSES } from "@/components/canvas-space/node-style-tokens";
import type { CanvasNodeTone } from "@/components/canvas-space/canvas-node-registry";
import {
  CANVAS_NODE_TONE_CLASSES,
  CANVAS_STATUS_TONE_CLASSES,
  CANVAS_SURFACE_CLASSES,
} from "@/components/canvas-space/canvas-visual-tokens";
import { cn } from "@/lib/utils";

type CanvasNodeStatusTone = keyof typeof CANVAS_STATUS_TONE_CLASSES;

export type CanvasNodeShellBadge = {
  label: ReactNode;
  tone?: CanvasNodeStatusTone;
  className?: string;
};

export type CanvasNodeShellStatus = {
  message: ReactNode;
  tone?: CanvasNodeStatusTone;
  className?: string;
  id?: string;
  dismissible?: boolean;
  autoDismissMs?: number;
};

export type CanvasNodeShellProps = {
  title: ReactNode;
  icon: LucideIcon;
  tone: CanvasNodeTone;
  selected?: boolean;
  badges?: readonly CanvasNodeShellBadge[];
  children: ReactNode;
  footer?: ReactNode;
  status?: CanvasNodeShellStatus | null;
  handles?: ReactNode;
  resizeControls?: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  bodyProps?: HTMLAttributes<HTMLDivElement>;
  bodyTestId?: string;
  iconClassName?: string;
  style?: CSSProperties;
  hideHeader?: boolean;
  borderless?: boolean;
  titlePlacement?: "inside" | "outside";
  titleOverlay?: ReactNode;
  topLeftOverlay?: ReactNode;
  topRightOverlay?: ReactNode;
  bodyOverlay?: ReactNode;
  completionStatus?: string;
};

export function CanvasNodeShell({
  title,
  icon: Icon,
  tone,
  selected = false,
  badges = [],
  children,
  footer,
  status,
  handles,
  resizeControls,
  className,
  headerClassName,
  bodyClassName,
  bodyProps,
  bodyTestId,
  iconClassName,
  style,
  hideHeader = false,
  borderless = false,
  titlePlacement = "inside",
  titleOverlay,
  topLeftOverlay,
  topRightOverlay,
  bodyOverlay,
  completionStatus,
}: CanvasNodeShellProps) {
  const toneClasses = CANVAS_NODE_TONE_CLASSES[tone];
  const { className: bodyPropsClassName, ...restBodyProps } = bodyProps ?? {};
  const isOutsideTitle = titlePlacement === "outside";
  const statusId = useMemo(() => {
    if (!status) return null;
    return status.id ?? `${status.tone ?? "warning"}:${String(status.message)}`;
  }, [status]);
  const [dismissedStatusId, setDismissedStatusId] = useState<string | null>(
    null
  );
  const isStatusDismissed =
    Boolean(statusId) && dismissedStatusId === statusId;
  const autoDismissMs = status?.autoDismissMs;

  useEffect(() => {
    if (!statusId) {
      setDismissedStatusId(null);
    }
  }, [statusId]);

  useEffect(() => {
    if (!statusId || !autoDismissMs || isStatusDismissed) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setDismissedStatusId(statusId);
    }, autoDismissMs);

    return () => window.clearTimeout(timeoutId);
  }, [autoDismissMs, isStatusDismissed, statusId]);

  const [completionAnimKey, setCompletionAnimKey] = useState(0);
  const [showCompletionAnim, setShowCompletionAnim] = useState(false);
  const prevCompletionRef = useRef<string | undefined>(completionStatus);

  useEffect(() => {
    if (
      completionStatus === "succeeded" &&
      prevCompletionRef.current !== "succeeded"
    ) {
      setShowCompletionAnim(true);
      setCompletionAnimKey((k) => k + 1);
    }
    if (completionStatus !== "succeeded") {
      setShowCompletionAnim(false);
    }
    prevCompletionRef.current = completionStatus;
  }, [completionStatus]);

  return (
    <div
      data-canvas-node-shell=""
      {...(borderless ? { "data-canvas-node-borderless": "" } : {})}
      {...(showCompletionAnim ? { "data-completion-status": "succeeded" } : {})}
      className={cn(
        "canvas-node-resizable-frame relative flex flex-col overflow-visible",
        CANVAS_SURFACE_CLASSES.node,
        CANVAS_NODE_RADIUS_CLASSES.outer,
        borderless
          ? "!border-0 border-transparent outline outline-2 -outline-offset-2 outline-transparent"
          : cn(
              "!border-2",
              "transition-colors duration-200",
              selected
                ? "border-[var(--canvas-accent)]"
                : "border-[var(--canvas-node-border)]"
            ),
        className
      )}
      style={style}
    >
      {resizeControls}
      {handles}

      {showCompletionAnim && (
        <div
          key={completionAnimKey}
          data-completion-overlay=""
          className="canvas-node-completion-overlay"
          onAnimationEnd={() => setShowCompletionAnim(false)}
        />
      )}

      {isOutsideTitle && titleOverlay ? titleOverlay : null}

      <div
        data-canvas-node-content=""
        className={cn(
          "relative flex min-h-0 flex-1 flex-col",
          !isOutsideTitle && "overflow-hidden rounded-[inherit]"
        )}
      >
        {!hideHeader && !isOutsideTitle ? (
          <div
            data-canvas-node-header=""
            className={cn(
              "flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[var(--canvas-border-subtle)] px-4",
              headerClassName
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--canvas-border-subtle)]",
                  toneClasses.iconBg
                )}
              >
                <Icon
                  size={15}
                  className={cn(toneClasses.iconText, iconClassName)}
                />
              </span>
              <div className="min-w-0 text-sm font-semibold text-[var(--canvas-text-primary)]">
                {title}
              </div>
            </div>

            {badges.length > 0 ? (
              <div className="flex shrink-0 items-center gap-1.5">
                {badges.map((badge, index) => (
                  <span
                    key={index}
                    className={cn(
                      "rounded border px-2 py-0.5 text-[10px] font-medium",
                      CANVAS_STATUS_TONE_CLASSES[badge.tone ?? "info"],
                      badge.className
                    )}
                  >
                    {badge.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div
          {...restBodyProps}
          data-canvas-node-body=""
          data-testid={bodyTestId}
          className={cn(
            "relative min-h-0 flex-1",
            bodyClassName,
            bodyPropsClassName
          )}
        >
          {topLeftOverlay ? (
            <div className="absolute left-3 top-3 z-20">
              {topLeftOverlay}
            </div>
          ) : null}
          {topRightOverlay ? (
            <div className="absolute right-3 top-3 z-20">
              {topRightOverlay}
            </div>
          ) : null}
          {bodyOverlay ? bodyOverlay : null}
          {children}
        </div>

        {footer ? (
          <div
            data-canvas-node-footer=""
            className="flex shrink-0 items-center gap-2 border-t border-[var(--canvas-border-subtle)] p-4"
          >
            {footer}
          </div>
        ) : null}

      </div>

      {status && !isStatusDismissed ? (
        <div
          data-canvas-node-status-row=""
          className={cn(
            "nodrag nopan absolute left-0 top-[calc(100%+12px)] z-30 flex min-h-8 w-full items-center gap-2 rounded-xl border border-white/10 bg-zinc-500/20 px-3 py-2 text-[11px] leading-snug text-zinc-100 shadow-[0_10px_24px_rgba(0,0,0,0.24)] backdrop-blur-md",
            status.className
          )}
        >
          <div className="min-w-0 flex-1 break-words">{status.message}</div>
          {status.dismissible !== false ? (
            <button
              type="button"
              aria-label="Dismiss status"
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              onClick={() => {
                if (statusId) {
                  setDismissedStatusId(statusId);
                }
              }}
            >
              <X size={12} strokeWidth={2.4} />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default CanvasNodeShell;
