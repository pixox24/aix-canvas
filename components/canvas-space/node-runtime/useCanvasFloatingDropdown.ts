import { useCallback, useEffect, useRef, useState } from "react";

export type CanvasFloatingDropdownPosition = {
  left: number;
  top: number;
  maxHeight: number;
};

export type CanvasFloatingDropdownPlacement =
  | "bottom-start"
  | "top-start";

export function useCanvasFloatingDropdown({
  placement = "bottom-start",
  offset = 10,
}: {
  placement?: CanvasFloatingDropdownPlacement;
  offset?: number;
} = {}) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] =
    useState<CanvasFloatingDropdownPosition | null>(null);

  const close = useCallback(() => setIsOpen(false), []);
  const open = useCallback(() => setIsOpen(true), []);
  const toggle = useCallback(() => setIsOpen((value) => !value), []);

  const measurePosition = useCallback(() => {
    const element = triggerRef.current;
    if (!element || typeof window === "undefined") {
      return null;
    }

    const rect = element.getBoundingClientRect();
    const top =
      placement === "top-start" ? rect.top - offset : rect.bottom + offset;
    const maxHeight =
      placement === "top-start"
        ? Math.max(160, Math.floor(rect.top - 24))
        : Math.max(160, Math.floor(window.innerHeight - top - 24));

    return {
      left: Math.round(rect.left),
      top: Math.round(top),
      maxHeight,
    };
  }, [offset, placement]);

  useEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    const updatePosition = () => {
      setPosition(measurePosition());
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, measurePosition]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function isInsideDropdown(target: Node | null) {
      if (!target) {
        return false;
      }

      if (
        target instanceof Element &&
        target.closest("[data-canvas-dropdown]")
      ) {
        return true;
      }

      return Boolean(
        triggerRef.current?.contains(target) || menuRef.current?.contains(target)
      );
    }

    function handlePointerDownOutside(event: PointerEvent) {
      const target = event.target as Node | null;
      if (isInsideDropdown(target)) {
        return;
      }

      close();
    }

    function handleFocusOutside(event: FocusEvent) {
      const target = event.target as Node | null;
      if (isInsideDropdown(target)) {
        return;
      }

      close();
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      close();
    }

    document.addEventListener("pointerdown", handlePointerDownOutside, true);
    document.addEventListener("focusin", handleFocusOutside, true);
    document.addEventListener("keydown", handleEscape, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDownOutside, true);
      document.removeEventListener("focusin", handleFocusOutside, true);
      document.removeEventListener("keydown", handleEscape, true);
    };
  }, [close, isOpen]);

  return {
    triggerRef,
    menuRef,
    isOpen,
    position,
    placement,
    setIsOpen,
    open,
    close,
    toggle,
  };
}
