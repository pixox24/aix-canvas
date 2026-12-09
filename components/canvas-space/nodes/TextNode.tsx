"use client";

import { Position, NodeProps, useReactFlow } from "@xyflow/react";
import { Type, Languages, Loader } from "lucide-react";
import { cn } from "@/lib/utils";
import React, { useState, useRef, useEffect } from "react";
import CanvasNodeShell from "@/components/canvas-space/CanvasNodeShell";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import CanvasResizeCorners from "@/components/canvas-space/CanvasResizeCorners";
import { CanvasInlineCopyButton } from "@/components/canvas-space/CanvasInlineCopyButton";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import {
  buildNodeStatus,
  NodeEmptyState,
} from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import {
  NodePrimaryToolbarActions,
  NodeToolbarAction,
} from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import { useCanvasTextRun } from "@/components/canvas-space/node-runtime/useCanvasTextRun";
import { useTextNodeResolvedInputs } from "@/components/canvas-space/nodes/text/useTextNodeResolvedInputs";
import { useTextNodeRunner } from "@/components/canvas-space/nodes/text/useTextNodeRunner";
import { CANVAS_NODE_PILL_CLASSES } from "@/components/canvas-space/canvas-visual-tokens";
import {
  registerCanvasNodeRunner,
} from "@/components/canvas-space/runtime/node-runners";
import { toast } from "sonner";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import { useCanvasNodeResize } from "@/components/canvas-space/useCanvasNodeResize";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";

type CanvasTextNodeData = {
  label?: string;
  text?: string;
  width?: number | null;
  height?: number | null;
  isFrozen?: boolean;
};

const DEFAULT_TEXT_NODE_SIZE = { width: 400, height: 228 };
const MIN_TEXT_NODE_SIZE = { width: 280, height: 188 };

