"use client";

import { useEffect, useRef } from "react";

type CanvasNodeShortcut = {
  matcher: string;
  action: () => void;
  disabled?: boolean;
};

type UseCanvasNodeShortcutsOptions = {
  enabled: boolean;
  shortcuts: CanvasNodeShortcut[];
};

function isEditableOrModalTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;

  if (!element) return false;

  if (element.isContentEditable) return true;

  const tagName = element.tagName.toLowerCase();
  if (tagName === "input" || tagName === "textarea" || tagName === "select") {
    return true;
  }

  return Boolean(
    element.closest(
      'input, textarea, select, [contenteditable="true"], [data-canvas-image-preview-modal], [data-canvas-modal], [role="dialog"][aria-modal="true"]'
    )
  );
}

function isInteractiveActivationTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element) return false;

  return Boolean(
    element.closest(
      'button, a[href], [role="button"], [role="menuitem"], [role="option"], [role="slider"]'
    )
  );
}

function eventMatchesShortcut(event: KeyboardEvent, matcher: string) {
  const key = event.key.toLowerCase();
  const isPrimary = event.metaKey || event.ctrlKey;

  switch (matcher) {
    case "primary+enter":
      return isPrimary && !event.shiftKey && !event.altKey && key === "enter";
    case "primary+shift+enter":
      return isPrimary && event.shiftKey && !event.altKey && key === "enter";
    case "shift+c":
      return event.shiftKey && key === "c";
    case "shift+d":
      return event.shiftKey && key === "d";
    case "shift+u":
      return event.shiftKey && key === "u";
    case "delete":
      return key === "backspace" || key === "delete";
    case "enter":
      return (
        !isPrimary &&
        !event.shiftKey &&
        !event.altKey &&
        key === "enter" &&
        !isInteractiveActivationTarget(event.target)
      );
    default:
      return !isPrimary && !event.shiftKey && !event.altKey && key === matcher;
  }
}

export function useCanvasNodeShortcuts({
  enabled,
  shortcuts,
}: UseCanvasNodeShortcutsOptions) {
  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isEditableOrModalTarget(event.target) ||
        (typeof document !== "undefined" &&
          Boolean(
            document.querySelector(
              '[data-canvas-modal], [data-canvas-image-preview-modal], [role="dialog"][aria-modal="true"]'
            )
          ))
      ) {
        return;
      }

      const shortcut = shortcutsRef.current.find(
        (candidate) =>
          !candidate.disabled && eventMatchesShortcut(event, candidate.matcher)
      );

      if (!shortcut) return;

      event.preventDefault();
      event.stopPropagation();
      shortcut.action();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}
