"use client";

import { useStore } from "@xyflow/react";
import dynamic from "next/dynamic";
import LeftToolbar from "@/components/canvas-space/LeftToolbar";
import CanvasArea from "@/components/canvas-space/CanvasArea";
import CanvasProfilerBoundary from "@/components/canvas-space/CanvasProfilerBoundary";
import { useEditorProperties } from "@/components/canvas-space/EditorContext";

const RightPanel = dynamic(
  () => import("@/components/canvas-space/RightPanel"),
  { ssr: false }
);

export default function Layout({
  storageKey,
}: {
  storageKey: string;
}) {
  const { propertiesNodeId, setPropertiesNodeId } = useEditorProperties();
  const propertiesPanelNodeId = useStore((state) => {
    if (!propertiesNodeId) {
      return null;
    }

    const node =
      state.nodeLookup.get(propertiesNodeId)?.internals.userNode ?? null;
    return node ? node.id : null;
  });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="canvas-space-canvas-surface absolute inset-0 overflow-hidden">
        <CanvasProfilerBoundary id="CanvasArea">
          <CanvasArea storageKey={storageKey} />
        </CanvasProfilerBoundary>

        {/* Floating UI Layers */}
        <div className="absolute inset-0 pointer-events-none z-30 flex justify-between px-3 pb-4 sm:px-4">
          <LeftToolbar />

          {propertiesPanelNodeId && (
            <div className="pointer-events-auto mt-16 mr-1 sm:mr-2">
              <RightPanel
                nodeId={propertiesPanelNodeId}
                onClose={() => setPropertiesNodeId(null)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
