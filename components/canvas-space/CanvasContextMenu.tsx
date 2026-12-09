"use client";

import { toast } from "sonner";
import { useReactFlow } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import CanvasNodeMenuList from "@/components/canvas-space/CanvasNodeMenuList";
import {
  getCanvasNodeMenuItem,
  isCanvasNodeMenuType,
} from "@/components/canvas-space/canvas-node-registry";
import {
  findCanvasCompatibleHandleId,
  getCanvasNodeHandleKind,
  isCanvasConnectionAllowed,
} from "@/lib/canvas-space/connection-rules";
import { getCanvasNodeSize } from "@/lib/canvas-space/node-placement";

const MENU_VIEWPORT_MARGIN = 12;

interface CanvasContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  connectingInfo?: {
    nodeId: string;
    handleId: string | null;
    handleType: "source" | "target";
  } | null;
}

export default function CanvasContextMenu({
  x,
  y,
  onClose,
  connectingInfo,
}: CanvasContextMenuProps) {
  const { addNodes, addEdges, screenToFlowPosition, getNodes } = useReactFlow();
  const menuRef = useRef<HTMLDivElement>(null);
  const [clampedPos, setClampedPos] = useState({ left: x, top: y });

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
      setClampedPos({ left: x, top: y });
      return;
    }

    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(
      MENU_VIEWPORT_MARGIN,
      window.innerWidth - rect.width - MENU_VIEWPORT_MARGIN
    );
    const maxTop = Math.max(
      MENU_VIEWPORT_MARGIN,
      window.innerHeight - rect.height - MENU_VIEWPORT_MARGIN
    );

    setClampedPos({
      left: Math.min(Math.max(MENU_VIEWPORT_MARGIN, x), maxLeft),
      top: Math.min(Math.max(MENU_VIEWPORT_MARGIN, y), maxTop),
    });
  }, [x, y]);

  const handleAddNode = (type: string) => {
    if (!isCanvasNodeMenuType(type)) {
      return;
    }

    const newNodeSize = getCanvasNodeSize(type);
    const cursorFlow = screenToFlowPosition({ x, y });
    let position = {
      x: Math.round(cursorFlow.x - newNodeSize.width / 2),
      y: Math.round(cursorFlow.y - newNodeSize.height / 2),
    };

    const sourceNode = connectingInfo
      ? getNodes().find((n) => n.id === connectingInfo.nodeId)
      : null;
    if (sourceNode && connectingInfo) {
      const isTarget = connectingInfo.handleType === "target";
      const nodeWidth = sourceNode.measured?.width ?? 400;
      const gap = 96;

      position = {
        x: isTarget
          ? sourceNode.position.x - newNodeSize.width - gap
          : sourceNode.position.x + nodeWidth + gap,
        y: sourceNode.position.y,
      };
    }

    const newNodeId = `${type}-${Date.now()}`;
    const menuItem = getCanvasNodeMenuItem(type);

    addNodes({
      id: newNodeId,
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

    if (connectingInfo) {
      const isTarget = connectingInfo.handleType === "target";
      const sourceNodeType = isTarget ? type : sourceNode?.type ?? null;
      const targetNodeType = isTarget ? sourceNode?.type ?? null : type;
      const upstreamHandleKind = sourceNode
        ? getCanvasNodeHandleKind(
            sourceNode.type,
            connectingInfo.handleType,
            connectingInfo.handleId
          )
        : null;

      const source = isTarget ? newNodeId : connectingInfo.nodeId;
      const target = isTarget ? connectingInfo.nodeId : newNodeId;
      let sourceHandle: string | null = isTarget
        ? findCanvasCompatibleHandleId(type, "source", upstreamHandleKind)
        : connectingInfo.handleId;
      let targetHandle: string | null = isTarget
        ? connectingInfo.handleId
        : findCanvasCompatibleHandleId(type, "target", upstreamHandleKind);

      const canAutoLink =
        Boolean(sourceNode && connectingInfo) &&
        isCanvasConnectionAllowed({
          sourceNodeType,
          sourceHandleId: sourceHandle,
          targetNodeType,
          targetHandleId: targetHandle,
        });

      if (!canAutoLink) {
        if (connectingInfo.handleId && upstreamHandleKind) {
          toast.error("该节点类型无法与当前端口自动相连。");
        }
        sourceHandle = null;
        targetHandle = null;
      }

      if (sourceHandle && targetHandle) {
        addEdges({
          id: `e-${source}-${target}-${Date.now()}`,
          source,
          target,
          sourceHandle,
          targetHandle,
          type: "custom",
        });
      }
    }

    onClose();
  };

  return (
    <div
      ref={menuRef}
      className="pointer-events-auto fixed z-50"
      style={{ left: clampedPos.left, top: clampedPos.top }}
    >
      <CanvasNodeMenuList onSelect={handleAddNode} onClose={onClose} />
    </div>
  );
}
