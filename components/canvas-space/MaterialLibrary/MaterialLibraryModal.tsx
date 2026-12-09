"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useReactFlow } from "@xyflow/react";
import { toast } from "sonner";
import MaterialLibraryNav, { type MaterialTab } from "./MaterialLibraryNav";
import MaterialDeleteConfirmDialog, {
  type MaterialDeleteReferenceSummary,
} from "./MaterialDeleteConfirmDialog";
import MaterialHistoryContent from "./MaterialHistoryContent";
import MaterialUploadContent from "./MaterialUploadContent";
import {
  getCanvasNodeAddScreenPoint,
  getCanvasNodeCenter,
  getCanvasNodeSize,
} from "@/lib/canvas-space/node-placement";
import { createCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  buildCanvasImageStackPatch,
  createCanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import {
  CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
  buildCanvasImageAssetNodeSize,
} from "@/lib/canvas-space/node-resize";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import {
  inspectLocalMaterialReferences,
  loadLocalMaterialSummary,
  removeLocalMaterialItem,
  resolveLocalMaterialOriginalUrl,
  type LocalMaterialItem,
  type LocalMaterialSummary,
} from "@/lib/local-store/material-library";
import { subscribeLocalMediaChanges } from "@/lib/local-store/media-store";
import {
  collectReferencedMediaIds,
  dehydrateCanvasValueSync,
  reconcileHydratedNodeData,
} from "@/lib/local-store/state-hydration";
import { parseIdbMediaUri } from "@/lib/local-store/types";

type MaterialImageNodeType = "imageAsset";

const EMPTY_SUMMARY: LocalMaterialSummary = {
  historyCount: 0,
  uploadCount: 0,
  totalBytes: 0,
};

const FOCUSABLE_MODAL_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function createMaterialNodeId(type: MaterialImageNodeType) {
  const randomId =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  return `${type}-${randomId}`;
}

function getImageAspect(width: number | null, height: number | null) {
  if (
    typeof width === "number" &&
    Number.isFinite(width) &&
    width > 0 &&
    typeof height === "number" &&
    Number.isFinite(height) &&
    height > 0
  ) {
    return width / height;
  }

  return null;
}

function isHTMLElement(value: Element | null): value is HTMLElement {
  return value instanceof HTMLElement;
}

function getFocusableModalElements(container: HTMLElement | null) {
  if (!container) return [];

  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_MODAL_SELECTOR)
  ).filter((element) => {
    if (element.closest('[aria-hidden="true"]')) {
      return false;
    }

    if (element.hasAttribute("disabled")) {
      return false;
    }

    if (element.getAttribute("aria-disabled") === "true") {
      return false;
    }

    return element.tabIndex >= 0 && !element.hidden;
  });
}

function focusFirstFocusableElement(container: HTMLElement | null) {
  const firstFocusable = getFocusableModalElements(container)[0] ?? container;
  firstFocusable?.focus({ preventScroll: true });
}

function scrubDeletedMediaFromValue(value: unknown, deletedMediaId: string): unknown {
  if (typeof value === "string") {
    const parsed = parseIdbMediaUri(value);
    return parsed?.mediaId === deletedMediaId ? "" : value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubDeletedMediaFromValue(item, deletedMediaId));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const record = value as Record<string, unknown>;
  if (
    typeof record.mediaAssetId === "string" &&
    record.mediaAssetId.trim() === deletedMediaId
  ) {
    return null;
  }

  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(record)) {
    next[key] = scrubDeletedMediaFromValue(item, deletedMediaId);
  }
  return next;
}

