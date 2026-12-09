"use client";

import { Brush, Maximize2, Upload } from "lucide-react";
import { motion } from "framer-motion";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import {
  NodePrimaryToolbarActions,
  NodeToolbarAction,
} from "@/components/canvas-space/node-runtime/NodeToolbarActions";

export function ImageEditToolbar({
  visible,
  isRunning,
  hasPreviewImage,
  isFrozen,
  canFreeze,
  onRunCurrent,
  onCancelRun,
  onToggleFreeze,
  onUpload,
  onAnnotate,
  onView,
  onDuplicate,
  onDelete,
}: {
  visible: boolean;
  isRunning: boolean;
  hasPreviewImage: boolean;
  isFrozen: boolean;
  canFreeze: boolean;
  onRunCurrent: () => void;
  onCancelRun?: () => void;
  onToggleFreeze: () => void;
  onUpload: () => void;
  onAnnotate: () => void;
  onView: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <NodeFloatingToolbar
      isVisible={visible}
      offset={36}
      contentClassName="bg-zinc-900/90"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="flex items-center gap-1"
      >
        <NodePrimaryToolbarActions
          onRunCurrent={onRunCurrent}
          isRunning={isRunning}
          onCancelRun={onCancelRun}
          runDisabled={isRunning}
          isFrozen={isFrozen}
          canFreeze={canFreeze}
          onToggleFreeze={onToggleFreeze}
          extraActions={
            <>
              <NodeToolbarAction
                icon={Upload}
                label={CANVAS_ACTION_SHORTCUTS.upload.label}
                shortcut={CANVAS_ACTION_SHORTCUTS.upload.key}
                onClick={onUpload}
              />
              {hasPreviewImage ? (
                <>
                  <NodeToolbarAction
                    icon={Brush}
                    label={CANVAS_ACTION_SHORTCUTS.annotate.label}
                    shortcut={CANVAS_ACTION_SHORTCUTS.annotate.key}
                    onClick={onAnnotate}
                  />
                  <NodeToolbarAction
                    icon={Maximize2}
                    label={CANVAS_ACTION_SHORTCUTS.view.label}
                    shortcut={CANVAS_ACTION_SHORTCUTS.view.key}
                    onClick={onView}
                  />
                </>
              ) : null}
            </>
          }
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </motion.div>
    </NodeFloatingToolbar>
  );
}
