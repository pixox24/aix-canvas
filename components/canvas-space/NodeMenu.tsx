"use client";

import { useReactFlow } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import CanvasNodeMenuList from "@/components/canvas-space/CanvasNodeMenuList";
import {
  getCanvasNodeMenuItem,
  isCanvasNodeMenuType,
} from "@/components/canvas-space/canvas-node-registry";
import {
  getCanvasNodePositionNextToAnchor,
  getCanvasNodeSize,
} from "@/lib/canvas-space/node-placement";

const MENU_VIEWPORT_MARGIN = 12;

export default function NodeMenu({ onClose }: { onClose: () => void }) {
  const { addNodes, screenToFlowPosition, getNodes } = useReactFlow();
  const menuRef = useRef<HTMLDivElement>(null);
  const [verticalOffset, setVerticalOffset] = useState(0);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || typeof window === "undefined") {
      return;
    }

    const rect = el.getBoundingClientRect();
    let deltaY = 0;
    if (rect.bottom > window.innerHeight - MENU_VIEWPORT_MARGIN) {
      deltaY = window.innerHeight - MENU_VIEWPORT_MARGIN - rect.bottom;
    }
    if (rect.top + deltaY < MENU_VIEWPORT_MARGIN) {
      deltaY = MENU_VIEWPORT_MARGIN - rect.top;
    }
    if (deltaY !== 0) {
      setVerticalOffset(deltaY);
    }
  }, []);

  const handleAddNode = (type: string) => {
    if (!isCanvasNodeMenuType(type)) {
      return;
    }

    const existingNodes = getNodes();
    const selectedAnchor = existingNodes.find((node) => node.selected) ?? null;
    const nodeSize = getCanvasNodeSize(type);

    let position: { x: number; y: number };
    if (selectedAnchor) {
      position = getCanvasNodePositionNextToAnchor({
        type,
        anchorType: selectedAnchor.type ?? "",
        anchorPosition: selectedAnchor.position,
      });
    } else {
      // Smart 2D staggered placement near the current viewport center instead of endless X-axis march
      const index = existingNodes.length % 9;
      const col = index % 3;
      const row = Math.floor(index / 3);
      const jitterX = (col - 1) * 44;
      const jitterY = (row - 1) * 36;
      const centerFlow = screenToFlowPosition({
        x: window.innerWidth / 2 + jitterX,
        y: window.innerHeight / 2 + jitterY,
      });
      position = {
        x: Math.round(centerFlow.x - nodeSize.width / 2),
        y: Math.round(centerFlow.y - nodeSize.height / 2),
      };
    }

    const menuItem = getCanvasNodeMenuItem(type);
    addNodes({
      id: `${type}-${Date.now()}`,
      type,
      selected: true,
      position,
      data: {
        ...(type === "image" ? { type: "image", sourceMode: "generate" } : {}),
        ...(type === "imageAsset" ? { type: "imageAsset" } : {}),
        label: menuItem?.label || type,
        prompt: "",
      },
    });

    onClose();
  };

  return (
    <div
      ref={menuRef}
      style={{ top: verticalOffset }}
      className="pointer-events-auto absolute left-[64px] z-50 sm:left-[72px]"
    >
      <CanvasNodeMenuList onSelect={handleAddNode} onClose={onClose} />
    </div>
  );
}
