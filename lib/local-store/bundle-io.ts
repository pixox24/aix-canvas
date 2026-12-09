import {
  CANVAS_CLOUD_SNAPSHOT_SCHEMA,
  CANVAS_CLOUD_SNAPSHOT_VERSION,
  createCanvasCloudSnapshot,
  type CanvasCloudSnapshot,
} from "@/lib/canvas-space/cloud-snapshot";
import { normalizeCanvasAssetName } from "@/lib/canvas-space/canvas-asset-names";
import {
  isSafeCanvasImageUrl,
  isUnsafeObjectKey,
} from "@/lib/canvas-space/image-persistence";
import {
  CANVAS_SPACE_STATE_VERSION,
  parseCanvasState,
} from "@/lib/canvas-space/persistence";
import {
  assertAllowedStoredRasterMimeType,
  assertSafeRasterBlobHeader,
} from "@/lib/local-store/media-store";
import {
  collectReferencedMediaIds,
  remapMediaIdsInCanvasState,
} from "@/lib/local-store/state-hydration";
import {
  CANVAS_EXPORT_SCHEMA,
  CANVAS_EXPORT_VERSION,
  CANVAS_ZIP_MANIFEST_SCHEMA,
  CANVAS_ZIP_MANIFEST_VERSION,
  type CanvasExportFileV1,
  type CanvasExportMode,
  type CanvasZipManifestV1,
  type CanvasZipMediaEntryV1,
  type EmbeddedCanvasMediaAsset,
  type LocalMediaBlobRecord,
  type LocalMediaSource,
} from "@/lib/local-store/types";
import {
  createZipArchiveBlob,
  isZipArchiveBlob,
  readZipArchiveEntries,
  type ZipArchiveWriteEntry,
} from "@/lib/local-store/zip-archive";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeExportBaseName(projectName: string): string {
  return (
    projectName
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "untitled-canvas"
  );
}

function sanitizeMediaIdSegment(rawId: string, index: number): string {
  const safe = rawId
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 80);
  return safe || `media-${index + 1}`;
}

function extensionForMimeType(mimeType: string): string {
  const normalized = mimeType.split(";")[0]?.trim().toLowerCase() || "";
  switch (normalized) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/avif":
      return "avif";
    case "image/bmp":
      return "bmp";
    default:
      return "png";
  }
}

export function buildCanvasExportFilename(
  projectName: string,
  mode: CanvasExportMode
) {
  const safeBase = sanitizeExportBaseName(projectName);

  if (mode === "zip") {
    return `${safeBase}.canvas.zip`;
  }
  return mode === "bundle"
    ? `${safeBase}.canvas.bundle.json`
    : `${safeBase}.canvas.json`;
}

export async function buildCanvasExportFile(input: {
  name: string;
  description?: string | null;
  coverMediaId?: string | null;
  snapshot: CanvasCloudSnapshot;
  mode: CanvasExportMode;
  loadMediaBlob?: (id: string) => Promise<LocalMediaBlobRecord | null>;
  encodeBlobAsDataUrl?: (blob: Blob) => Promise<string>;
}): Promise<{
  file: CanvasExportFileV1;
  embeddedMediaCount: number;
}> {
  const exportedAt = new Date().toISOString();
  const baseFile: CanvasExportFileV1 = {
    schema: CANVAS_EXPORT_SCHEMA,
    version: CANVAS_EXPORT_VERSION,
    mode: input.mode,
    exportedAt,
    project: {
      name: normalizeCanvasAssetName(input.name) || "Untitled canvas",
      description: input.description ?? null,
      coverMediaId: input.coverMediaId ?? null,
    },
    snapshot: input.snapshot,
  };

  if (
    input.mode !== "bundle" ||
    !input.loadMediaBlob ||
    !input.encodeBlobAsDataUrl
  ) {
    return {
      file: baseFile,
      embeddedMediaCount: 0,
    };
  }

  const mediaIds = new Set(collectReferencedMediaIds(input.snapshot.state));
  if (input.coverMediaId) {
    mediaIds.add(input.coverMediaId);
  }

  const embeddedMedia: Record<string, EmbeddedCanvasMediaAsset> = {};
  for (const mediaId of mediaIds) {
    const record = await input.loadMediaBlob(mediaId);
    if (!record?.blob) {
      continue;
    }

    const dataUrl = await input.encodeBlobAsDataUrl(record.blob);
    embeddedMedia[mediaId] = {
      id: record.id,
      mimeType: record.mimeType,
      fileName: record.fileName,
      width: record.width,
      height: record.height,
      source: record.source,
      dataUrl,
    };
  }

  const embeddedMediaCount = Object.keys(embeddedMedia).length;
  return {
    file: {
      ...baseFile,
      ...(embeddedMediaCount > 0 ? { embeddedMedia } : {}),
    },
    embeddedMediaCount,
  };
}

