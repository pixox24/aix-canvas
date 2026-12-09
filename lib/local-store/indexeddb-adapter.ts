"use client";

import {
  buildCanvasAssetCopyName,
  normalizeCanvasAssetName,
} from "@/lib/canvas-space/canvas-asset-names";
import type {
  CanvasAssetDetail,
  CanvasAssetSummary,
} from "@/lib/canvas-space/canvas-asset-types";
import type { CanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import type { CanvasStorageAdapter } from "@/lib/canvas-space/storage-adapter";
import { localBlobManager } from "@/lib/local-store/blob-manager";
import {
  buildCanvasExportFile,
  buildCanvasExportFilename,
  buildCanvasZipArchive,
  parseAndImportCanvasBundle,
  parseAndImportCanvasFile,
  triggerBlobDownload,
  triggerJsonFileDownload,
} from "@/lib/local-store/bundle-io";
import {
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  idbRunTransaction,
  isIndexedDbAvailable,
  LOCAL_STORE_NAMES,
} from "@/lib/local-store/db";
import {
  blobToDataUrl,
  gcUnreferencedMediaBlobs,
  getMediaBlobRecord,
  saveMediaBlob,
  saveMediaDataUrl,
} from "@/lib/local-store/media-store";
import {
  collectReferencedMediaIds,
  dehydrateCanvasState,
  hydrateCanvasState,
} from "@/lib/local-store/state-hydration";
import {
  createLocalUuid,
  measureUtf8ByteLength,
  type CanvasExportMode,
  type LocalDraftRecord,
  type LocalProjectRecord,
  type LocalSettingRecord,
  type LocalSnapshotRecord,
} from "@/lib/local-store/types";

const LEGACY_LOCALSTORAGE_PROJECTS_KEY = "ooxoo-canvas:v1:projects-index";
const LEGACY_LOCALSTORAGE_SNAPSHOT_PREFIX = "ooxoo-canvas:v1:project-snapshot:";
const LEGACY_MIGRATION_SETTING_KEY = "migration:phase1-localstorage-v1";

let legacyMigrationPromise: Promise<void> | null = null;

async function archiveUnstoredImageSource(input: {
  sourceUrl: string;
  fileName: string | null;
}) {
  const trimmed = input.sourceUrl.trim();
  if (trimmed.toLowerCase().startsWith("data:image/")) {
    const saved = await saveMediaDataUrl({
      dataUrl: trimmed,
      fileName: input.fileName,
      source: "upload",
    });
    return {
      mediaAssetId: saved.record.id,
      liveImageUrl: saved.imageUrl,
      liveThumbnailUrl: saved.thumbnailUrl,
    };
  }

  const response = await fetch(trimmed);
  if (!response.ok) {
    throw new Error("无法读取本地图片资源。");
  }
  const blob = await response.blob();
  const saved = await saveMediaBlob({
    blob,
    fileName: input.fileName,
    source: "upload",
  });
  return {
    mediaAssetId: saved.record.id,
    liveImageUrl: saved.imageUrl,
    liveThumbnailUrl: saved.thumbnailUrl,
  };
}

async function toCanvasAssetSummary(
  record: LocalProjectRecord
): Promise<CanvasAssetSummary> {
  const thumbnailUrl = record.coverMediaId
    ? await localBlobManager.resolveMediaUrl(record.coverMediaId, "thumb")
    : null;

  return {
    id: record.id,
    name: record.name,
    description: record.description,
    status: record.status,
    latestVersionId: record.latestVersionId,
    thumbnailObjectKey: record.coverMediaId,
    thumbnailUrl,
    nodeCount: record.nodeCount,
    edgeCount: record.edgeCount,
    groupCount: record.groupCount,
    byteSize: record.byteSize,
    versionNumber: record.versionNumber,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    lastOpenedAt: record.lastOpenedAt,
  };
}

function sortProjectsByUpdatedAt(projects: CanvasAssetSummary[]) {
  return [...projects].sort(
    (left, right) =>
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
  );
}

/**
 * Seamlessly migrates any Phase 1 localStorage projects into IndexedDB once.
 */
async function ensurePhase1LocalStorageMigrated(): Promise<void> {
  if (!isIndexedDbAvailable() || typeof window === "undefined") {
    return;
  }

  if (legacyMigrationPromise) {
    return legacyMigrationPromise;
  }

  legacyMigrationPromise = (async () => {
    try {
      const done = await idbGet<LocalSettingRecord<boolean>>(
        LOCAL_STORE_NAMES.settings,
        LEGACY_MIGRATION_SETTING_KEY
      );
      if (done?.value) {
        return;
      }

      const rawIndex = window.localStorage.getItem(LEGACY_LOCALSTORAGE_PROJECTS_KEY);
      if (rawIndex) {
        const parsed = JSON.parse(rawIndex) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed as CanvasAssetSummary[]) {
            if (!item?.id) continue;
            const existing = await idbGet<LocalProjectRecord>(
              LOCAL_STORE_NAMES.projects,
              item.id
            );
            if (existing) continue;

            const rawSnapshot = window.localStorage.getItem(
              `${LEGACY_LOCALSTORAGE_SNAPSHOT_PREFIX}${item.id}`
            );
            if (!rawSnapshot) continue;
            const snapshot = JSON.parse(rawSnapshot) as CanvasCloudSnapshot;
            const dehydrated = await dehydrateCanvasState(snapshot.state, {
              lookupManagedUrl: (url) =>
                localBlobManager.lookupManagedObjectUrl(url),
              archiveImage: archiveUnstoredImageSource,
            });
            const normalizedSnapshot: CanvasCloudSnapshot = {
              ...snapshot,
              state: dehydrated.state,
            };

            let coverMediaId: string | null = null;
            if (
              typeof item.thumbnailUrl === "string" &&
              item.thumbnailUrl.trim().toLowerCase().startsWith("data:image/")
            ) {
              const savedCover = await saveMediaDataUrl({
                dataUrl: item.thumbnailUrl,
                fileName: `${item.name}-cover`,
                source: "cover",
              });
              coverMediaId = savedCover.record.id;
            } else {
              coverMediaId = collectReferencedMediaIds(dehydrated.state)[0] ?? null;
            }

            const serializedBytes = measureUtf8ByteLength(
              JSON.stringify(normalizedSnapshot)
            );
            const record: LocalProjectRecord = {
              id: item.id,
              name: normalizeCanvasAssetName(item.name) || "Untitled canvas",
              description: item.description ?? null,
              status: item.status || "active",
              latestVersionId: item.latestVersionId ?? `${item.id}:v1`,
              coverMediaId,
              nodeCount: normalizedSnapshot.state.nodes.length,
              edgeCount: normalizedSnapshot.state.edges.length,
              groupCount: normalizedSnapshot.state.groups?.length ?? 0,
              byteSize: serializedBytes,
              versionNumber: item.versionNumber ?? 1,
              createdAt: item.createdAt || new Date().toISOString(),
              updatedAt: item.updatedAt || new Date().toISOString(),
              lastOpenedAt: item.lastOpenedAt ?? null,
            };

            await idbRunTransaction(
              [LOCAL_STORE_NAMES.projects, LOCAL_STORE_NAMES.snapshots],
              "readwrite",
              (tx) => {
                tx.objectStore(LOCAL_STORE_NAMES.projects).put(record);
                tx.objectStore(LOCAL_STORE_NAMES.snapshots).put({
                  projectId: record.id,
                  snapshot: normalizedSnapshot,
                  updatedAt: record.updatedAt,
                } satisfies LocalSnapshotRecord);
              }
            );
            window.localStorage.removeItem(
              `${LEGACY_LOCALSTORAGE_SNAPSHOT_PREFIX}${item.id}`
            );
          }
        }
        window.localStorage.removeItem(LEGACY_LOCALSTORAGE_PROJECTS_KEY);
      }

      await idbPut<LocalSettingRecord<boolean>>(LOCAL_STORE_NAMES.settings, {
        key: LEGACY_MIGRATION_SETTING_KEY,
        value: true,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.warn("Phase 1 localStorage migration skipped:", error);
    }
  })();

  return legacyMigrationPromise;
}

export class IndexedDbCanvasStorageAdapter implements CanvasStorageAdapter {
  async listProjects(): Promise<CanvasAssetSummary[]> {
    if (!isIndexedDbAvailable()) {
      return [];
    }
    await ensurePhase1LocalStorageMigrated();
    const records = await idbGetAll<LocalProjectRecord>(
      LOCAL_STORE_NAMES.projects
    );
    const summaries = await Promise.all(records.map(toCanvasAssetSummary));
    return sortProjectsByUpdatedAt(summaries);
  }

  async getProject(id: string): Promise<CanvasAssetDetail | null> {
    if (!isIndexedDbAvailable()) {
      return null;
    }
    await ensurePhase1LocalStorageMigrated();

    const [project, snapshotRecord] = await Promise.all([
      idbGet<LocalProjectRecord>(LOCAL_STORE_NAMES.projects, id),
      idbGet<LocalSnapshotRecord>(LOCAL_STORE_NAMES.snapshots, id),
    ]);

    if (!project || !snapshotRecord?.snapshot) {
      return null;
    }

    const nowIso = new Date().toISOString();
    const updatedProject: LocalProjectRecord = {
      ...project,
      lastOpenedAt: nowIso,
    };
    await idbPut(LOCAL_STORE_NAMES.projects, updatedProject);

    const hydratedState = await hydrateCanvasState(
      snapshotRecord.snapshot.state,
      (uri) => localBlobManager.resolveUri(uri)
    );

    const summary = await toCanvasAssetSummary(updatedProject);
    return {
      ...summary,
      snapshot: {
        ...snapshotRecord.snapshot,
        state: hydratedState,
      },
    };
  }

  async createProject(input: {
    name: string;
    snapshot: CanvasCloudSnapshot;
    description?: string | null;
    coverMediaId?: string | null;
  }): Promise<CanvasAssetDetail> {
    await ensurePhase1LocalStorageMigrated();

    const id = createLocalUuid("canvas");
    const nowIso = new Date().toISOString();
    const dehydrated = await dehydrateCanvasState(input.snapshot.state, {
      lookupManagedUrl: (url) => localBlobManager.lookupManagedObjectUrl(url),
      archiveImage: archiveUnstoredImageSource,
    });
    const persistedSnapshot: CanvasCloudSnapshot = {
      ...input.snapshot,
      savedAt: nowIso,
      state: dehydrated.state,
    };

    const inferredCoverId =
      input.coverMediaId ?? collectReferencedMediaIds(dehydrated.state)[0] ?? null;
    const byteSize = measureUtf8ByteLength(JSON.stringify(persistedSnapshot));

    const record: LocalProjectRecord = {
      id,
      name: normalizeCanvasAssetName(input.name) || "Untitled canvas",
      description: input.description ?? null,
      status: "active",
      latestVersionId: `${id}:v1`,
      coverMediaId: inferredCoverId,
      nodeCount: persistedSnapshot.state.nodes.length,
      edgeCount: persistedSnapshot.state.edges.length,
      groupCount: persistedSnapshot.state.groups?.length ?? 0,
      byteSize,
      versionNumber: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastOpenedAt: nowIso,
    };

    await idbRunTransaction(
      [LOCAL_STORE_NAMES.projects, LOCAL_STORE_NAMES.snapshots],
      "readwrite",
      (tx) => {
        tx.objectStore(LOCAL_STORE_NAMES.projects).put(record);
        tx.objectStore(LOCAL_STORE_NAMES.snapshots).put({
          projectId: id,
          snapshot: persistedSnapshot,
          updatedAt: nowIso,
        } satisfies LocalSnapshotRecord);
      }
    );

    const hydratedState = await hydrateCanvasState(persistedSnapshot.state, (uri) =>
      localBlobManager.resolveUri(uri)
    );
    const summary = await toCanvasAssetSummary(record);
    return {
      ...summary,
      snapshot: {
        ...persistedSnapshot,
        state: hydratedState,
      },
    };
  }

  async updateProject(
    id: string,
    input: {
      name: string;
      snapshot: CanvasCloudSnapshot;
      expectedVersionNumber?: number | null;
    }
  ): Promise<CanvasAssetDetail> {
    await ensurePhase1LocalStorageMigrated();

    const current = await idbGet<LocalProjectRecord>(
      LOCAL_STORE_NAMES.projects,
      id
    );
    if (!current) {
      return this.createProject({ name: input.name, snapshot: input.snapshot });
    }

    if (
      typeof input.expectedVersionNumber === "number" &&
      typeof current.versionNumber === "number" &&
      current.versionNumber !== input.expectedVersionNumber
    ) {
      throw new Error(
        "该画板已在其他标签页保存了新版本，请刷新页面后再保存以避免覆盖最新内容。"
      );
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (current.versionNumber ?? 0) + 1;
    const dehydrated = await dehydrateCanvasState(input.snapshot.state, {
      lookupManagedUrl: (url) => localBlobManager.lookupManagedObjectUrl(url),
      archiveImage: archiveUnstoredImageSource,
    });
    const persistedSnapshot: CanvasCloudSnapshot = {
      ...input.snapshot,
      savedAt: nowIso,
      state: dehydrated.state,
    };

    const nextCoverMediaId =
      current.coverMediaId ?? collectReferencedMediaIds(dehydrated.state)[0] ?? null;
    const byteSize = measureUtf8ByteLength(JSON.stringify(persistedSnapshot));

    const updated: LocalProjectRecord = {
      ...current,
      name: normalizeCanvasAssetName(input.name) || current.name,
      latestVersionId: `${id}:v${nextVersion}`,
      coverMediaId: nextCoverMediaId,
      nodeCount: persistedSnapshot.state.nodes.length,
      edgeCount: persistedSnapshot.state.edges.length,
      groupCount: persistedSnapshot.state.groups?.length ?? 0,
      byteSize,
      versionNumber: nextVersion,
      updatedAt: nowIso,
      lastOpenedAt: nowIso,
    };

    await idbRunTransaction(
      [LOCAL_STORE_NAMES.projects, LOCAL_STORE_NAMES.snapshots],
      "readwrite",
      (tx) => {
        tx.objectStore(LOCAL_STORE_NAMES.projects).put(updated);
        tx.objectStore(LOCAL_STORE_NAMES.snapshots).put({
          projectId: id,
          snapshot: persistedSnapshot,
          updatedAt: nowIso,
        } satisfies LocalSnapshotRecord);
      }
    );

    const hydratedState = await hydrateCanvasState(persistedSnapshot.state, (uri) =>
      localBlobManager.resolveUri(uri)
    );
    const summary = await toCanvasAssetSummary(updated);
    return {
      ...summary,
      snapshot: {
        ...persistedSnapshot,
        state: hydratedState,
      },
    };
  }

  async renameProject(id: string, name: string): Promise<CanvasAssetSummary> {
    await ensurePhase1LocalStorageMigrated();

    const current = await idbGet<LocalProjectRecord>(
      LOCAL_STORE_NAMES.projects,
      id
    );
    if (!current) {
      throw new Error("画布项目不存在。");
    }

    const updated: LocalProjectRecord = {
      ...current,
      name: normalizeCanvasAssetName(name) || current.name,
      updatedAt: new Date().toISOString(),
    };

    await idbPut(LOCAL_STORE_NAMES.projects, updated);
    return toCanvasAssetSummary(updated);
  }

  async duplicateProject(id: string): Promise<CanvasAssetDetail> {
    await ensurePhase1LocalStorageMigrated();

    const [sourceProject, sourceSnapshot, allProjects] = await Promise.all([
      idbGet<LocalProjectRecord>(LOCAL_STORE_NAMES.projects, id),
      idbGet<LocalSnapshotRecord>(LOCAL_STORE_NAMES.snapshots, id),
      idbGetAll<LocalProjectRecord>(LOCAL_STORE_NAMES.projects),
    ]);

    if (!sourceProject || !sourceSnapshot?.snapshot) {
      throw new Error("画布项目不存在，无法复制。");
    }

    const existingNames = allProjects.map((item) => item.name);
    const copyName = buildCanvasAssetCopyName(sourceProject.name, existingNames);
    const clonedSnapshot = JSON.parse(
      JSON.stringify(sourceSnapshot.snapshot)
    ) as CanvasCloudSnapshot;

    return this.createProject({
      name: copyName,
      description: sourceProject.description,
      coverMediaId: sourceProject.coverMediaId,
      snapshot: clonedSnapshot,
    });
  }

  async deleteProject(id: string): Promise<void> {
    await ensurePhase1LocalStorageMigrated();
    const allDrafts = await idbGetAll<LocalDraftRecord>(
      LOCAL_STORE_NAMES.drafts
    ).catch(() => [] as LocalDraftRecord[]);
    const matchingDraftKeys = allDrafts
      .filter((draft) => draft.projectId === id || draft.key.endsWith(`:asset-draft:${id}`))
      .map((draft) => draft.key);

    await idbRunTransaction(
      [
        LOCAL_STORE_NAMES.projects,
        LOCAL_STORE_NAMES.snapshots,
        LOCAL_STORE_NAMES.drafts,
      ],
      "readwrite",
      (tx) => {
        tx.objectStore(LOCAL_STORE_NAMES.projects).delete(id);
        tx.objectStore(LOCAL_STORE_NAMES.snapshots).delete(id);
        for (const draftKey of matchingDraftKeys) {
          tx.objectStore(LOCAL_STORE_NAMES.drafts).delete(draftKey);
        }
      }
    );

    if (typeof window !== "undefined") {
      try {
        for (let idx = window.localStorage.length - 1; idx >= 0; idx -= 1) {
          const key = window.localStorage.key(idx);
          if (key && key.endsWith(`:asset-draft:${id}`)) {
            window.localStorage.removeItem(key);
          }
        }
      } catch {
        // Ignore localStorage access failures.
      }
    }

    await gcUnreferencedMediaBlobs({ includeLibrarySources: false }).catch(
      () => {}
    );
  }

  async updateProjectCover(
    id: string,
    coverDataUrl: string
  ): Promise<CanvasAssetSummary> {
    await ensurePhase1LocalStorageMigrated();

    const current = await idbGet<LocalProjectRecord>(
      LOCAL_STORE_NAMES.projects,
      id
    );
    if (!current) {
      throw new Error("画布项目不存在。");
    }

    const savedCover = await saveMediaDataUrl({
      dataUrl: coverDataUrl,
      fileName: `${current.name}-cover`,
      source: "cover",
    });

    const updated: LocalProjectRecord = {
      ...current,
      coverMediaId: savedCover.record.id,
      updatedAt: new Date().toISOString(),
    };

    await idbPut(LOCAL_STORE_NAMES.projects, updated);
    await gcUnreferencedMediaBlobs({
      includeLibrarySources: false,
      protectedMediaIds: [savedCover.record.id],
    }).catch(() => {});
    return toCanvasAssetSummary(updated);
  }

  async exportProjectToFile(
    id: string,
    mode: CanvasExportMode
  ): Promise<{ filename: string; embeddedMediaCount: number }> {
    await ensurePhase1LocalStorageMigrated();

    const [project, snapshotRecord] = await Promise.all([
      idbGet<LocalProjectRecord>(LOCAL_STORE_NAMES.projects, id),
      idbGet<LocalSnapshotRecord>(LOCAL_STORE_NAMES.snapshots, id),
    ]);

    if (!project || !snapshotRecord?.snapshot) {
      throw new Error("画布项目不存在，无法导出。");
    }

    if (mode === "zip") {
      const { zipBlob, embeddedMediaCount } = await buildCanvasZipArchive({
        name: project.name,
        description: project.description,
        coverMediaId: project.coverMediaId,
        snapshot: snapshotRecord.snapshot,
        loadMediaBlob: getMediaBlobRecord,
      });
      const filename = buildCanvasExportFilename(project.name, "zip");
      triggerBlobDownload(filename, zipBlob);
      return { filename, embeddedMediaCount };
    }

    const { file, embeddedMediaCount } = await buildCanvasExportFile({
      name: project.name,
      description: project.description,
      coverMediaId: project.coverMediaId,
      snapshot: snapshotRecord.snapshot,
      mode,
      loadMediaBlob: getMediaBlobRecord,
      encodeBlobAsDataUrl: blobToDataUrl,
    });

    const filename = buildCanvasExportFilename(project.name, mode);
    triggerJsonFileDownload(filename, file);
    return { filename, embeddedMediaCount };
  }

  async exportSnapshotToFile(input: {
    name: string;
    snapshot: CanvasCloudSnapshot;
    mode: CanvasExportMode;
    coverMediaId?: string | null;
  }): Promise<{ filename: string; embeddedMediaCount: number }> {
    const dehydrated = await dehydrateCanvasState(input.snapshot.state, {
      lookupManagedUrl: (url) => localBlobManager.lookupManagedObjectUrl(url),
      archiveImage: archiveUnstoredImageSource,
    });
    const dehydratedSnapshot: CanvasCloudSnapshot = {
      ...input.snapshot,
      state: dehydrated.state,
    };

    if (input.mode === "zip") {
      const { zipBlob, embeddedMediaCount } = await buildCanvasZipArchive({
        name: input.name,
        coverMediaId: input.coverMediaId ?? null,
        snapshot: dehydratedSnapshot,
        loadMediaBlob: getMediaBlobRecord,
      });
      const filename = buildCanvasExportFilename(input.name, "zip");
      triggerBlobDownload(filename, zipBlob);
      return { filename, embeddedMediaCount };
    }

    const { file, embeddedMediaCount } = await buildCanvasExportFile({
      name: input.name,
      coverMediaId: input.coverMediaId ?? null,
      snapshot: dehydratedSnapshot,
      mode: input.mode,
      loadMediaBlob: getMediaBlobRecord,
      encodeBlobAsDataUrl: blobToDataUrl,
    });

    const filename = buildCanvasExportFilename(input.name, input.mode);
    triggerJsonFileDownload(filename, file);
    return { filename, embeddedMediaCount };
  }

  async importProjectFromJson(
    rawJson: string,
    options?: { fallbackName?: string }
  ): Promise<{ asset: CanvasAssetDetail; importedMediaCount: number }> {
    await ensurePhase1LocalStorageMigrated();

    const imported = await parseAndImportCanvasBundle(rawJson, {
      fallbackName: options?.fallbackName,
      saveEmbeddedMedia: async ({ dataUrl, fileName, source }) => {
        const saved = await saveMediaDataUrl({
          dataUrl,
          fileName,
          source,
        });
        return { id: saved.record.id };
      },
    });

    const asset = await this.createProject({
      name: imported.name,
      description: imported.description,
      coverMediaId: imported.coverMediaId,
      snapshot: imported.snapshot,
    });

    return {
      asset,
      importedMediaCount: imported.importedMediaCount,
    };
  }

  async importProjectFromFile(
    file: Blob,
    options?: { fallbackName?: string }
  ): Promise<{ asset: CanvasAssetDetail; importedMediaCount: number }> {
    await ensurePhase1LocalStorageMigrated();

    const imported = await parseAndImportCanvasFile(file, {
      fallbackName: options?.fallbackName,
      saveEmbeddedMedia: async ({ dataUrl, fileName, source }) => {
        const saved = await saveMediaDataUrl({
          dataUrl,
          fileName,
          source,
        });
        return { id: saved.record.id };
      },
      saveMediaBlobEntry: async ({
        blob,
        thumbnailBlob,
        width,
        height,
        fileName,
        source,
        prompt,
        modelName,
      }) => {
        const saved = await saveMediaBlob({
          blob,
          thumbnailBlob,
          width,
          height,
          fileName,
          source,
          prompt,
          modelName,
        });
        return { id: saved.record.id };
      },
    });

    const asset = await this.createProject({
      name: imported.name,
      description: imported.description,
      coverMediaId: imported.coverMediaId,
      snapshot: imported.snapshot,
    });

    return {
      asset,
      importedMediaCount: imported.importedMediaCount,
    };
  }
}

export async function getLocalSetting<T>(key: string): Promise<T | null> {
  if (!isIndexedDbAvailable()) {
    return null;
  }
  const record = await idbGet<LocalSettingRecord<T>>(
    LOCAL_STORE_NAMES.settings,
    key
  );
  return record?.value ?? null;
}

export async function setLocalSetting<T>(key: string, value: T): Promise<void> {
  if (!isIndexedDbAvailable()) {
    return;
  }
  await idbPut<LocalSettingRecord<T>>(LOCAL_STORE_NAMES.settings, {
    key,
    value,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteLocalSetting(key: string): Promise<void> {
  if (!isIndexedDbAvailable()) {
    return;
  }
  await idbDelete(LOCAL_STORE_NAMES.settings, key);
}

export async function saveLocalDraftRecord(record: LocalDraftRecord): Promise<void> {
  if (!isIndexedDbAvailable()) {
    return;
  }
  await idbPut<LocalDraftRecord>(LOCAL_STORE_NAMES.drafts, record);
}

export async function loadLocalDraftRecord(
  key: string
): Promise<LocalDraftRecord | null> {
  if (!isIndexedDbAvailable()) {
    return null;
  }
  return idbGet<LocalDraftRecord>(LOCAL_STORE_NAMES.drafts, key);
}

export async function deleteLocalDraftRecord(key: string): Promise<void> {
  if (!isIndexedDbAvailable()) {
    return;
  }
  await idbDelete(LOCAL_STORE_NAMES.drafts, key);
}
