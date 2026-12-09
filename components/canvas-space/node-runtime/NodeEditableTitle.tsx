"use client";

import type { KeyboardEvent } from "react";
import type { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { cn } from "@/lib/utils";

type CanvasNodeTitleState = ReturnType<typeof useCanvasNodeTitle>;

export function NodeEditableTitle({
  titleState,
  className,
  inputClassName,
}: {
  titleState: CanvasNodeTitleState;
  className?: string;
  inputClassName?: string;
}) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      titleState.commitTitle();
    }

    if (event.key === "Escape") {
      titleState.cancelEditing();
    }
  };

  if (titleState.isEditing) {
    return (
      <input
        ref={titleState.inputRef}
        className={cn(
          "nodrag w-full rounded border border-zinc-700 bg-[#1a1a1c] px-1 text-sm text-white outline-none",
          inputClassName
        )}
        value={titleState.draftTitle}
        onChange={(event) => titleState.setDraftTitle(event.target.value)}
        onBlur={titleState.commitTitle}
        onKeyDown={handleKeyDown}
      />
    );
  }

  return (
    <span
      className={cn(
        "block truncate rounded px-1 transition-colors hover:bg-white/5",
        className
      )}
      onDoubleClick={titleState.startEditing}
    >
      {titleState.title}
    </span>
  );
}
