import type { CanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import type { CanvasPersistedState } from "@/lib/canvas-space/persistence";

export const IDB_MEDIA_URI_PREFIX = "idb://media/";
export const IDB_MEDIA_THUMB_SUFFIX = "/thumb";

export type LocalMediaVariant = "original" | "thumb";

export type LocalMediaSource =
  | "upload"
  | "generated"
  | "tool_output"
  | "cover";

export type LocalProjectRecord = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  latestVersionId: string | null;
  coverMediaId: string | null;
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  byteSize: number;
  versionNumber: number;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
};

export type LocalSnapshotRecord = {
  projectId: string;
  snapshot: CanvasCloudSnapshot;
  updatedAt: string;
};

export type LocalMediaBlobRecord = {
  id: string;
  blob: Blob;
  thumbnailBlob: Blob | null;
  mimeType: string;
  width: number | null;
  height: number | null;
  byteSize: number;
  fileName: string | null;
  source: LocalMediaSource;
  prompt?: string | null;
  modelName?: string | null;
  createdAt: string;
};

export type LocalSettingRecord<T = unknown> = {
  key: string;
  value: T;
  updatedAt: string;
};

export type LocalDraftRecord = {
  key: string;
  projectId: string | null;
  baseVersionNumber: number | null;
  state: CanvasPersistedState;
  updatedAt: string;
};

export type CanvasExportMode = "lightweight" | "bundle" | "zip";

export const CANVAS_EXPORT_SCHEMA = "ooxoo.canvas.export";
export const CANVAS_EXPORT_VERSION = 1;

export const CANVAS_ZIP_MANIFEST_SCHEMA = "ooxoo.canvas.zip.manifest";
export const CANVAS_ZIP_MANIFEST_VERSION = 1;

export type CanvasZipMediaEntryV1 = {
  id: string;
  entryPath: string;
  thumbEntryPath?: string | null;
  mimeType: string;
  fileName: string | null;
  width: number | null;
  height: number | null;
  source: LocalMediaSource;
  prompt?: string | null;
  modelName?: string | null;
};

export type CanvasZipManifestV1 = {
  schema: typeof CANVAS_ZIP_MANIFEST_SCHEMA;
  version: typeof CANVAS_ZIP_MANIFEST_VERSION;
  exportedAt: string;
  project: {
    name: string;
    description: string | null;
    coverMediaId: string | null;
  };
  snapshot: CanvasCloudSnapshot;
  mediaManifest?: Record<string, CanvasZipMediaEntryV1>;
};

export type EmbeddedCanvasMediaAsset = {
  id: string;
  mimeType: string;
  fileName: string | null;
  width: number | null;
  height: number | null;
  source: LocalMediaSource;
  dataUrl: string;
};

export type CanvasExportFileV1 = {
  schema: typeof CANVAS_EXPORT_SCHEMA;
  version: typeof CANVAS_EXPORT_VERSION;
  mode: CanvasExportMode;
  exportedAt: string;
  project: {
    name: string;
    description: string | null;
    coverMediaId: string | null;
  };
  snapshot: CanvasCloudSnapshot;
  embeddedMedia?: Record<string, EmbeddedCanvasMediaAsset>;
};

export function buildIdbMediaUri(
  mediaId: string,
  variant: LocalMediaVariant = "original"
) {
  const normalized = mediaId.trim();
  return variant === "thumb"
    ? `${IDB_MEDIA_URI_PREFIX}${normalized}${IDB_MEDIA_THUMB_SUFFIX}`
    : `${IDB_MEDIA_URI_PREFIX}${normalized}`;
}

export function parseIdbMediaUri(
  value: unknown
): { mediaId: string; variant: LocalMediaVariant } | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed.startsWith(IDB_MEDIA_URI_PREFIX)) {
    return null;
  }

  const rest = trimmed.slice(IDB_MEDIA_URI_PREFIX.length);
  if (!rest) {
    return null;
  }

  if (rest.endsWith(IDB_MEDIA_THUMB_SUFFIX)) {
    const mediaId = rest.slice(0, -IDB_MEDIA_THUMB_SUFFIX.length).trim();
    return mediaId ? { mediaId, variant: "thumb" } : null;
  }

  const mediaId = rest.replace(/\/+$/, "").trim();
  return mediaId ? { mediaId, variant: "original" } : null;
}

export function isIdbMediaUri(value: unknown): value is string {
  return parseIdbMediaUri(value) !== null;
}

export function createLocalUuid(prefix = "") {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}-${raw}` : raw;
}

export function measureUtf8ByteLength(text: string) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length;
}