/**
 * Builds a low-memory `.canvas.zip` binary archive referencing IndexedDB `Blob`
 * handles directly (`manifest.json` + `media/<id>.<ext>` + optional `.thumb.webp`).
 */
export async function buildCanvasZipArchive(input: {
  name: string;
  description?: string | null;
  coverMediaId?: string | null;
  snapshot: CanvasCloudSnapshot;
  loadMediaBlob: (id: string) => Promise<LocalMediaBlobRecord | null>;
}): Promise<{
  zipBlob: Blob;
  manifest: CanvasZipManifestV1;
  embeddedMediaCount: number;
}> {
  const exportedAt = new Date().toISOString();
  const mediaIds = new Set(collectReferencedMediaIds(input.snapshot.state));
  if (input.coverMediaId) {
    mediaIds.add(input.coverMediaId);
  }

  const mediaManifest: Record<string, CanvasZipMediaEntryV1> = {};
  const mediaZipEntries: ZipArchiveWriteEntry[] = [];
  const usedSafeSegments = new Set<string>();

  let index = 0;
  for (const mediaId of mediaIds) {
    const record = await input.loadMediaBlob(mediaId);
    if (!record?.blob) {
      continue;
    }

    const safeMime = assertAllowedStoredRasterMimeType(
      record.mimeType || record.blob.type || "image/png"
    );
    let segment = sanitizeMediaIdSegment(mediaId, index);
    while (usedSafeSegments.has(segment)) {
      index += 1;
      segment = `${segment}-${index}`;
    }
    usedSafeSegments.add(segment);
    index += 1;

    const ext = extensionForMimeType(safeMime);
    const entryPath = `media/${segment}.${ext}`;
    mediaZipEntries.push({
      path: entryPath,
      data: record.blob,
    });

    let thumbEntryPath: string | null = null;
    if (record.thumbnailBlob && record.thumbnailBlob.size > 0) {
      const thumbExt = extensionForMimeType(
        record.thumbnailBlob.type || "image/webp"
      );
      thumbEntryPath = `media/${segment}.thumb.${thumbExt}`;
      mediaZipEntries.push({
        path: thumbEntryPath,
        data: record.thumbnailBlob,
      });
    }

    mediaManifest[mediaId] = {
      id: record.id,
      entryPath,
      thumbEntryPath,
      mimeType: safeMime,
      fileName: record.fileName,
      width: record.width,
      height: record.height,
      source: record.source,
      prompt: record.prompt ?? null,
      modelName: record.modelName ?? null,
    };
  }

  const embeddedMediaCount = Object.keys(mediaManifest).length;
  const manifest: CanvasZipManifestV1 = {
    schema: CANVAS_ZIP_MANIFEST_SCHEMA,
    version: CANVAS_ZIP_MANIFEST_VERSION,
    exportedAt,
    project: {
      name: normalizeCanvasAssetName(input.name) || "Untitled canvas",
      description: input.description ?? null,
      coverMediaId: input.coverMediaId ?? null,
    },
    snapshot: input.snapshot,
    ...(embeddedMediaCount > 0 ? { mediaManifest } : {}),
  };

  const manifestBytes = new TextEncoder().encode(
    JSON.stringify(manifest, null, 2)
  );
  const zipBlob = await createZipArchiveBlob([
    { path: "manifest.json", data: manifestBytes },
    ...mediaZipEntries,
  ]);

  return {
    zipBlob,
    manifest,
    embeddedMediaCount,
  };
}

