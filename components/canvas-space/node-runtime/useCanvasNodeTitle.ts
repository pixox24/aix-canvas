import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

type UseCanvasNodeTitleInput = {
  id: string;
  label: string | undefined;
  fallbackTitle: string;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
};

type UseCanvasNodeTitleOutput = {
  title: string;
  draftTitle: string;
  isEditing: boolean;
  startEditing: () => void;
  setDraftTitle: (value: string) => void;
  commitTitle: () => void;
  cancelEditing: () => void;
  inputRef: RefObject<HTMLInputElement>;
};

function resolveTitle(label: string | undefined, fallbackTitle: string) {
  return label && label !== "Image" ? label : fallbackTitle;
}

export function useCanvasNodeTitle({
  id,
  label,
  fallbackTitle,
  updateNodeData,
}: UseCanvasNodeTitleInput): UseCanvasNodeTitleOutput {
  const resolvedTitle = resolveTitle(label, fallbackTitle);
  const [title, setTitle] = useState(resolvedTitle);
  const [draftTitle, setDraftTitle] = useState(resolvedTitle);
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      return;
    }

    setTitle(resolvedTitle);
    setDraftTitle(resolvedTitle);
  }, [isEditing, resolvedTitle]);

  useEffect(() => {
    if (!isEditing || !inputRef.current) {
      return;
    }

    inputRef.current.focus();
    inputRef.current.select();
  }, [isEditing]);

  const startEditing = useCallback(() => {
    setDraftTitle(title);
    setIsEditing(true);
  }, [title]);

  const commitTitle = useCallback(() => {
    const trimmed = draftTitle.trim();
    const nextTitle = trimmed.length > 0 ? trimmed : fallbackTitle;

    setTitle(nextTitle);
    setDraftTitle(nextTitle);
    setIsEditing(false);

    if (nextTitle !== label) {
      updateNodeData(id, { label: nextTitle });
    }
  }, [draftTitle, fallbackTitle, id, label, updateNodeData]);

  const cancelEditing = useCallback(() => {
    setDraftTitle(title);
    setIsEditing(false);
  }, [title]);

  return {
    title,
    draftTitle,
    isEditing,
    startEditing,
    setDraftTitle,
    commitTitle,
    cancelEditing,
    inputRef,
  };
}
