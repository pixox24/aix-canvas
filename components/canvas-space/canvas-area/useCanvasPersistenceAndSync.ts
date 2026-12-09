"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { unstable_batchedUpdates } from "react-dom";
import type { useRouter, useSearchParams } from "next/navigation";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import { DEFAULT_CANVAS_PROJECT_NAME } from "@/components/canvas-space/CanvasProjectTitle";
import { archiveCanvasImageDataUrl } from "@/lib/canvas-space/archive-image.client";
import {
  getCanvasFitViewStrategy,
  getCanvasFitViewViewport,
} from "@/lib/canvas-space/canvas-fit-view";
import type { CanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import {
  measureCanvasNodesBounds,
  type CanvasGroup,
} from "@/lib/canvas-space/groups";
import {
  applyCanvasLegacyDataUrlMigration,
  buildCanvasLegacyDataUrlMigrationPlan,
  hasCanvasLegacyDataUrlCandidates,
} from "@/lib/canvas-space/legacy-image-migration";
import { hydrateCanvasRuntimeNodesSizeHints } from "@/lib/canvas-space/node-size-hints";
import {
  getCanvasPerformanceNow,
  recordCanvasPerformanceMeasure,
} from "@/lib/canvas-space/performance-debug";
import {
  buildCanvasAssetDraftStorageKey,
  serializeCanvasAssetLocalDraft,
} from "@/lib/canvas-space/persistence";
import {
  buildCanvasStarterTemplateGraph,
  isCanvasStarterTemplateId,
} from "@/lib/canvas-space/starter-templates";
import { getCanvasStorageAdapter } from "@/lib/canvas-space/storage-adapter";
import {
  collectReferencedMediaIds,
  dehydrateCanvasStateSync,
  deleteLocalDraftRecord,
  hydrateCanvasState,
  loadLocalDraftRecord,
  localBlobManager,
  saveLocalDraftRecord,
  type CanvasExportMode,
  type LocalBlobLeaseScope,
} from "@/lib/local-store";
import {
  createInitialNodes,
  formatLocalDraftSavedAt,
  getLocalDraftStatusLabel,
  isDraftNewerThanAsset,
  type CanvasCloudAssetSummary,
  type LocalDraftStatus,
} from "./canvas-geometry-helpers";
import {
  CANVAS_CLOUD_SNAPSHOT_SCHEMA,
  CANVAS_CLOUD_SNAPSHOT_VERSION,
  CANVAS_LEGACY_MIGRATION_IDLE_TIMEOUT_MS,
  CANVAS_LOCAL_DRAFT_IDLE_TIMEOUT_MS,
  CANVAS_LOCAL_DRAFT_SAVE_DELAY_MS,
  CANVAS_NEW_QUERY_PARAM,
  CANVAS_RESUME_QUERY_PARAM,
  CANVAS_VERSION_QUERY_PARAM,
  DEFAULT_VIEWPORT,
  createCanvasPersistedState,
  createCanvasPersistedStateSignature,
  hasPendingImagePreviewData,
  readStoredCanvasAssetDraft,
  readStoredCanvasState,
} from "./canvas-persistence-helpers";

export function useCanvasPersistenceAndSync({
  storageKey,
  router,
  searchParams,
  nodes,
  edges,
  groups,
  groupsRef,
  viewportVersion,
  isCanvasNodeDraggingRef,
  getNodes,
  getEdges,
  getViewport,
  setViewport,
  setNodes,
  setEdges,
  setGroups,
  setSelectedGroupId,
  setPropertiesNodeId,
  cloneGroups,
  clearHistory,
}: {
  storageKey: string;
  router: ReturnType<typeof useRouter>;
  searchParams: ReturnType<typeof useSearchParams>;
  nodes: Node[];
  edges: Edge[];
  groups: CanvasGroup[];
  groupsRef: React.MutableRefObject<CanvasGroup[]>;
  viewportVersion: number;
  isCanvasNodeDraggingRef: React.MutableRefObject<boolean>;
  getNodes: () => Node[];
  getEdges: () => Edge[];
  getViewport: () => { x: number; y: number; zoom: number };
  setViewport: (
    viewport: { x: number; y: number; zoom: number },
    options?: { duration?: number },
  ) => Promise<boolean>;
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
  setGroups: React.Dispatch<React.SetStateAction<CanvasGroup[]>>;
  setSelectedGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setPropertiesNodeId: (nodeId: string | null) => void;
  cloneGroups: (groups: CanvasGroup[]) => CanvasGroup[];
  clearHistory: () => void;
}) {
  const requestedCanvasAssetId = searchParams.get(CANVAS_VERSION_QUERY_PARAM);
  const requestedTemplateId = searchParams.get("template");
  const shouldResumeLocalDraft =
    !requestedCanvasAssetId &&
    searchParams.get(CANVAS_RESUME_QUERY_PARAM) === "1";
  const isNewCanvasSession =
    !requestedCanvasAssetId &&
    (searchParams.get(CANVAS_NEW_QUERY_PARAM) === "1" ||
      !shouldResumeLocalDraft);

  const [isLocalStateReady, setIsLocalStateReady] = useState(false);
  const [cloudAsset, setCloudAsset] = useState<CanvasCloudAssetSummary | null>(
    null,
  );
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [saveName, setSaveName] = useState(DEFAULT_CANVAS_PROJECT_NAME);
  const [isRenamingCanvasAsset, setIsRenamingCanvasAsset] = useState(false);
  const [isSavingCloudAsset, setIsSavingCloudAsset] = useState(false);
  const [isExportingCanvas, setIsExportingCanvas] = useState(false);
  const [isLeavingCanvas, setIsLeavingCanvas] = useState(false);
  const [localDraftStatus, setLocalDraftStatus] =
    useState<LocalDraftStatus>("idle");
  const [localDraftSavedAt, setLocalDraftSavedAt] = useState<string | null>(
    null,
  );
  const [isLoadingCloudAsset, setIsLoadingCloudAsset] = useState(() =>
    Boolean(requestedCanvasAssetId),
  );

  const localDraftStatusRef = useRef<LocalDraftStatus>(localDraftStatus);
  localDraftStatusRef.current = localDraftStatus;
  const localDraftSavedAtRef = useRef<string | null>(localDraftSavedAt);
  localDraftSavedAtRef.current = localDraftSavedAt;
  const loadedCloudAssetIdRef = useRef<string | null>(null);
  const hasShownPersistenceWarningRef = useRef(false);
  const lastLocalDraftSignatureRef = useRef<string | null>(null);
  const localDraftSaveTimeoutRef = useRef<number | null>(null);
  const localDraftIdleCallbackRef = useRef<number | null>(null);
  const legacyMigrationIdleCallbackRef = useRef<number | null>(null);
  const hasPromotedNewSessionToResumeRef = useRef(false);
  const blobLeaseScopeRef = useRef<LocalBlobLeaseScope | null>(null);

  useEffect(() => {
    const scope = localBlobManager.createScope();
    blobLeaseScopeRef.current = scope;
    return () => {
      blobLeaseScopeRef.current = null;
      scope.release();
    };
  }, []);

  const localDraftStatusLabel = getLocalDraftStatusLabel(localDraftStatus);
  const localDraftSavedTime = formatLocalDraftSavedAt(localDraftSavedAt);
  const projectName =
    cloudAsset?.name || saveName.trim() || DEFAULT_CANVAS_PROJECT_NAME;

  const createCurrentCloudSnapshot = useCallback(() => {
    const savedAt = new Date().toISOString();
    const state = createCanvasPersistedState({
      nodes: getNodes(),
      edges: getEdges(),
      groups,
      viewport: getViewport(),
      cloneGroups,
      savedAt,
    });

    return {
      schema: CANVAS_CLOUD_SNAPSHOT_SCHEMA,
      schemaVersion: CANVAS_CLOUD_SNAPSHOT_VERSION,
      canvasStateVersion: state.version,
      savedAt,
      state,
    } satisfies CanvasCloudSnapshot;
  }, [cloneGroups, getEdges, getNodes, getViewport, groups]);

  const promoteNewCanvasUrlToResume = useCallback(() => {
    if (typeof window === "undefined" || requestedCanvasAssetId) {
      return;
    }
    hasPromotedNewSessionToResumeRef.current = true;
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.get(CANVAS_RESUME_QUERY_PARAM) === "1") {
      return;
    }
    currentUrl.searchParams.delete(CANVAS_NEW_QUERY_PARAM);
    currentUrl.searchParams.set(CANVAS_RESUME_QUERY_PARAM, "1");
    window.history.replaceState(
      window.history.state,
      "",
      `${currentUrl.pathname}?${currentUrl.searchParams.toString()}`,
    );
  }, [requestedCanvasAssetId]);

  const persistLocalDraft = useCallback(
    async (options?: { skipIfEmptyScratchpad?: boolean }): Promise<boolean> => {
      if (
        typeof window === "undefined" ||
        !isLocalStateReady ||
        isLoadingCloudAsset
      ) {
        return true;
      }

      const currentNodes = getNodes();
      const currentEdges = getEdges();
      const currentGroups = groupsRef.current;

      if (
        options?.skipIfEmptyScratchpad &&
        !requestedCanvasAssetId &&
        !shouldResumeLocalDraft &&
        !hasPromotedNewSessionToResumeRef.current &&
        currentNodes.length === 0 &&
        currentEdges.length === 0 &&
        currentGroups.length === 0
      ) {
        return true;
      }

      if (currentNodes.some((node) => hasPendingImagePreviewData(node.data))) {
        return true;
      }

      const localDraftSaveStartedAt = getCanvasPerformanceNow();
      const savedAt = new Date().toISOString();
      const rawState = createCanvasPersistedState({
        nodes: currentNodes,
        edges: currentEdges,
        groups: currentGroups,
        viewport: getViewport(),
        cloneGroups,
        savedAt,
      });
      const state = dehydrateCanvasStateSync(rawState, (url) =>
        localBlobManager.lookupManagedObjectUrl(url),
      );
      blobLeaseScopeRef.current?.retainMany(collectReferencedMediaIds(state));
      const stateSignature = createCanvasPersistedStateSignature(state);

      if (stateSignature === lastLocalDraftSignatureRef.current) {
        if (
          localDraftSavedAtRef.current !== savedAt &&
          localDraftStatusRef.current !== "saved"
        ) {
          setLocalDraftStatus("saved");
        }
        return true;
      }

      try {
        setLocalDraftStatus("saving");
        const isAssetDraft = Boolean(
          requestedCanvasAssetId &&
            loadedCloudAssetIdRef.current === requestedCanvasAssetId,
        );
        const draftKey = isAssetDraft
          ? buildCanvasAssetDraftStorageKey(storageKey, requestedCanvasAssetId!)
          : storageKey;
        const stateJson = isAssetDraft
          ? serializeCanvasAssetLocalDraft({
              assetId: requestedCanvasAssetId!,
              baseVersionNumber: cloudAsset?.versionNumber ?? null,
              state,
              now: () => new Date(savedAt),
            })
          : JSON.stringify(state);
        const stateSerializedAt = getCanvasPerformanceNow();
        const storageWriteStartedAt = getCanvasPerformanceNow();

        if (stateJson.length < 1_500_000) {
          try {
            window.localStorage.setItem(draftKey, stateJson);
          } catch {
            // Ignore localStorage quota limits because IndexedDB holds the full draft.
          }
        }

        await saveLocalDraftRecord({
          key: draftKey,
          projectId: isAssetDraft ? requestedCanvasAssetId : null,
          baseVersionNumber: isAssetDraft
            ? (cloudAsset?.versionNumber ?? null)
            : null,
          state,
          updatedAt: savedAt,
        }).catch((idbError) => {
          console.warn("Failed to persist IndexedDB draft.", idbError);
        });

        if (
          !isAssetDraft &&
          (currentNodes.length > 0 ||
            currentEdges.length > 0 ||
            currentGroups.length > 0)
        ) {
          promoteNewCanvasUrlToResume();
        }

        const storageWriteCompletedAt = getCanvasPerformanceNow();
        recordCanvasPerformanceMeasure({
          name: "local-draft-save",
          durationMs: storageWriteCompletedAt - localDraftSaveStartedAt,
          details: {
            stateBytes: stateJson.length,
            serializeMs: stateSerializedAt - localDraftSaveStartedAt,
            storageWriteMs: storageWriteCompletedAt - storageWriteStartedAt,
          },
        });

        lastLocalDraftSignatureRef.current = stateSignature;
        setLocalDraftStatus("saved");
        setLocalDraftSavedAt(savedAt);
        return true;
      } catch (error) {
        console.warn("Failed to persist canvas state.", error);
        setLocalDraftStatus("error");
        if (!hasShownPersistenceWarningRef.current) {
          hasShownPersistenceWarningRef.current = true;
          toast.error("画布本地草稿保存失败，请及时导出备份。");
        }
        return false;
      }
    },
    [
      cloneGroups,
      cloudAsset?.versionNumber,
      getEdges,
      getNodes,
      getViewport,
      groupsRef,
      isLoadingCloudAsset,
      isLocalStateReady,
      promoteNewCanvasUrlToResume,
      requestedCanvasAssetId,
      shouldResumeLocalDraft,
      storageKey,
    ],
  );

  const cancelScheduledLocalDraftSave = useCallback(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (localDraftSaveTimeoutRef.current !== null) {
      window.clearTimeout(localDraftSaveTimeoutRef.current);
      localDraftSaveTimeoutRef.current = null;
    }

    if (localDraftIdleCallbackRef.current !== null) {
      if (
        "cancelIdleCallback" in window &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(localDraftIdleCallbackRef.current);
      } else {
        window.clearTimeout(localDraftIdleCallbackRef.current);
      }
      localDraftIdleCallbackRef.current = null;
    }
  }, []);

  const scheduleLocalDraftIdleSave = useCallback(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (localDraftIdleCallbackRef.current !== null) {
      cancelScheduledLocalDraftSave();
    }

    const callback = () => {
      localDraftIdleCallbackRef.current = null;

      if (
        requestedCanvasAssetId &&
        loadedCloudAssetIdRef.current === requestedCanvasAssetId
      ) {
        void persistLocalDraft();
        return;
      }

      if (!requestedCanvasAssetId) {
        void persistLocalDraft({ skipIfEmptyScratchpad: true });
      }
    };

    if (
      "requestIdleCallback" in window &&
      typeof window.requestIdleCallback === "function"
    ) {
      localDraftIdleCallbackRef.current = window.requestIdleCallback(callback, {
        timeout: CANVAS_LOCAL_DRAFT_IDLE_TIMEOUT_MS,
      });
      return;
    }

    localDraftIdleCallbackRef.current = window.setTimeout(
      callback,
      CANVAS_LOCAL_DRAFT_IDLE_TIMEOUT_MS,
    );
  }, [
    cancelScheduledLocalDraftSave,
    persistLocalDraft,
    requestedCanvasAssetId,
  ]);

  const cancelScheduledLegacyMigration = useCallback(() => {
    if (legacyMigrationIdleCallbackRef.current === null) {
      return;
    }

    if (
      "cancelIdleCallback" in window &&
      typeof window.cancelIdleCallback === "function"
    ) {
      window.cancelIdleCallback(legacyMigrationIdleCallbackRef.current);
    } else {
      window.clearTimeout(legacyMigrationIdleCallbackRef.current);
    }
    legacyMigrationIdleCallbackRef.current = null;
  }, []);

  const runCanvasLegacyDataUrlMigration = useCallback(
    async (restoredNodes: Node[]) => {
      const migrationPlan =
        buildCanvasLegacyDataUrlMigrationPlan(restoredNodes);
      if (migrationPlan.length === 0) {
        return;
      }

      for (const item of migrationPlan) {
        try {
          const archived = await archiveCanvasImageDataUrl({
            imageDataUrl: item.dataUrl,
            fileName: item.fileName,
          });
          setNodes((currentNodes) =>
            applyCanvasLegacyDataUrlMigration({
              nodes: currentNodes,
              item,
              archived,
            }),
          );
        } catch (error) {
          console.warn("Failed to migrate legacy canvas image.", error);
        }
      }
    },
    [setNodes],
  );

  const scheduleCanvasLegacyDataUrlMigration = useCallback(
    (restoredNodes: Node[]) => {
      cancelScheduledLegacyMigration();

      if (
        restoredNodes.length === 0 ||
        !hasCanvasLegacyDataUrlCandidates(restoredNodes)
      ) {
        return;
      }

      const callback = () => {
        legacyMigrationIdleCallbackRef.current = null;
        void runCanvasLegacyDataUrlMigration(restoredNodes);
      };

      if (
        "requestIdleCallback" in window &&
        typeof window.requestIdleCallback === "function"
      ) {
        legacyMigrationIdleCallbackRef.current = window.requestIdleCallback(
          callback,
          { timeout: CANVAS_LEGACY_MIGRATION_IDLE_TIMEOUT_MS },
        );
        return;
      }

      legacyMigrationIdleCallbackRef.current = window.setTimeout(
        callback,
        CANVAS_LEGACY_MIGRATION_IDLE_TIMEOUT_MS,
      );
    },
    [cancelScheduledLegacyMigration, runCanvasLegacyDataUrlMigration],
  );

  useEffect(
    () => () => {
      cancelScheduledLocalDraftSave();
      cancelScheduledLegacyMigration();
    },
    [cancelScheduledLegacyMigration, cancelScheduledLocalDraftSave],
  );

  const replaceBrowserCanvasAssetId = useCallback(
    (assetId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete(CANVAS_NEW_QUERY_PARAM);
      params.delete(CANVAS_RESUME_QUERY_PARAM);
      params.delete("template");
      params.set(CANVAS_VERSION_QUERY_PARAM, assetId);
      router.replace(`/editor?${params.toString()}`, {
        scroll: false,
      });
    },
    [router, searchParams],
  );

  const openSaveDialog = useCallback(() => {
    setSaveName(
      cloudAsset?.name ?? (saveName.trim() || DEFAULT_CANVAS_PROJECT_NAME),
    );
    setIsSaveDialogOpen(true);
  }, [cloudAsset?.name, saveName]);

  const handleReturnToCanvasHome = useCallback(async () => {
    if (isLeavingCanvas) {
      return;
    }

    setIsLeavingCanvas(true);
    try {
      cancelScheduledLocalDraftSave();

      const didPersist = await persistLocalDraft({
        skipIfEmptyScratchpad: true,
      });
      if (!didPersist) {
        return;
      }

      router.push("/");
    } finally {
      setIsLeavingCanvas(false);
    }
  }, [
    cancelScheduledLocalDraftSave,
    isLeavingCanvas,
    persistLocalDraft,
    router,
  ]);

  const renameCanvasProject = useCallback(
    async (nextName: string) => {
      const name = nextName.trim() || DEFAULT_CANVAS_PROJECT_NAME;
      if (!cloudAsset?.id) {
        setSaveName(name);
        return true;
      }

      setIsRenamingCanvasAsset(true);
      try {
        const updatedAsset = await getCanvasStorageAdapter().renameProject(
          cloudAsset.id,
          name,
        );

        setCloudAsset(updatedAsset);
        setSaveName(updatedAsset.name);
        toast.success("画板已重命名。");
        return true;
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "重命名画板失败。",
        );
        return false;
      } finally {
        setIsRenamingCanvasAsset(false);
      }
    },
    [cloudAsset?.id],
  );

  const saveCanvasAsset = useCallback(
    async (mode: "update" | "create") => {
      const name = saveName.trim();
      if (!name) {
        toast.error("请输入画板名称。");
        return;
      }

      const shouldUpdate = mode === "update" && cloudAsset?.id;
      setIsSavingCloudAsset(true);

      try {
        const currentSnapshot = createCurrentCloudSnapshot();
        const savedAsset = shouldUpdate
          ? await getCanvasStorageAdapter().updateProject(cloudAsset.id, {
              name,
              snapshot: currentSnapshot,
              expectedVersionNumber: cloudAsset.versionNumber,
            })
          : await getCanvasStorageAdapter().createProject({
              name,
              snapshot: currentSnapshot,
            });

        const hydratedNodesById = new Map(
          savedAsset.snapshot.state.nodes.map((node) => [node.id, node.data]),
        );
        setNodes((currentNodes) =>
          currentNodes.map((node) => {
            const hydratedData = hydratedNodesById.get(node.id);
            return hydratedData
              ? { ...node, data: { ...node.data, ...hydratedData } }
              : node;
          }),
        );

        setCloudAsset(savedAsset);
        loadedCloudAssetIdRef.current = savedAsset.id;
        hasPromotedNewSessionToResumeRef.current = false;
        const syncedSavedState = dehydrateCanvasStateSync(
          savedAsset.snapshot.state,
          (url) => localBlobManager.lookupManagedObjectUrl(url),
        );
        blobLeaseScopeRef.current?.retainMany(
          collectReferencedMediaIds(syncedSavedState),
        );
        lastLocalDraftSignatureRef.current =
          createCanvasPersistedStateSignature(syncedSavedState);

        if (typeof window !== "undefined") {
          if (requestedCanvasAssetId) {
            const oldKey = buildCanvasAssetDraftStorageKey(
              storageKey,
              requestedCanvasAssetId,
            );
            window.localStorage.removeItem(oldKey);
            void deleteLocalDraftRecord(oldKey).catch(() => {});
          }
          const savedDraftKey = buildCanvasAssetDraftStorageKey(
            storageKey,
            savedAsset.id,
          );
          window.localStorage.removeItem(savedDraftKey);
          void deleteLocalDraftRecord(savedDraftKey).catch(() => {});
          if (!requestedCanvasAssetId) {
            window.localStorage.removeItem(storageKey);
            void deleteLocalDraftRecord(storageKey).catch(() => {});
          }
        }
        setLocalDraftStatus("idle");
        setLocalDraftSavedAt(null);
        replaceBrowserCanvasAssetId(savedAsset.id);
        setIsSaveDialogOpen(false);
        toast.success("画板已保存至本机项目库。");
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "保存画板失败。",
        );
      } finally {
        setIsSavingCloudAsset(false);
      }
    },
    [
      cloudAsset,
      createCurrentCloudSnapshot,
      replaceBrowserCanvasAssetId,
      requestedCanvasAssetId,
      saveName,
      setNodes,
      storageKey,
    ],
  );

  const handleExportCanvas = useCallback(
    async (mode: CanvasExportMode) => {
      if (isExportingCanvas) return;
      setIsExportingCanvas(true);
      try {
        const exportName = saveName.trim() || projectName;
        const { filename, embeddedMediaCount } =
          await getCanvasStorageAdapter().exportSnapshotToFile({
            name: exportName,
            snapshot: createCurrentCloudSnapshot(),
            mode,
            coverMediaId: cloudAsset?.thumbnailObjectKey ?? null,
          });
        toast.success(
          mode === "lightweight"
            ? `已导出结构文件 ${filename}。`
            : `已导出便携压缩包 ${filename}（含 ${embeddedMediaCount} 张图片）。`,
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "导出画板失败。",
        );
      } finally {
        setIsExportingCanvas(false);
      }
    },
    [
      cloudAsset?.thumbnailObjectKey,
      createCurrentCloudSnapshot,
      isExportingCanvas,
      projectName,
      saveName,
    ],
  );

  // Session initialization & scratchpad / starter template restore
  useEffect(() => {
    if (requestedCanvasAssetId) {
      setIsLocalStateReady(true);
      return;
    }

    if (shouldResumeLocalDraft) {
      if (hasPromotedNewSessionToResumeRef.current) {
        setIsLocalStateReady(true);
        return;
      }

      let cancelled = false;
      void (async () => {
        const idbDraft = await loadLocalDraftRecord(storageKey).catch(
          () => null,
        );
        const lsRestored = readStoredCanvasState(storageKey);
        const restored =
          idbDraft?.state &&
          (!lsRestored ||
            isDraftNewerThanAsset(idbDraft.updatedAt, lsRestored.savedAt))
            ? idbDraft.state
            : lsRestored;

        if (cancelled) {
          return;
        }

        if (restored) {
          blobLeaseScopeRef.current?.retainMany(
            collectReferencedMediaIds(restored),
          );
          const hydrated = await hydrateCanvasState(restored, (uri) =>
            localBlobManager.resolveUri(uri),
          );
          if (cancelled) {
            return;
          }
          const restoredNodes = hydrateCanvasRuntimeNodesSizeHints(
            hydrated.nodes as Node[],
          );
          unstable_batchedUpdates(() => {
            setNodes(restoredNodes);
            setEdges(hydrated.edges as Edge[]);
            setGroups(hydrated.groups ? [...hydrated.groups] : []);
            setSelectedGroupId(null);
            setPropertiesNodeId(null);
            setLocalDraftStatus("saved");
            setLocalDraftSavedAt(restored.savedAt);
            if (hydrated.viewport) {
              void setViewport(hydrated.viewport);
            }
          });
          scheduleCanvasLegacyDataUrlMigration(restoredNodes);

          lastLocalDraftSignatureRef.current =
            createCanvasPersistedStateSignature(restored);
        } else {
          setLocalDraftStatus("idle");
          setLocalDraftSavedAt(null);
        }

        setIsLocalStateReady(true);
      })();

      return () => {
        cancelled = true;
      };
    }

    hasPromotedNewSessionToResumeRef.current = false;
    loadedCloudAssetIdRef.current = null;
    lastLocalDraftSignatureRef.current = null;
    clearHistory();

    if (isCanvasStarterTemplateId(requestedTemplateId)) {
      const starter = buildCanvasStarterTemplateGraph(requestedTemplateId);
      const starterNodes = hydrateCanvasRuntimeNodesSizeHints(starter.nodes);
      unstable_batchedUpdates(() => {
        setCloudAsset(null);
        setSaveName(starter.name);
        setLocalDraftStatus("idle");
        setLocalDraftSavedAt(null);
        setNodes(starterNodes);
        setEdges(starter.edges);
        setGroups(starter.groups);
        setSelectedGroupId(null);
        setPropertiesNodeId(null);
        void setViewport(DEFAULT_VIEWPORT);
      });
      setIsLocalStateReady(true);
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          const bounds = measureCanvasNodesBounds(starterNodes);
          if (!bounds) return;
          const viewportSize = {
            width: window.innerWidth,
            height: window.innerHeight,
          };
          const strategy = getCanvasFitViewStrategy(viewportSize);
          const nextViewport = getCanvasFitViewViewport({
            bounds: {
              minX: bounds.x,
              minY: bounds.y,
              maxX: bounds.x + bounds.width,
              maxY: bounds.y + bounds.height,
            },
            viewport: viewportSize,
            strategy,
          });
          void setViewport(nextViewport, { duration: 260 });
        }, 80);
      }
      return;
    }

    unstable_batchedUpdates(() => {
      setCloudAsset(null);
      setSaveName(DEFAULT_CANVAS_PROJECT_NAME);
      setLocalDraftStatus("idle");
      setLocalDraftSavedAt(null);
      setNodes(createInitialNodes());
      setEdges([]);
      setGroups([]);
      setSelectedGroupId(null);
      setPropertiesNodeId(null);
      void setViewport(DEFAULT_VIEWPORT);
    });
    setIsLocalStateReady(true);
  }, [
    clearHistory,
    requestedCanvasAssetId,
    requestedTemplateId,
    scheduleCanvasLegacyDataUrlMigration,
    setEdges,
    setGroups,
    setNodes,
    setPropertiesNodeId,
    setSelectedGroupId,
    setViewport,
    shouldResumeLocalDraft,
    storageKey,
  ]);

  // Saved project hydration
  useEffect(() => {
    if (
      !requestedCanvasAssetId ||
      loadedCloudAssetIdRef.current === requestedCanvasAssetId
    ) {
      return;
    }

    let cancelled = false;
    setLocalDraftStatus("idle");
    setLocalDraftSavedAt(null);
    setIsLoadingCloudAsset(true);

    void (async () => {
      try {
        const asset = await getCanvasStorageAdapter().getProject(
          requestedCanvasAssetId,
        );
        if (!asset) {
          throw new Error("未找到对应的本地画板项目。");
        }

        const cloudState = asset.snapshot.state;
        const assetDraftKey = buildCanvasAssetDraftStorageKey(
          storageKey,
          requestedCanvasAssetId,
        );
        const idbDraft = await loadLocalDraftRecord(assetDraftKey).catch(
          () => null,
        );
        const lsDraft = readStoredCanvasAssetDraft(
          storageKey,
          requestedCanvasAssetId,
        );
        const localDraft =
          idbDraft &&
          (!lsDraft ||
            isDraftNewerThanAsset(idbDraft.updatedAt, lsDraft.updatedAt))
            ? {
                state: idbDraft.state,
                updatedAt: idbDraft.updatedAt,
                baseVersionNumber: idbDraft.baseVersionNumber ?? null,
              }
            : lsDraft
              ? {
                  state: lsDraft.state,
                  updatedAt: lsDraft.updatedAt,
                  baseVersionNumber: lsDraft.baseVersionNumber ?? null,
                }
              : null;
        const isCompatibleDraftVersion =
          localDraft?.baseVersionNumber == null ||
          localDraft.baseVersionNumber === asset.versionNumber;
        const shouldRestoreLocalDraft =
          Boolean(localDraft) &&
          isCompatibleDraftVersion &&
          isDraftNewerThanAsset(localDraft!.updatedAt, asset.updatedAt);
        const chosenState =
          localDraft && shouldRestoreLocalDraft ? localDraft.state : cloudState;

        blobLeaseScopeRef.current?.retainMany(
          collectReferencedMediaIds(chosenState),
        );
        const restored = await hydrateCanvasState(chosenState, (uri) =>
          localBlobManager.resolveUri(uri),
        );

        if (cancelled) {
          return;
        }

        loadedCloudAssetIdRef.current = requestedCanvasAssetId;
        const restoredNodes = hydrateCanvasRuntimeNodesSizeHints(
          restored.nodes as Node[],
        );
        lastLocalDraftSignatureRef.current =
          createCanvasPersistedStateSignature(
            dehydrateCanvasStateSync(restored, (url) =>
              localBlobManager.lookupManagedObjectUrl(url),
            ),
          );
        clearHistory();
        unstable_batchedUpdates(() => {
          setNodes(restoredNodes);
          setEdges(restored.edges as Edge[]);
          setGroups(restored.groups ? [...restored.groups] : []);
          setSelectedGroupId(null);
          setPropertiesNodeId(null);
          setCloudAsset(asset);
          setSaveName(asset.name);
          setLocalDraftStatus(shouldRestoreLocalDraft ? "saved" : "idle");
          setLocalDraftSavedAt(
            shouldRestoreLocalDraft ? (localDraft?.updatedAt ?? null) : null,
          );
          if (restored.viewport) {
            void setViewport(restored.viewport);
          }
        });
        scheduleCanvasLegacyDataUrlMigration(restoredNodes);

        toast.success(
          shouldRestoreLocalDraft ? "已恢复未保存的最新草稿。" : "已打开画板。",
        );
      } catch (error) {
        if (cancelled) {
          return;
        }

        loadedCloudAssetIdRef.current = null;
        toast.error(
          error instanceof Error ? error.message : "打开画板失败。",
        );
      } finally {
        if (!cancelled) {
          setIsLoadingCloudAsset(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    clearHistory,
    requestedCanvasAssetId,
    scheduleCanvasLegacyDataUrlMigration,
    setEdges,
    setGroups,
    setNodes,
    setPropertiesNodeId,
    setSelectedGroupId,
    setViewport,
    storageKey,
  ]);

  // Idle auto-save on graph / viewport mutations
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (
      !isLocalStateReady ||
      isLoadingCloudAsset ||
      isCanvasNodeDraggingRef.current
    ) {
      return;
    }

    localDraftSaveTimeoutRef.current = window.setTimeout(() => {
      localDraftSaveTimeoutRef.current = null;
      scheduleLocalDraftIdleSave();
    }, CANVAS_LOCAL_DRAFT_SAVE_DELAY_MS);

    return () => {
      cancelScheduledLocalDraftSave();
    };
  }, [
    cancelScheduledLocalDraftSave,
    edges,
    groups,
    isCanvasNodeDraggingRef,
    isLoadingCloudAsset,
    isLocalStateReady,
    isNewCanvasSession,
    nodes,
    requestedCanvasAssetId,
    scheduleLocalDraftIdleSave,
    shouldResumeLocalDraft,
    viewportVersion,
  ]);

  // Flush pending draft on pagehide / tab visibility hidden
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const flushPendingDraft = () => {
      if (
        localDraftSaveTimeoutRef.current !== null ||
        localDraftIdleCallbackRef.current !== null
      ) {
        cancelScheduledLocalDraftSave();
      }
      void persistLocalDraft({ skipIfEmptyScratchpad: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingDraft();
      }
    };

    window.addEventListener("pagehide", flushPendingDraft);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushPendingDraft);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [cancelScheduledLocalDraftSave, persistLocalDraft]);

  return {
    isLocalStateReady,
    isLoadingCloudAsset,
    cloudAsset,
    projectName,
    saveName,
    setSaveName,
    isSaveDialogOpen,
    setIsSaveDialogOpen,
    isRenamingCanvasAsset,
    isSavingCloudAsset,
    isExportingCanvas,
    isLeavingCanvas,
    localDraftStatus,
    localDraftStatusLabel,
    localDraftSavedTime,
    blobLeaseScopeRef,
    openSaveDialog,
    handleReturnToCanvasHome,
    renameCanvasProject,
    saveCanvasAsset,
    handleExportCanvas,
  };
}
