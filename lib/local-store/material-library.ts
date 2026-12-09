import { localBlobManager } from "@/lib/local-store/blob-manager";
import {
  deleteMediaBlob,
  inspectMediaReferences,
  listMediaBlobs,
  type MediaReferenceReport,
} from "@/lib/local-store/media-store";
import {
  buildIdbMediaUri,
  parseIdbMediaUri,
  type LocalMediaBlobRecord,
  type LocalMediaSource,
} from "@/lib/local-store/types";

export type LocalMaterialItem = {
  id: string;
  source: LocalMediaSource;
  fileName: string | null;
  imageUrl: string;
  thumbnailUrl: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  prompt: string | null;
  modelName: string | null;
  createdAt: string;
  timelineGroupKey: string;
  timelineGroupLabel: string;
};

export type LocalMaterialTimelineGroup = {
  key: string;
  label: string;
  items: LocalMaterialItem[];
};

export type LocalMaterialSummary = {
  historyCount: number;
  uploadCount: number;
  totalBytes: number;
};

function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLocalTimelineGroup(
  isoDate: string,
  now: Date = new Date()
): { key: string; label: string } {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return { key: "unknown", label: "更早" };
  }

  const key = toLocalDateKey(parsed);
  const todayKey = toLocalDateKey(now);
  if (key === todayKey) {
    return { key, label: "今天" };
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key === toLocalDateKey(yesterday)) {
    return { key, label: "昨天" };
  }

  const month = parsed.getMonth() + 1;
  const day = parsed.getDate();
  if (parsed.getFullYear() === now.getFullYear()) {
    return { key, label: `${month}月${day}日` };
  }

  return { key, label: `${parsed.getFullYear()}年${month}月${day}日` };
}

export function formatLocalBytesLabel(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function filterLocalMaterialItems<
  T extends Pick<
    LocalMaterialItem,
    "source" | "fileName" | "prompt" | "modelName"
  >,
>(
  items: readonly T[],
  options?: {
    sourceFilter?: "all" | LocalMediaSource;
    query?: string;
  }
): T[] {
  const sourceFilter = options?.sourceFilter ?? "all";
  const normalizedQuery = options?.query?.trim().toLowerCase() ?? "";

  return items.filter((item) => {
    if (sourceFilter !== "all" && item.source !== sourceFilter) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      item.fileName ?? "",
      item.prompt ?? "",
      item.modelName ?? "",
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function groupLocalMaterialByTimeline(
  items: readonly LocalMaterialItem[]
): LocalMaterialTimelineGroup[] {
  const groups = new Map<string, LocalMaterialTimelineGroup>();

  for (const item of items) {
    let group = groups.get(item.timelineGroupKey);
    if (!group) {
      group = {
        key: item.timelineGroupKey,
        label: item.timelineGroupLabel,
        items: [],
      };
      groups.set(item.timelineGroupKey, group);
    }
    group.items.push(item);
  }

  return Array.from(groups.values());
}

export function summarizeLocalMediaRecords(
  records: readonly Pick<LocalMediaBlobRecord, "source" | "byteSize" | "thumbnailBlob">[]
): LocalMaterialSummary {
  let historyCount = 0;
  let uploadCount = 0;
  let totalBytes = 0;

  for (const record of records) {
    if (record.source === "cover") {
      continue;
    }

    totalBytes += record.byteSize + (record.thumbnailBlob?.size ?? 0);
    if (record.source === "generated" || record.source === "tool_output") {
      historyCount += 1;
    } else if (record.source === "upload") {
      uploadCount += 1;
    }
  }

  return {
    historyCount,
    uploadCount,
    totalBytes,
  };
}

async function toLocalMaterialItem(
  record: LocalMediaBlobRecord,
  now: Date
): Promise<LocalMaterialItem | null> {
  const thumbUrl = record.thumbnailBlob
    ? localBlobManager.registerThumbnailBlob(record.id, record.thumbnailBlob)
    : localBlobManager.registerBlob(record.id, record.blob, null).thumbUrl;

  if (!thumbUrl) {
    return null;
  }

  const cachedOriginalUrl =
    localBlobManager.getCachedMediaUrl(record.id, "original") ??
    buildIdbMediaUri(record.id, "original");

  const group = formatLocalTimelineGroup(record.createdAt, now);

  return {
    id: record.id,
    source: record.source,
    fileName: record.fileName,
    imageUrl: cachedOriginalUrl,
    thumbnailUrl: thumbUrl,
    mimeType: record.mimeType,
    fileSizeBytes: record.byteSize,
    width: record.width,
    height: record.height,
    prompt: record.prompt ?? null,
    modelName: record.modelName ?? null,
    createdAt: record.createdAt,
    timelineGroupKey: group.key,
    timelineGroupLabel: group.label,
  };
}

export async function resolveLocalMaterialOriginalUrl(
  item: Pick<LocalMaterialItem, "id" | "imageUrl" | "thumbnailUrl">
): Promise<string> {
  if (!parseIdbMediaUri(item.imageUrl)) {
    return item.imageUrl;
  }
  return (
    (await localBlobManager.resolveMediaUrl(item.id, "original")) ??
    item.thumbnailUrl
  );
}

export async function inspectLocalMaterialReferences(
  mediaId: string
): Promise<MediaReferenceReport> {
  return inspectMediaReferences(mediaId);
}

export async function loadLocalMaterialFeed(options: {
  sources: LocalMediaSource[];
  limit?: number;
}): Promise<LocalMaterialItem[]> {
  const records = await listMediaBlobs({
    source: options.sources,
    limit: options.limit,
  });

  const now = new Date();
  const mapped = await Promise.all(
    records.map((record) => toLocalMaterialItem(record, now))
  );

  return mapped.filter((item): item is LocalMaterialItem => item !== null);
}

export async function loadLocalMaterialSummary(): Promise<LocalMaterialSummary> {
  const records = await listMediaBlobs({
    source: ["generated", "tool_output", "upload"],
  });
  return summarizeLocalMediaRecords(records);
}

export async function removeLocalMaterialItem(id: string): Promise<void> {
  await deleteMediaBlob(id);
}
