"use client";

import { Plus, X, Undo2, Redo2, Library } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import NodeMenu from "@/components/canvas-space/NodeMenu";
import { useEditorHistory } from "@/components/canvas-space/EditorContext";
import { cn } from "@/lib/utils";

const MaterialLibraryModal = dynamic(
  () => import("@/components/canvas-space/MaterialLibrary/MaterialLibraryModal"),
  { ssr: false }
);

const HISTORY_TOOLS = [
  { id: "undo", icon: Undo2, title: "撤销 (⌘Z)" },
  { id: "redo", icon: Redo2, title: "重做 (⌘⇧Z)" },
] as const;

export default function LeftToolbar() {
  const { undo, redo, canUndo, canRedo } = useEditorHistory();
  const [isNodeMenuOpen, setIsNodeMenuOpen] = useState(false);
  const [isMaterialLibraryOpen, setIsMaterialLibraryOpen] = useState(false);

  const handleHistoryToolClick = (id: "undo" | "redo") => {
    if (id === "undo") {
      undo();
    } else {
      redo();
    }
  };

  const handleOpenMaterialLibrary = () => {
    setIsNodeMenuOpen(false);
    setIsMaterialLibraryOpen(true);
  };

  return (
    <div className="relative flex items-start h-fit self-center -mt-20">
      <div className="pointer-events-auto flex flex-col items-center gap-1 bg-zinc-900/90 border border-zinc-800 rounded-lg p-2 backdrop-blur-md z-50">
        <button
          onClick={() => setIsNodeMenuOpen(!isNodeMenuOpen)}
          className={cn(
            "p-2.5 rounded-lg transition-all duration-200 border w-full flex items-center justify-center mb-1",
            isNodeMenuOpen
              ? "bg-zinc-800 border-zinc-700/50 text-white"
              : "bg-transparent border-transparent text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200 hover:border-zinc-700/50"
          )}
          title="添加节点"
          aria-label="添加节点"
        >
          {isNodeMenuOpen ? <X size={20} strokeWidth={2.5} /> : <Plus size={20} strokeWidth={2.5} />}
        </button>

        <div className="w-8 h-[1px] bg-zinc-800/80 my-1" />

        <button
          onClick={handleOpenMaterialLibrary}
          className={cn(
            "p-2.5 rounded-lg transition-all duration-200 border w-full flex items-center justify-center",
            "bg-transparent border-transparent text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200 hover:border-zinc-700/50"
          )}
          title="本地素材库"
          aria-label="本地素材库"
        >
          <Library size={20} strokeWidth={2} />
        </button>

        <div className="w-8 h-[1px] bg-zinc-800/80 my-1" />

        {HISTORY_TOOLS.map((tool) => {
          const isDisabled =
            (tool.id === "undo" && !canUndo) || (tool.id === "redo" && !canRedo);
          return (
            <div key={tool.id} className="relative flex flex-col items-center w-full">
              <button
                onClick={() => handleHistoryToolClick(tool.id)}
                disabled={isDisabled}
                className={cn(
                  "p-2.5 rounded-lg transition-all duration-200 border w-full flex items-center justify-center",
                  "bg-transparent border-transparent text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200 hover:border-zinc-700/50",
                  isDisabled
                    ? "opacity-30 cursor-not-allowed hover:bg-transparent hover:text-zinc-400 hover:border-transparent"
                    : ""
                )}
                title={tool.title}
              >
                <tool.icon size={20} strokeWidth={2} />
              </button>
            </div>
          );
        })}
      </div>

      {isNodeMenuOpen && <NodeMenu onClose={() => setIsNodeMenuOpen(false)} />}

      <MaterialLibraryModal
        open={isMaterialLibraryOpen}
        onClose={() => setIsMaterialLibraryOpen(false)}
      />
    </div>
  );
}
