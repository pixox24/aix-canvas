"use client";

import { useEffect, useState } from "react";
import { shouldIgnoreCanvasShortcut } from "./canvas-persistence-helpers";

export function useCanvasGlobalShortcuts({
  undo,
  redo,
  duplicateSelection,
  fitCanvasToAllNodes,
  focusSelectedNodes,
  selectAllNodes,
  createGroupFromSelection,
  runSelectionOrAll,
  openCommandPalette,
  toggleShortcutsHelp,
  copySelectedCanvasNodes,
  scheduleNodePasteFallback,
  deleteSelectedCanvasElements,
  setActiveTool,
  zoomIn,
  zoomOut,
  zoomTo,
}: {
  undo: () => void;
  redo: () => void;
  duplicateSelection: () => unknown;
  fitCanvasToAllNodes: () => void;
  focusSelectedNodes?: () => void;
  selectAllNodes?: () => void;
  createGroupFromSelection?: () => void;
  runSelectionOrAll?: () => void;
  openCommandPalette?: () => void;
  toggleShortcutsHelp?: () => void;
  copySelectedCanvasNodes: () => unknown;
  scheduleNodePasteFallback: () => boolean;
  deleteSelectedCanvasElements: () => boolean;
  setActiveTool: (tool: string) => void;
  zoomIn: (options?: { duration?: number }) => Promise<boolean>;
  zoomOut: (options?: { duration?: number }) => Promise<boolean>;
  zoomTo: (zoomLevel: number, options?: { duration?: number }) => Promise<boolean>;
}) {
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isModifierPressed = event.ctrlKey || event.metaKey;

      // ⌘K works even when focused inside some inputs, unless a modal is already open
      if (isModifierPressed && !event.shiftKey && !event.altKey && key === "k") {
        const modalOpen = Boolean(document.querySelector("[data-canvas-modal]"));
        if (!modalOpen && openCommandPalette) {
          event.preventDefault();
          openCommandPalette();
          return;
        }
      }

      if (shouldIgnoreCanvasShortcut(event)) {
        return;
      }

      if (
        event.code === "Space" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        setIsSpacePressed(true);
        return;
      }

      if (
        event.key === "Tab" &&
        !isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        openCommandPalette
      ) {
        event.preventDefault();
        openCommandPalette();
        return;
      }

      if (
        !isModifierPressed &&
        !event.altKey &&
        (event.key === "?" || (event.shiftKey && event.key === "/")) &&
        toggleShortcutsHelp
      ) {
        event.preventDefault();
        toggleShortcutsHelp();
        return;
      }

      if (isModifierPressed && key === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        key === "a" &&
        selectAllNodes
      ) {
        event.preventDefault();
        selectAllNodes();
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        key === "g" &&
        createGroupFromSelection
      ) {
        event.preventDefault();
        createGroupFromSelection();
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        event.key === "Enter" &&
        runSelectionOrAll
      ) {
        event.preventDefault();
        runSelectionOrAll();
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        key === "d"
      ) {
        event.preventDefault();
        void duplicateSelection();
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        key === "0"
      ) {
        event.preventDefault();
        void zoomTo(1, { duration: 200 });
        return;
      }

      if (
        (isModifierPressed && !event.shiftKey && !event.altKey && key === "1") ||
        (!isModifierPressed &&
          event.shiftKey &&
          !event.altKey &&
          (event.code === "Digit1" || key === "!"))
      ) {
        event.preventDefault();
        fitCanvasToAllNodes();
        return;
      }

      if (!isModifierPressed && !event.shiftKey && !event.altKey && key === "f" && focusSelectedNodes) {
        event.preventDefault();
        focusSelectedNodes();
        return;
      }

      if (isModifierPressed && !event.altKey && (key === "=" || key === "+")) {
        event.preventDefault();
        void zoomIn({ duration: 160 });
        return;
      }

      if (isModifierPressed && !event.altKey && (key === "-" || key === "_")) {
        event.preventDefault();
        void zoomOut({ duration: 160 });
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        key === "c"
      ) {
        if (copySelectedCanvasNodes()) {
          event.preventDefault();
        }
        return;
      }

      if (
        isModifierPressed &&
        !event.shiftKey &&
        !event.altKey &&
        key === "v"
      ) {
        scheduleNodePasteFallback();
        return;
      }

      if (!isModifierPressed && key === "v") {
        event.preventDefault();
        setActiveTool("pointer");
        return;
      }

      if (!isModifierPressed && key === "h") {
        event.preventDefault();
        setActiveTool("hand");
        return;
      }

      if (
        !isModifierPressed &&
        (event.key === "Backspace" || event.key === "Delete")
      ) {
        if (deleteSelectedCanvasElements()) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        setIsSpacePressed(false);
      }
    };

    const handleWindowBlur = () => {
      setIsSpacePressed(false);
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    window.addEventListener("keyup", handleKeyUp, { capture: true });
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
      window.removeEventListener("keyup", handleKeyUp, { capture: true });
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [
    copySelectedCanvasNodes,
    createGroupFromSelection,
    deleteSelectedCanvasElements,
    duplicateSelection,
    fitCanvasToAllNodes,
    focusSelectedNodes,
    openCommandPalette,
    redo,
    runSelectionOrAll,
    scheduleNodePasteFallback,
    selectAllNodes,
    setActiveTool,
    toggleShortcutsHelp,
    undo,
    zoomIn,
    zoomOut,
    zoomTo,
  ]);

  return { isSpacePressed };
}
