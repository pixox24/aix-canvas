import type { Edge, Node } from "@xyflow/react";
import { stripCanvasVisualQaNodeData } from "@/components/canvas-space/canvas-visual-qa-bridge";
import type { CanvasGroup } from "@/lib/canvas-space/groups";
import { stripTransientCanvasNodeData } from "@/lib/canvas-space/image-persistence";
import {
  buildCanvasAssetDraftStorageKey,
  parseCanvasAssetLocalDraft,
  parseCanvasState,
  serializeCanvasState,
  type CanvasPersistedState,
} from "@/lib/canvas-space/persistence";
import { localBlobManager } from "@/lib/local-store";

export const DEFAULT_VIEWPORT = { x: 0, y: 0, zoom: 1 };
export const IMAGE_STACK_DROP_ARM_DELAY_MS = 200;
export const CANVAS_CLOUD_SNAPSHOT_SCHEMA = "ooxoo.canvas.asset";
export const CANVAS_CLOUD_SNAPSHOT_VERSION = 1;
export const CANVAS_VERSION_QUERY_PARAM = "canvasAsset";
export const CANVAS_NEW_QUERY_PARAM = "new";
export const CANVAS_RESUME_QUERY_PARAM = "resume";
export const CANVAS_LOCAL_DRAFT_SAVE_DELAY_MS = 600;
export const CANVAS_LOCAL_DRAFT_IDLE_TIMEOUT_MS = 2_000;
export const CANVAS_LEGACY_MIGRATION_IDLE_TIMEOUT_MS = 1_500;
export const CANVAS_IMAGE_IMPORT_DIMENSION_HINT_BUDGET_MS = 24;

export function shouldIgnoreCanvasShortcut(
  event: Pick<Event, "defaultPrevented" | "target">,
) {
  const target = event.target as HTMLElement | null;

  if (event.defaultPrevented) {
    return true;
  }

  if (
    typeof document !== "undefined" &&
    Boolean(
      document.querySelector(
        '[data-canvas-modal], [data-canvas-image-preview-modal], [role="dialog"][aria-modal="true"]',
      ),
    )
  ) {
    return true;
  }

  if (!target) {
    return false;
  }

  if (target.closest("[data-canvas-image-preview-modal]")) {
    return true;
  }

  if (target.closest("[data-canvas-modal]")) {
    return true;
  }

  if (target.isContentEditable) {
    return true;
  }

  const tagName = target.tagName.toLowerCase();
  return tagName === "input" || tagName === "textarea" || tagName === "select";
}

export function getConnectionEndClientPoint(event: MouseEvent | TouchEvent) {
  if ("changedTouches" in event) {
    const touch = event.changedTouches[0] ?? event.touches[0];
    return {
      x: touch?.clientX ?? 0,
      y: touch?.clientY ?? 0,
    };
  }

  return {
    x: event.clientX,
    y: event.clientY,
  };
}

export function readStoredCanvasState(storageKey: string) {
  if (typeof window === "undefined") {
    return null;
  }

  return parseCanvasState(window.localStorage.getItem(storageKey));
}

export function readStoredCanvasAssetDraft(
  storageKey: string,
  assetId: string,
) {
  if (typeof window === "undefined") {
    return null;
  }

  return parseCanvasAssetLocalDraft(
    window.localStorage.getItem(
      buildCanvasAssetDraftStorageKey(storageKey, assetId),
    ),
    assetId,
  );
}

export function stripPendingImagePreviewData(value: unknown): unknown {
  return stripTransientCanvasNodeData(value, {
    isManagedBlobUrl: (url) =>
      Boolean(localBlobManager.lookupManagedObjectUrl(url)),
  });
}

export function hasPendingImagePreviewData(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => hasPendingImagePreviewData(item));
  }

  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Record<string, unknown>;
  if (record.isPendingPersistentImageSrc === true) {
    return true;
  }

  return Object.values(record).some((item) => hasPendingImagePreviewData(item));
}

export function prepareNodesForPersistence(nodes: Node[]) {
  return nodes.map((node) => {
    const cleanedNode = stripCanvasVisualQaNodeData(node);

    if (!cleanedNode.data || typeof cleanedNode.data !== "object") {
      return cleanedNode;
    }

    const {
      stackDropPreview: _stackDropPreview,
      isStackDropSource: _isStackDropSource,
      onStackThumbnailDragStart: _onStackThumbnailDragStart,
      onStackThumbnailDragMove: _onStackThumbnailDragMove,
      onStackThumbnailDragEnd: _onStackThumbnailDragEnd,
      ...data
    } = cleanedNode.data as Record<string, unknown>;

    return {
      ...cleanedNode,
      data: stripPendingImagePreviewData(data) as Record<string, unknown>,
    };
  });
}

export function prepareEdgesForPersistence(edges: Edge[]) {
  return edges.map((edge) => {
    if (!edge.data || typeof edge.data !== "object") {
      return edge;
    }

    const { isDisconnectPreviewed: _isDisconnectPreviewed, ...data } =
      edge.data;

    return {
      ...edge,
      data: {
        ...data,
        isRunning: false,
      },
    };
  });
}

export function createCanvasPersistedState(input: {
  nodes: Node[];
  edges: Edge[];
  groups: CanvasGroup[];
  viewport: NonNullable<CanvasPersistedState["viewport"]>;
  cloneGroups: (groups: CanvasGroup[]) => CanvasGroup[];
  savedAt?: string;
}) {
  const savedAt = input.savedAt ?? new Date().toISOString();
  return JSON.parse(
    serializeCanvasState({
      nodes: prepareNodesForPersistence(input.nodes) as any,
      edges: prepareEdgesForPersistence(input.edges) as any,
      groups: input.cloneGroups(input.groups),
      viewport: input.viewport,
      now: () => new Date(savedAt),
    }),
  ) as CanvasPersistedState;
}

export function createCanvasPersistedStateSignature(
  state: CanvasPersistedState,
) {
  return JSON.stringify({
    ...state,
    savedAt: "",
  });
}

export function readImageObjectUrlDimensionsWithinBudget(
  previewSource: string,
) {
  if (typeof window === "undefined" || typeof Image === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise<{
    width: number;
    height: number;
    aspect: number;
  } | null>((resolve) => {
    const image = new Image();
    let settled = false;

    const finish = (
      dimensionHint: { width: number; height: number; aspect: number } | null,
    ) => {
      if (settled) {
        return;
      }

      settled = true;
      window.clearTimeout(timeoutId);
      image.onload = null;
      image.onerror = null;
      resolve(dimensionHint);
    };
    const timeoutId = window.setTimeout(
      () => finish(null),
      CANVAS_IMAGE_IMPORT_DIMENSION_HINT_BUDGET_MS,
    );

    image.onload = () => {
      const width = image.naturalWidth || image.width || 0;
      const height = image.naturalHeight || image.height || 0;
      finish(
        width > 0 && height > 0
          ? {
              width,
              height,
              aspect: width / height,
            }
          : null,
      );
    };
    image.onerror = () => finish(null);
    image.src = previewSource;
  });
}
