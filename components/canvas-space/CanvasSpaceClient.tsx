"use client";

import { ReactFlowProvider } from "@xyflow/react";
import CanvasLayout from "@/components/canvas-space/Layout";
import { EditorProvider } from "@/components/canvas-space/EditorContext";
import { CanvasRuntimeProvider } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { buildCanvasStorageKey } from "@/lib/canvas-space/persistence";
import type { CanvasAIModelOption } from "@/lib/canvas-space/ai-model-options";
import type { FrontendModelConfig } from "@/lib/model-config";
import "@/components/canvas-space/styles.css";

export default function CanvasSpaceClient({
  aiModels,
  models,
  userId,
}: {
  aiModels: CanvasAIModelOption[];
  models: FrontendModelConfig[];
  userId: string | null;
}) {
  const storageKey = buildCanvasStorageKey(userId);

  return (
    <div className="fixed inset-0 bg-[#111113] text-primary">
      <div className="canvas-space-root h-full w-full overflow-hidden font-sans select-none">
        <ReactFlowProvider>
          <CanvasRuntimeProvider
            aiModels={aiModels}
            models={models}
            userId={userId}
          >
            <EditorProvider>
              <CanvasLayout storageKey={storageKey} />
            </EditorProvider>
          </CanvasRuntimeProvider>
        </ReactFlowProvider>
      </div>
    </div>
  );
}