export type ImportedCanvasBundleResult = {
  name: string;
  description: string | null;
  coverMediaId: string | null;
  snapshot: CanvasCloudSnapshot;
  importedMediaCount: number;
};

function extractSnapshotFromUnknown(value: unknown): CanvasCloudSnapshot | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    value.schema === CANVAS_CLOUD_SNAPSHOT_SCHEMA &&
    value.schemaVersion === CANVAS_CLOUD_SNAPSHOT_VERSION &&
    value.canvasStateVersion === CANVAS_SPACE_STATE_VERSION
  ) {
    const state = parseCanvasState(JSON.stringify(value.state ?? null));
    if (!state) return null;
    return {
      schema: CANVAS_CLOUD_SNAPSHOT_SCHEMA,
      schemaVersion: CANVAS_CLOUD_SNAPSHOT_VERSION,
      canvasStateVersion: CANVAS_SPACE_STATE_VERSION,
      savedAt:
        typeof value.savedAt === "string" && value.savedAt.trim()
          ? value.savedAt
          : new Date().toISOString(),
      state,
    };
  }

  const rawState = parseCanvasState(JSON.stringify(value));
  return rawState ? createCanvasCloudSnapshot(rawState) : null;
}

function normalizeImportedSource(raw: unknown): LocalMediaSource {
  return raw === "generated" || raw === "tool_output" || raw === "cover"
    ? raw
    : "upload";
}

export async function parseAndImportCanvasBundle(
  rawJson: string,
  deps: {
    fallbackName?: string;
    saveEmbeddedMedia: (input: {
      dataUrl: string;
      fileName: string | null;
      source: LocalMediaSource;
    }) => Promise<{ id: string }>;
  }
): Promise<ImportedCanvasBundleResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("导入文件不是有效的 JSON 格式。");
  }

  if (!isRecord(parsed)) {
    throw new Error("导入文件内容无效。");
  }

  let projectName =
    normalizeCanvasAssetName(deps.fallbackName ?? "") || "导入的画板";
  let description: string | null = null;
  let originalCoverMediaId: string | null = null;
  let snapshot: CanvasCloudSnapshot | null = null;
  let embeddedMediaEntries: EmbeddedCanvasMediaAsset[] = [];

  if (parsed.schema === CANVAS_EXPORT_SCHEMA) {
    if (parsed.version !== CANVAS_EXPORT_VERSION) {
      throw new Error(`不支持的画布导出格式版本（v${String(parsed.version)}）。`);
    }

    if (isRecord(parsed.project)) {
      const candidateName = normalizeCanvasAssetName(parsed.project.name);
      if (candidateName) {
        projectName = candidateName;
      }
      if (typeof parsed.project.description === "string") {
        description = parsed.project.description;
      }
      if (
        typeof parsed.project.coverMediaId === "string" &&
        parsed.project.coverMediaId.trim()
      ) {
        originalCoverMediaId = parsed.project.coverMediaId.trim();
      }
    }

    snapshot = extractSnapshotFromUnknown(parsed.snapshot);

    if (isRecord(parsed.embeddedMedia)) {
      embeddedMediaEntries = Object.entries(parsed.embeddedMedia)
        .map(([key, item]) => {
          if (
            isUnsafeObjectKey(key) ||
            !isRecord(item) ||
            typeof item.dataUrl !== "string"
          ) {
            return null;
          }
          return {
            id:
              typeof item.id === "string" && item.id.trim()
                ? item.id.trim()
                : key,
            mimeType:
              typeof item.mimeType === "string" && item.mimeType.trim()
                ? item.mimeType.trim()
                : "image/png",
            fileName: typeof item.fileName === "string" ? item.fileName : null,
            width: typeof item.width === "number" ? item.width : null,
            height: typeof item.height === "number" ? item.height : null,
            source: normalizeImportedSource(item.source),
            dataUrl: item.dataUrl,
          } satisfies EmbeddedCanvasMediaAsset;
        })
        .filter((entry): entry is EmbeddedCanvasMediaAsset => entry !== null);
    }
  } else {
    snapshot = extractSnapshotFromUnknown(parsed);
  }

  if (!snapshot) {
    throw new Error("未能在导入文件中解析出有效的画布节点状态。");
  }

  const idMap = new Map<string, string>();
  let importedMediaCount = 0;

  for (const media of embeddedMediaEntries) {
    const trimmedDataUrl = media.dataUrl.trim();
    if (!trimmedDataUrl.toLowerCase().startsWith("data:image/")) {
      continue;
    }
    if (
      !isSafeCanvasImageUrl(trimmedDataUrl) ||
      media.mimeType.toLowerCase().includes("svg")
    ) {
      throw new Error(
        "导入文件包含不受支持或存在安全风险的内嵌图片格式（如 SVG），已拒绝导入。"
      );
    }
    const saved = await deps.saveEmbeddedMedia({
      dataUrl: trimmedDataUrl,
      fileName: media.fileName,
      source: media.source,
    });
    idMap.set(media.id, saved.id);
    importedMediaCount += 1;
  }

  const remappedState = remapMediaIdsInCanvasState(snapshot.state, idMap);
  const nextCoverMediaId = originalCoverMediaId
    ? idMap.get(originalCoverMediaId) ?? null
    : null;

  return {
    name: projectName,
    description,
    coverMediaId: nextCoverMediaId,
    snapshot: {
      ...snapshot,
      state: remappedState,
    },
    importedMediaCount,
  };
}

