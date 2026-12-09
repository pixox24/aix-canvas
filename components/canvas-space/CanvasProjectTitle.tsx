"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import {
  CANVAS_ASSET_NAME_MAX_LENGTH,
  normalizeCanvasAssetName,
} from "@/lib/canvas-space/canvas-asset-names";
import { cn } from "@/lib/utils";

export const DEFAULT_CANVAS_PROJECT_NAME = "未命名";

export default function CanvasProjectTitle({
  isSaving = false,
  leading,
  name,
  onCommit,
}: {
  isSaving?: boolean;
  leading?: ReactNode;
  name: string;
  onCommit: (name: string) => Promise<boolean> | boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  const isCancellingRef = useRef(false);

  useEffect(() => {
    if (!isEditing) {
      setDraftName(name);
    }
  }, [isEditing, name]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  function startEditing() {
    if (isSaving) {
      return;
    }

    setDraftName(name === DEFAULT_CANVAS_PROJECT_NAME ? "" : name);
    setIsEditing(true);
  }

  async function commitDraftName() {
    if (isSaving) {
      return;
    }

    const nextName =
      normalizeCanvasAssetName(draftName) || DEFAULT_CANVAS_PROJECT_NAME;
    if (nextName === name) {
      setDraftName(name);
      setIsEditing(false);
      return;
    }

    const didCommit = await onCommit(nextName);
    if (didCommit) {
      setDraftName(nextName);
      setIsEditing(false);
    } else {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }

  function cancelEditing() {
    isCancellingRef.current = true;
    setDraftName(name);
    setIsEditing(false);
    window.setTimeout(() => {
      isCancellingRef.current = false;
    }, 0);
  }

  if (isEditing) {
    return (
      <div className="nodrag nopan nowheel pointer-events-auto absolute left-3 top-3 z-30 flex items-center gap-1.5 sm:left-4 sm:top-4 sm:gap-2">
        {leading ? <div className="shrink-0">{leading}</div> : null}
        <div className="flex h-9 min-w-[120px] max-w-[168px] items-center gap-2 rounded-lg border border-white/[0.12] bg-zinc-950/85 px-2.5 shadow-lg shadow-black/20 backdrop-blur-md sm:min-w-[160px] sm:max-w-[320px] sm:px-3">
          <input
            ref={inputRef}
            value={draftName}
            maxLength={CANVAS_ASSET_NAME_MAX_LENGTH}
            disabled={isSaving}
            aria-label="画板名称"
            onBlur={() => {
              if (isCancellingRef.current) {
                return;
              }
              void commitDraftName();
            }}
            onChange={(event) => setDraftName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }

              if (event.key === "Escape") {
                event.preventDefault();
                cancelEditing();
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-zinc-100 outline-none placeholder:text-zinc-500"
            placeholder={DEFAULT_CANVAS_PROJECT_NAME}
          />
          {isSaving ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-zinc-500" />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="nodrag nopan nowheel pointer-events-auto absolute left-3 top-3 z-30 flex items-center gap-1.5 sm:left-4 sm:top-4 sm:gap-2">
      {leading ? <div className="shrink-0">{leading}</div> : null}
      <button
        type="button"
        title="双击重命名"
        onDoubleClick={startEditing}
        className={cn(
          "flex h-9 max-w-[144px] items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/78 px-2.5 text-left text-sm font-medium text-zinc-200 shadow-lg shadow-black/15 backdrop-blur-md transition-[background-color,color,border-color,box-shadow] sm:max-w-[320px] sm:px-3",
          "hover:border-zinc-700 hover:bg-zinc-900/88 hover:text-white",
          isSaving ? "cursor-wait text-zinc-400" : "cursor-text"
        )}
      >
        <span className="truncate">{name || DEFAULT_CANVAS_PROJECT_NAME}</span>
        {isSaving ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-zinc-500" />
        ) : null}
      </button>
    </div>
  );
}