export default function MaterialLibraryModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<MaterialTab>("uploads");
  const [mounted, setMounted] = useState(false);
  const [summary, setSummary] = useState<LocalMaterialSummary>(EMPTY_SUMMARY);
  const [pendingDeleteItem, setPendingDeleteItem] =
    useState<LocalMaterialItem | null>(null);
  const [pendingDeleteRefs, setPendingDeleteRefs] =
    useState<MaterialDeleteReferenceSummary | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastActiveElementRef = useRef<HTMLElement | null>(null);
  const { addNodes, screenToFlowPosition, setCenter, getNodes, setNodes, getZoom } =
    useReactFlow();

  useEffect(() => {
    setMounted(true);
  }, []);

  const refreshSummary = useCallback(async () => {
    try {
      const nextSummary = await loadLocalMaterialSummary();
      setSummary(nextSummary);
    } catch {
      // Keep last known summary.
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void refreshSummary();
    return subscribeLocalMediaChanges(() => {
      void refreshSummary();
    });
  }, [open, refreshSummary]);

  useEffect(() => {
    if (!open) return;
    lastActiveElementRef.current = isHTMLElement(document.activeElement)
      ? document.activeElement
      : null;

    const frameId = window.requestAnimationFrame(() => {
      focusFirstFocusableElement(dialogRef.current);
    });

    return () => {
      window.cancelAnimationFrame(frameId);
      if (lastActiveElementRef.current?.isConnected) {
        lastActiveElementRef.current.focus();
      }
      lastActiveElementRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const addNodeAtCenter = useCallback(
    (
      type: MaterialImageNodeType,
      createData: (nodeId: string) => Record<string, unknown>
    ) => {
      const existingNodesCount = getNodes().length;
      const offset = existingNodesCount * 20;
      const nodeId = createMaterialNodeId(type);

      const screenPoint = getCanvasNodeAddScreenPoint({
        type,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        offset,
      });

      const position = screenToFlowPosition(screenPoint);
      const size = getCanvasNodeSize(type);

      addNodes({
        id: nodeId,
        type,
        position,
        data: createData(nodeId),
        width: size.width,
        height: size.height,
      });

      const center = getCanvasNodeCenter({ type, position });
      const currentZoom = getZoom();
      window.setTimeout(() => {
        setCenter(center.x, center.y, { zoom: currentZoom, duration: 320 });
      }, 50);
    },
    [addNodes, screenToFlowPosition, setCenter, getNodes, getZoom]
  );

  const handleDialogKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusableElements = getFocusableModalElements(dialog);
      if (focusableElements.length === 0) {
        e.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;
      const focusIsInsideDialog =
        activeElement instanceof Node && dialog.contains(activeElement);

      if (e.shiftKey) {
        if (!focusIsInsideDialog || activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus({ preventScroll: true });
        }
        return;
      }

      if (!focusIsInsideDialog || activeElement === lastElement) {
        e.preventDefault();
        firstElement?.focus({ preventScroll: true });
      }
    },
    []
  );

  const handleRequestDeleteMaterial = useCallback(
    async (item: LocalMaterialItem) => {
      const currentNodes = getNodes();
      const inCurrentCanvas = currentNodes.some((node) => {
        if (!node.data) return false;
        const dehydratedData = dehydrateCanvasValueSync(node.data, (url) =>
          localBlobManager.lookupManagedObjectUrl(url)
        );
        return collectReferencedMediaIds(dehydratedData).includes(item.id);
      });

      const report = await inspectLocalMaterialReferences(item.id).catch(() => ({
        isReferenced: false,
        projectIds: [],
        projectNames: [],
        referencedInDrafts: false,
      }));

      setPendingDeleteItem(item);
      setPendingDeleteRefs({
        inCurrentCanvas,
        projectNames: report.projectNames,
        referencedInDrafts: report.referencedInDrafts,
      });
    },
    [getNodes]
  );

  const handleConfirmDeleteMaterial = useCallback(async () => {
    if (!pendingDeleteItem || isConfirmingDelete) {
      return;
    }

    const targetItem = pendingDeleteItem;
    const wasInCurrentCanvas = Boolean(pendingDeleteRefs?.inCurrentCanvas);
    setIsConfirmingDelete(true);

    try {
      const dehydratedBeforeRevoke = wasInCurrentCanvas
        ? new Map(
            getNodes().map((node) => [
              node.id,
              node.data
                ? dehydrateCanvasValueSync(node.data, (url) =>
                    localBlobManager.lookupManagedObjectUrl(url)
                  )
                : undefined,
            ])
          )
        : null;

      await removeLocalMaterialItem(targetItem.id);

      if (wasInCurrentCanvas && dehydratedBeforeRevoke) {
        setNodes((currentNodes) =>
          currentNodes.map((node) => {
            const snapshotData = dehydratedBeforeRevoke.get(node.id);
            if (
              !node.data ||
              !snapshotData ||
              !collectReferencedMediaIds(snapshotData).includes(targetItem.id)
            ) {
              return node;
            }

            const scrubbedLive = scrubDeletedMediaFromValue(
              dehydrateCanvasValueSync(node.data, (url) =>
                localBlobManager.lookupManagedObjectUrl(url)
              ),
              targetItem.id
            );
            const cleaned = scrubDeletedMediaFromValue(
              snapshotData,
              targetItem.id
            ) as Record<string, unknown>;
            const reconciled = reconcileHydratedNodeData(node.type, {
              ...(typeof scrubbedLive === "object" && scrubbedLive
                ? (scrubbedLive as Record<string, unknown>)
                : {}),
              ...cleaned,
            });
            return {
              ...node,
              data: reconciled,
            };
          })
        );
      }

      setPendingDeleteItem(null);
      setPendingDeleteRefs(null);
      toast.success("已从本地素材库删除");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除素材失败。");
    } finally {
      setIsConfirmingDelete(false);
    }
  }, [
    getNodes,
    isConfirmingDelete,
    pendingDeleteItem,
    pendingDeleteRefs?.inCurrentCanvas,
    setNodes,
  ]);

  const handleSelectLocalMaterial = useCallback(
    async (item: LocalMaterialItem) => {
      const liveImageUrl = await resolveLocalMaterialOriginalUrl(item);
      addNodeAtCenter("imageAsset", (nodeId) => {
        const label =
          item.prompt?.trim() ||
          item.fileName?.trim() ||
          item.modelName?.trim() ||
          "Image Asset";
        const aspect = getImageAspect(item.width, item.height);
        const fitSize = buildCanvasImageAssetNodeSize({
          aspect,
          maxSize: CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE,
        });
        const imageAsset = createCanvasImageAssetRef({
          mediaAssetId: item.id,
          imageUrl: liveImageUrl,
          thumbnailUrl: item.thumbnailUrl,
        });

        return {
          type: "imageAsset",
          label,
          fileName: item.fileName,
          ...(item.prompt
            ? { prompt: item.prompt, promptText: item.prompt }
            : {}),
          ...(item.modelName ? { modelName: item.modelName } : {}),
          createdAt: item.createdAt,
          ...buildCanvasImageStackPatch([
            createCanvasImageStackItem({
              id: `${nodeId}-image-1`,
              imageSrc: liveImageUrl,
              label,
              imageAsset,
              aspect,
              width: item.width,
              height: item.height,
              mimeType: item.mimeType,
              bytes: item.fileSizeBytes,
              createdAt: item.createdAt,
            }),
          ]),
          ...(fitSize ? { ...fitSize, sizeMode: "auto" as const } : {}),
        };
      });
      toast.success("已添加到画布");
    },
    [addNodeAtCenter]
  );

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-modal flex items-center justify-center px-[12px] py-[24px] sm:px-[24px] sm:py-[32px]"
          data-canvas-modal
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-[rgba(0,0,0,0.7)]"
            onClick={onClose}
          />

          {/* Modal container */}
          <motion.div
            ref={dialogRef}
            className="bg-[#141414] flex flex-col max-h-[85vh] max-w-[90vw] relative rounded-[16px] w-full"
            style={{ height: "min(960px, 85vh)", width: "min(1760px, 90vw)" }}
            role="dialog"
            aria-modal="true"
            aria-label="本地素材库"
            data-canvas-modal
            tabIndex={-1}
            onKeyDown={handleDialogKeyDown}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">
                  本地素材库
                </h2>
                <span className="text-xs text-zinc-400">
                  点击任意图片即可一键插入当前画布
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭本地素材库"
                className="flex size-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#1e1e1e] text-zinc-300 transition-colors hover:bg-[#2a2a2a] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Content */}
            <div className="bg-[#101010] flex flex-1 flex-col min-h-0 overflow-hidden p-[8px] rounded-b-[16px] w-full">
              <div className="flex flex-1 gap-[4px] min-h-0 w-full">
                <MaterialLibraryNav
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  summary={summary}
                />

                <div
                  id={`material-library-panel-${activeTab}`}
                  role="tabpanel"
                  aria-labelledby={`material-library-tab-${activeTab}`}
                  className="bg-[#242424] flex flex-1 flex-col min-w-0 overflow-hidden rounded-[12px]"
                >
                  {activeTab === "history" ? (
                    <MaterialHistoryContent
                      onSelect={(item) => void handleSelectLocalMaterial(item)}
                      onRequestDelete={handleRequestDeleteMaterial}
                    />
                  ) : (
                    <MaterialUploadContent
                      onSelect={(item) => void handleSelectLocalMaterial(item)}
                      onRequestDelete={handleRequestDeleteMaterial}
                    />
                  )}
                </div>
              </div>
            </div>

            <MaterialDeleteConfirmDialog
              item={pendingDeleteItem}
              references={pendingDeleteRefs}
              isDeleting={isConfirmingDelete}
              onCancel={() => {
                if (!isConfirmingDelete) {
                  setPendingDeleteItem(null);
                  setPendingDeleteRefs(null);
                }
              }}
              onConfirm={() => void handleConfirmDeleteMaterial()}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