/**
 * Parses and imports a `.canvas.zip` binary archive without Base64 string overhead.
 */
export async function parseAndImportCanvasZipArchive(
  zipBlob: Blob,
  deps: {
    fallbackName?: string;
    saveMediaBlobEntry: (input: {
      blob: Blob;
      thumbnailBlob?: Blob | null;
      width?: number | null;
      height?: number | null;
      fileName: string | null;
      source: LocalMediaSource;
      prompt?: string | null;
      modelName?: string | null;
    }) => Promise<{ id: string }>;
  }
): Promise<ImportedCanvasBundleResult> {
  const entries = await readZipArchiveEntries(zipBlob);
  const manifestEntry = entries.get("manifest.json");
  if (!manifestEntry) {
    throw new Error("无效的画布压缩包：未找到 manifest.json。");
  }

  const manifestText = await manifestEntry.readText(32 * 1024 * 1024);
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestText);
  } catch {
    throw new Error("画布压缩包中的 manifest.json 格式损坏。");
  }

  if (
    !isRecord(parsed) ||
    parsed.schema !== CANVAS_ZIP_MANIFEST_SCHEMA ||
    parsed.version !== CANVAS_ZIP_MANIFEST_VERSION
  ) {
    throw new Error("不支持或已损坏的画布 ZIP 归档版本。");
  }

  let projectName =
    normalizeCanvasAssetName(deps.fallbackName ?? "") || "导入的画板";
  let description: string | null = null;
  let originalCoverMediaId: string | null = null;

  if (isRecord(parsed.project)) {
    const candidateName = normalizeCanvasAssetName(parsed.project.name);
    if (candidateName) {
      projectName = candidateName;
    }
    if (typeof parsed.project.description === "string") {
      description = parsed.project.description;
    }
    if (
      typeof parsed.project.coverMediaId === "string" &&
      parsed.project.coverMediaId.trim()
    ) {
      originalCoverMediaId = parsed.project.coverMediaId.trim();
    }
  }

  const snapshot = extractSnapshotFromUnknown(parsed.snapshot);
  if (!snapshot) {
    throw new Error("未能在画布压缩包中解析出有效的画布节点状态。");
  }

  const idMap = new Map<string, string>();
  let importedMediaCount = 0;

  if (isRecord(parsed.mediaManifest)) {
    for (const [key, item] of Object.entries(parsed.mediaManifest)) {
      if (
        isUnsafeObjectKey(key) ||
        !isRecord(item) ||
        typeof item.entryPath !== "string" ||
        !item.entryPath.trim()
      ) {
        continue;
      }

      const rawMime =
        typeof item.mimeType === "string" && item.mimeType.trim()
          ? item.mimeType.trim()
          : "image/png";
      const safeMime = assertAllowedStoredRasterMimeType(rawMime);

      const zipMediaEntry = entries.get(item.entryPath.trim());
      if (!zipMediaEntry) {
        continue;
      }

      const mediaBlob = await zipMediaEntry.readBlob(safeMime);
      await assertSafeRasterBlobHeader(mediaBlob);

      let thumbnailBlob: Blob | null = null;
      if (typeof item.thumbEntryPath === "string" && item.thumbEntryPath.trim()) {
        const thumbEntry = entries.get(item.thumbEntryPath.trim());
        if (thumbEntry) {
          const candidateThumb = await thumbEntry.readBlob("image/webp");
          await assertSafeRasterBlobHeader(candidateThumb);
          thumbnailBlob = candidateThumb;
        }
      }

      const originalId =
        typeof item.id === "string" && item.id.trim() ? item.id.trim() : key;
      const saved = await deps.saveMediaBlobEntry({
        blob: mediaBlob,
        thumbnailBlob,
        width: typeof item.width === "number" ? item.width : null,
        height: typeof item.height === "number" ? item.height : null,
        fileName: typeof item.fileName === "string" ? item.fileName : null,
        source: normalizeImportedSource(item.source),
        prompt: typeof item.prompt === "string" ? item.prompt : null,
        modelName: typeof item.modelName === "string" ? item.modelName : null,
      });

      idMap.set(originalId, saved.id);
      importedMediaCount += 1;
    }
  }

  const remappedState = remapMediaIdsInCanvasState(snapshot.state, idMap);
  const nextCoverMediaId = originalCoverMediaId
    ? idMap.get(originalCoverMediaId) ?? null
    : null;

  return {
    name: projectName,
    description,
    coverMediaId: nextCoverMediaId,
    snapshot: {
      ...snapshot,
      state: remappedState,
    },
    importedMediaCount,
  };
}

