import {
  CANVAS_SPACE_STATE_VERSION,
  parseCanvasState,
  type CanvasPersistedState,
} from "@/lib/canvas-space/persistence";

export const CANVAS_CLOUD_SNAPSHOT_SCHEMA = "ooxoo.canvas.asset";
export const CANVAS_CLOUD_SNAPSHOT_VERSION = 1;
export const CANVAS_CLOUD_SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024;

export type CanvasCloudSnapshot = {
  schema: typeof CANVAS_CLOUD_SNAPSHOT_SCHEMA;
  schemaVersion: typeof CANVAS_CLOUD_SNAPSHOT_VERSION;
  canvasStateVersion: typeof CANVAS_SPACE_STATE_VERSION;
  savedAt: string;
  state: CanvasPersistedState;
};

export type CanvasCloudSnapshotSummary = {
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  byteSize: number;
};

export type CanvasSnapshotValidationResult =
  | {
      ok: true;
      snapshot: CanvasCloudSnapshot;
      summary: CanvasCloudSnapshotSummary;
      generationIds: string[];
      mediaAssetIds: string[];
    }
  | {
      ok: false;
      error: string;
      status: number;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPositiveInteger(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;
}

function collectProblematicImageValues(value: unknown, path = "$", out: string[] = []) {
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase();
    if (trimmed.startsWith("data:image/") || trimmed.startsWith("blob:")) {
      out.push(path);
    }
    return out;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectProblematicImageValues(item, `${path}[${index}]`, out);
    });
    return out;
  }

  if (isRecord(value)) {
    for (const [key, item] of Object.entries(value)) {
      collectProblematicImageValues(item, `${path}.${key}`, out);
    }
  }

  return out;
}

function collectImageAssetRefIds(
  value: unknown,
  out: { generationIds: Set<string>; mediaAssetIds: Set<string> } = {
    generationIds: new Set<string>(),
    mediaAssetIds: new Set<string>(),
  }
) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectImageAssetRefIds(item, out));
    return out;
  }

  if (!isRecord(value)) {
    return out;
  }

  const generationId = value.generationId;
  if (typeof generationId === "string" && generationId.trim()) {
    out.generationIds.add(generationId.trim());
  }

  const mediaAssetId = value.mediaAssetId;
  if (typeof mediaAssetId === "string" && mediaAssetId.trim()) {
    out.mediaAssetIds.add(mediaAssetId.trim());
  }

  for (const item of Object.values(value)) {
    collectImageAssetRefIds(item, out);
  }

  return out;
}

function normalizeSnapshotEnvelope(value: unknown): CanvasCloudSnapshot | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value.schema === CANVAS_CLOUD_SNAPSHOT_SCHEMA) {
    const schemaVersion = readPositiveInteger(value.schemaVersion);
    const canvasStateVersion = readPositiveInteger(value.canvasStateVersion);
    const state = parseCanvasState(JSON.stringify(value.state ?? null));

    if (
      schemaVersion !== CANVAS_CLOUD_SNAPSHOT_VERSION ||
      canvasStateVersion !== CANVAS_SPACE_STATE_VERSION ||
      !state
    ) {
      return null;
    }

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

  const state = parseCanvasState(JSON.stringify(value));
  if (!state) {
    return null;
  }

  return createCanvasCloudSnapshot(state);
}

export function createCanvasCloudSnapshot(
  state: CanvasPersistedState,
  now: Date = new Date()
): CanvasCloudSnapshot {
  return {
    schema: CANVAS_CLOUD_SNAPSHOT_SCHEMA,
    schemaVersion: CANVAS_CLOUD_SNAPSHOT_VERSION,
    canvasStateVersion: CANVAS_SPACE_STATE_VERSION,
    savedAt: now.toISOString(),
    state,
  };
}

export function summarizeCanvasCloudSnapshot(
  snapshot: CanvasCloudSnapshot
): CanvasCloudSnapshotSummary {
  return {
    nodeCount: snapshot.state.nodes.length,
    edgeCount: snapshot.state.edges.length,
    groupCount: snapshot.state.groups?.length ?? 0,
    byteSize: Buffer.byteLength(JSON.stringify(snapshot), "utf8"),
  };
}

export function validateCanvasCloudSnapshot(
  value: unknown,
  options?: {
    maxBytes?: number;
  }
): CanvasSnapshotValidationResult {
  const snapshot = normalizeSnapshotEnvelope(value);
  if (!snapshot) {
    return {
      ok: false,
      status: 400,
      error: "Canvas snapshot is invalid.",
    };
  }

  const blockedPaths = collectProblematicImageValues(snapshot.state);
  if (blockedPaths.length > 0) {
    return {
      ok: false,
      status: 422,
      error:
        "Canvas contains local image data that cannot be saved to the cloud yet. Upload or regenerate those images before saving.",
    };
  }

  const summary = summarizeCanvasCloudSnapshot(snapshot);
  const maxBytes = options?.maxBytes ?? CANVAS_CLOUD_SNAPSHOT_MAX_BYTES;
  if (summary.byteSize > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Canvas snapshot is too large to save. Limit is ${Math.round(
        maxBytes / 1024 / 1024
      )} MB.`,
    };
  }

  const imageAssetRefs = collectImageAssetRefIds(snapshot.state);
  return {
    ok: true,
    snapshot,
    summary,
    generationIds: [...imageAssetRefs.generationIds],
    mediaAssetIds: [...imageAssetRefs.mediaAssetIds],
  };
}

export function parseCanvasCloudSnapshotJson(raw: string) {
  const result = validateCanvasCloudSnapshot(JSON.parse(raw));
  return result.ok ? result.snapshot : null;
}