function TextNode({ data, selected, id }: NodeProps) {
  const nodeData = data as CanvasTextNodeData;
  const runtime = useCanvasRuntime();
  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } =
    useReactFlow();
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const [text, setText] = useState((nodeData.text as string) || "");
  const runLifecycle = useCanvasNodeRunLifecycle();
  const isTranslating = runLifecycle.status === "running";
  const runText = useCanvasTextRun({
    nodeId: id,
    runTranslate: runtime.runTranslate,
    runLifecycle,
    onDelta: setText,
    onError: (message, error) => {
      console.error("Translation failed:", error);
      toast.error(message);
    },
  });
  const nodeStatus = buildNodeStatus({
    runStatus: runLifecycle.status,
    errorMessage: runLifecycle.errorMessage,
  });
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "text",
    data: nodeData as Record<string, unknown>,
  });
  const [isTextFocused, setIsTextFocused] = useState(false);
  const [isTextEditing, setIsTextEditing] = useState(false);

  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle: `Text #${displayId}`,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
  });
  const textEditorRef = useRef<HTMLTextAreaElement>(null);
  const textPreviewPointerRef = useRef<{ x: number; y: number } | null>(null);
  const { onResizeStart, sizeStyle } = useCanvasNodeResize({
    id,
    size: {
      width: nodeData.width,
      height: nodeData.height,
    },
    defaultSize: DEFAULT_TEXT_NODE_SIZE,
    minSize: MIN_TEXT_NODE_SIZE,
  });
  const resolvedInputs = useTextNodeResolvedInputs({
    nodeId: id,
    localText: text,
  });
  const displayedText = resolvedInputs.displayedText;
  const hasUpstream = resolvedInputs.hasUpstreamText;
  const shouldLockTextWheel = isTextFocused && resolvedInputs.isTextEditable;
  const runner = useTextNodeRunner({
    nodeId: id,
    localText: text,
    resolvedText: displayedText,
    textSource: resolvedInputs.textSource,
    isRunning: isTranslating,
    isFrozen,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
    getEdges,
    getNodes,
    setEdges,
  });
  const { handleRunCurrentNode, handleRunToHere } = runner;

  useEffect(() => {
    if (!hasUpstream && typeof nodeData.text === "string") {
      setText(nodeData.text);
    }
  }, [hasUpstream, nodeData.text]);

  useEffect(() => {
    if (!isTextEditing) {
      return;
    }

    textEditorRef.current?.focus();
  }, [isTextEditing]);

  useEffect(() => {
    if (hasUpstream && isTextEditing) {
      setIsTextEditing(false);
    }
  }, [hasUpstream, isTextEditing]);
  
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextText = e.target.value;
    setText(nextText);
    updateNodeData(id, { text: nextText });
  };

  const beginTextEditing = () => {
    if (!resolvedInputs.isTextEditable) {
      return;
    }

    setIsTextEditing(true);
  };

  const handleTextPreviewClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const startPoint = textPreviewPointerRef.current;
    textPreviewPointerRef.current = null;

    if (startPoint) {
      const distance = Math.hypot(
        event.clientX - startPoint.x,
        event.clientY - startPoint.y
      );
      if (distance > 5) {
        return;
      }
    }

    beginTextEditing();
  };

  const handleTranslate = async () => {
    const sourceText = displayedText;
    if (!sourceText.trim()) return;

    const result = await runText({ text: sourceText });
    if (!result) return;

    setText(result);
    updateNodeData(id, { text: result });
  };

  const handleDelete = useCanvasNodeDelete(id, {
    onBeforeDelete: runLifecycle.cancelActiveRun,
  });

  const handleToggleFreeze = () => {
    if (isFrozen) {
      updateNodeData(id, buildCanvasUnfreezePatch());
      return;
    }

    if (!canFreeze) {
      toast.info("Run or add content before freezing this node.");
      return;
    }

    updateNodeData(
      id,
      buildCanvasFreezePatch({
        id,
        type: "text",
        data: nodeData as Record<string, unknown>,
      })
    );
  };

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "text", data: data as Record<string, unknown> },
        "text-in"
      );

      if (frozenOutput) return frozenOutput;

      return await handleRunToHere(context);
    });
  }, [data, handleRunCurrentNode, handleRunToHere, id]);

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.runCurrent.matcher,
        action: () => handleRunCurrentNode(),
        disabled: !runner.canRun,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.freeze.matcher,
        action: handleToggleFreeze,
        disabled: !isFrozen && !canFreeze,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.translate.matcher,
        action: handleTranslate,
        disabled: isTranslating || !displayedText.trim(),
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  const textEditorSlot = (
    <div className="flex-1 p-4">
      <div className="group/prompt relative h-full">
        {isTextEditing && !hasUpstream ? (
          <textarea
            ref={textEditorRef}
            className={cn(
              "scrollbar-subtle nodrag block h-full w-full resize-none border-0 bg-transparent p-0 pr-10 text-[15px] font-medium leading-relaxed text-zinc-200 outline-none placeholder:text-[#737373] disabled:cursor-not-allowed disabled:opacity-75",
              shouldLockTextWheel && "nowheel"
            )}
            value={displayedText}
            onChange={handleTextChange}
            onFocus={() => setIsTextFocused(true)}
            onBlur={() => {
              setIsTextFocused(false);
              setIsTextEditing(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                textEditorRef.current?.blur();
              }
            }}
            placeholder='Try "Happy dog with sunglasses and floating ring"'
          />
        ) : (
          <div
            role={hasUpstream ? undefined : "button"}
            tabIndex={hasUpstream ? undefined : 0}
            className={cn(
              "scrollbar-subtle nowheel block h-full w-full border-0 bg-transparent p-0 pr-10 text-left text-[15px] font-medium leading-relaxed text-zinc-200 outline-none focus-visible:outline-none",
              displayedText
                ? "overflow-y-auto whitespace-pre-wrap"
                : "flex items-center justify-center text-zinc-600",
              hasUpstream ? "cursor-default opacity-80" : "cursor-text"
            )}
            onPointerDown={(event) => {
              textPreviewPointerRef.current = {
                x: event.clientX,
                y: event.clientY,
              };
            }}
            onClick={handleTextPreviewClick}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                beginTextEditing();
              }
            }}
          >
            {displayedText ? (
              displayedText
            ) : hasUpstream ? (
              <NodeEmptyState label="Connected upstream text is empty" />
            ) : (
              <NodeEmptyState label="No text yet" />
            )}
          </div>
        )}
        <CanvasInlineCopyButton
          value={displayedText}
          label="Copy text"
          className="bottom-auto right-0 top-0"
          buttonClassName={CANVAS_NODE_PILL_CLASSES.copyButton}
          successMessage="Text copied to clipboard"
        />
      </div>
    </div>
  );

  return (
    <div
      className="pointer-events-auto relative group"
      data-testid="canvas-node-text"
    >
      <NodeFloatingToolbar
        isVisible={showNodeToolbar}
        offset={36}
        contentClassName="bg-zinc-900/90"
      >
        <NodePrimaryToolbarActions
          onRunCurrent={() => handleRunCurrentNode()}
          runDisabled={!runner.canRun}
          isFrozen={isFrozen}
          canFreeze={canFreeze}
          onToggleFreeze={handleToggleFreeze}
          extraActions={
            <NodeToolbarAction
              label={
                isTranslating
                  ? "停止翻译"
                  : CANVAS_ACTION_SHORTCUTS.translate.label
              }
              shortcut={
                isTranslating
                  ? undefined
                  : CANVAS_ACTION_SHORTCUTS.translate.key
              }
              onClick={
                isTranslating ? runLifecycle.cancelActiveRun : handleTranslate
              }
              disabled={!isTranslating && !displayedText.trim()}
              tone={isTranslating ? "danger" : undefined}
              className={
                isTranslating ? undefined : "hover:text-[var(--canvas-accent)]"
              }
            >
              {isTranslating ? (
                <Loader size={14} className="animate-spin" />
              ) : (
                <Languages size={14} />
              )}
            </NodeToolbarAction>
          }
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </NodeFloatingToolbar>

      <CanvasNodeShell
        title={titleState.title}
        icon={Type}
        tone="text"
        selected={selected}
        hideHeader
        titlePlacement="outside"
        borderless
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={Type}
            data-canvas-node-text-pilot-title=""
          />
        }
        style={sizeStyle}
        className="overflow-visible !border-0 !bg-transparent outline-none"
        bodyClassName="overflow-visible"
        bodyTestId="canvas-node-text-body"
        status={nodeStatus}
        resizeControls={
          <>
            <CanvasResizeCorners
              variant="node"
              visible={selected}
              testIdPrefix="canvas-node-text-resize"
              onResizeStart={onResizeStart}
            />
          </>
        }
        handles={
          <>
            <CanvasPortHandle
              role="target"
              position={Position.Left}
              id="in"
              kind="text"
              style={{ left: 1 }}
            />
            <CanvasPortHandle
              role="source"
              position={Position.Right}
              id="out"
              kind="text"
              style={{ right: 1 }}
            />
          </>
        }
      >
        <div
          data-canvas-node-text-pilot-card=""
          className={cn(
            "relative flex h-full min-h-[188px] w-full flex-col overflow-visible rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
            selected ? "border-[var(--canvas-accent)]" : "border-[#2a2a2a]"
          )}
        >
          {textEditorSlot}
        </div>
      </CanvasNodeShell>
    </div>
  );
}

export default React.memo(TextNode);