/**
 * Unified import entry point supporting `.canvas.zip` binary archives as well as
 * legacy `.canvas.bundle.json` and lightweight `.canvas.json` files.
 */
export async function parseAndImportCanvasFile(
  fileOrBlob: Blob,
  deps: {
    fallbackName?: string;
    saveEmbeddedMedia: (input: {
      dataUrl: string;
      fileName: string | null;
      source: LocalMediaSource;
    }) => Promise<{ id: string }>;
    saveMediaBlobEntry: (input: {
      blob: Blob;
      thumbnailBlob?: Blob | null;
      width?: number | null;
      height?: number | null;
      fileName: string | null;
      source: LocalMediaSource;
      prompt?: string | null;
      modelName?: string | null;
    }) => Promise<{ id: string }>;
  }
): Promise<ImportedCanvasBundleResult> {
  if (await isZipArchiveBlob(fileOrBlob)) {
    return parseAndImportCanvasZipArchive(fileOrBlob, {
      fallbackName: deps.fallbackName,
      saveMediaBlobEntry: deps.saveMediaBlobEntry,
    });
  }

  const rawJson = await fileOrBlob.text();
  return parseAndImportCanvasBundle(rawJson, {
    fallbackName: deps.fallbackName,
    saveEmbeddedMedia: deps.saveEmbeddedMedia,
  });
}

export function triggerBlobDownload(filename: string, blob: Blob) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const url = URL.createObjectURL(blob);

  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

export function triggerJsonFileDownload(filename: string, data: unknown) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  triggerBlobDownload(filename, blob);
}
