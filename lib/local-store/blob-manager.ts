"use client";

import { idbGet, LOCAL_STORE_NAMES } from "@/lib/local-store/db";
import {
  parseIdbMediaUri,
  type LocalMediaBlobRecord,
  type LocalMediaVariant,
} from "@/lib/local-store/types";

type CachedMediaUrls = {
  originalUrl?: string;
  thumbUrl?: string;
};

type ManagedUrlEntry = {
  mediaId: string;
  variant: LocalMediaVariant;
};

export type MediaBlobFetcher = (
  mediaId: string
) => Promise<LocalMediaBlobRecord | null>;

export type LocalBlobLeaseScope = {
  readonly id: string;
  retain: (mediaId: string | null | undefined) => void;
  retainMany: (mediaIds: Iterable<string>) => void;
  release: () => void;
};

let nextScopeCounter = 0;

/**
 * Manages browser ObjectURL lifecycle for IndexedDB `media_blobs`.
 * Keeps a forward cache (mediaId -> blob: URL) to prevent duplicate URL allocation,
 * a reverse lookup (blob: URL -> mediaId) to avoid duplicate archiving on save,
 * lazy variant allocation (thumbnail-only views do not pin full-res ObjectURLs),
 * and reference-counted scopes so SPA route unmounts release unused ObjectURLs safely.
 */
export class LocalBlobManager {
  private readonly byMediaId = new Map<string, CachedMediaUrls>();
  private readonly byObjectUrl = new Map<string, ManagedUrlEntry>();
  private readonly pendingLoads = new Map<
    string,
    Promise<LocalMediaBlobRecord | null>
  >();
  private readonly activeScopes = new Map<string, Set<string>>();
  private readonly fetchBlobRecord: MediaBlobFetcher;

  constructor(fetchBlobRecord?: MediaBlobFetcher) {
    this.fetchBlobRecord =
      fetchBlobRecord ??
      ((mediaId) =>
        idbGet<LocalMediaBlobRecord>(LOCAL_STORE_NAMES.mediaBlobs, mediaId));
  }

  registerBlob(
    mediaId: string,
    blob: Blob,
    thumbnailBlob?: Blob | null,
    options?: { replaceExisting?: boolean }
  ): { originalUrl: string; thumbUrl: string } {
    if (options?.replaceExisting) {
      this.revokeMedia(mediaId);
    }

    const existing = this.byMediaId.get(mediaId) ?? {};

    if (!existing.originalUrl) {
      const originalUrl = URL.createObjectURL(blob);
      existing.originalUrl = originalUrl;
      this.byObjectUrl.set(originalUrl, { mediaId, variant: "original" });
    }

    if (!existing.thumbUrl) {
      if (thumbnailBlob) {
        const thumbUrl = URL.createObjectURL(thumbnailBlob);
        existing.thumbUrl = thumbUrl;
        this.byObjectUrl.set(thumbUrl, { mediaId, variant: "thumb" });
      } else {
        existing.thumbUrl = existing.originalUrl;
      }
    }

    this.byMediaId.set(mediaId, existing);
    return {
      originalUrl: existing.originalUrl,
      thumbUrl: existing.thumbUrl,
    };
  }

  registerThumbnailBlob(mediaId: string, thumbnailBlob: Blob): string {
    const existing = this.byMediaId.get(mediaId) ?? {};
    if (!existing.thumbUrl) {
      const thumbUrl = URL.createObjectURL(thumbnailBlob);
      existing.thumbUrl = thumbUrl;
      this.byObjectUrl.set(thumbUrl, { mediaId, variant: "thumb" });
      this.byMediaId.set(mediaId, existing);
    }
    return existing.thumbUrl;
  }

  getCachedMediaUrl(
    mediaId: string,
    variant: LocalMediaVariant = "original"
  ): string | null {
    const entry = this.byMediaId.get(mediaId);
    if (!entry) return null;
    return variant === "thumb"
      ? entry.thumbUrl ?? entry.originalUrl ?? null
      : entry.originalUrl ?? null;
  }

  lookupManagedObjectUrl(url: unknown): ManagedUrlEntry | null {
    if (typeof url !== "string") {
      return null;
    }
    return this.byObjectUrl.get(url.trim()) ?? null;
  }

  async resolveMediaUrl(
    mediaId: string,
    variant: LocalMediaVariant = "original"
  ): Promise<string | null> {
    const cached = this.getCachedMediaUrl(mediaId, variant);
    if (cached) {
      return cached;
    }

    let pending = this.pendingLoads.get(mediaId);
    if (!pending) {
      pending = this.fetchBlobRecord(mediaId).finally(() => {
        this.pendingLoads.delete(mediaId);
      });
      this.pendingLoads.set(mediaId, pending);
    }

    const record = await pending;
    if (!record?.blob) {
      return null;
    }

    if (variant === "thumb" && record.thumbnailBlob) {
      return this.registerThumbnailBlob(mediaId, record.thumbnailBlob);
    }

    const urls = this.registerBlob(mediaId, record.blob, record.thumbnailBlob);
    return variant === "thumb" ? urls.thumbUrl : urls.originalUrl;
  }

  async resolveUri(uri: string): Promise<string> {
    const parsed = parseIdbMediaUri(uri);
    if (!parsed) {
      return uri;
    }

    const resolved = await this.resolveMediaUrl(parsed.mediaId, parsed.variant);
    return resolved ?? "";
  }

  createScope(): LocalBlobLeaseScope {
    nextScopeCounter += 1;
    const scopeId = `blob-scope-${nextScopeCounter}`;
    const mediaIds = new Set<string>();
    this.activeScopes.set(scopeId, mediaIds);

    return {
      id: scopeId,
      retain: (mediaId) => {
        const normalized = mediaId?.trim();
        if (normalized && this.activeScopes.has(scopeId)) {
          mediaIds.add(normalized);
        }
      },
      retainMany: (items) => {
        if (!this.activeScopes.has(scopeId)) {
          return;
        }
        for (const item of items) {
          const normalized = item?.trim();
          if (normalized) {
            mediaIds.add(normalized);
          }
        }
      },
      release: () => {
        const owned = this.activeScopes.get(scopeId);
        if (!owned) {
          return;
        }
        this.activeScopes.delete(scopeId);

        for (const mediaId of owned) {
          let retainedElsewhere = false;
          for (const otherSet of this.activeScopes.values()) {
            if (otherSet.has(mediaId)) {
              retainedElsewhere = true;
              break;
            }
          }
          if (!retainedElsewhere) {
            this.revokeMedia(mediaId);
          }
        }
      },
    };
  }

  revokeMedia(mediaId: string) {
    const entry = this.byMediaId.get(mediaId);
    if (!entry) {
      return;
    }

    if (entry.originalUrl) {
      this.byObjectUrl.delete(entry.originalUrl);
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(entry.originalUrl);
      }
    }

    if (entry.thumbUrl && entry.thumbUrl !== entry.originalUrl) {
      this.byObjectUrl.delete(entry.thumbUrl);
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(entry.thumbUrl);
      }
    }

    this.byMediaId.delete(mediaId);
  }

  revokeAll() {
    this.activeScopes.clear();
    for (const mediaId of Array.from(this.byMediaId.keys())) {
      this.revokeMedia(mediaId);
    }
  }
}

export const localBlobManager = new LocalBlobManager();
