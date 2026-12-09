import {
  createCanvasImageAssetRef,
  readCanvasImageAssetRef,
  type CanvasImageAssetRef,
} from "@/lib/canvas-space/image-assets";
import {
  isSafeCanvasImageUrl,
  isUnsafeObjectKey,
} from "@/lib/canvas-space/image-persistence";
import type { CanvasPersistedState } from "@/lib/canvas-space/persistence";
import {
  buildIdbMediaUri,
  parseIdbMediaUri,
  type LocalMediaVariant,
} from "@/lib/local-store/types";

const PRIMARY_IMAGE_KEYS = new Set(["imageSrc", "image", "preview"]);
const IMAGE_ASSET_KEYS = new Set([
  "imageAsset",
  "sourceImageAsset",
  "localImageAsset",
  "frozenOutputAsset",
  "sourceImageAssets",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInlineImageUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized.startsWith("data:image/") || normalized.startsWith("blob:");
}

function readDisplayFileName(record: Record<string, unknown>) {
  for (const key of ["fileName", "filename", "label", "title", "name"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return null;
}

export type ManagedUrlLookup = (
  url: unknown
) => { mediaId: string; variant: LocalMediaVariant } | null;

export type LocalImageArchiver = (input: {
  sourceUrl: string;
  fileName: string | null;
}) => Promise<{
  mediaAssetId: string;
  liveImageUrl: string;
  liveThumbnailUrl: string;
}>;

export type DehydrateCanvasStateResult = {
  state: CanvasPersistedState;
  archivedCount: number;
  archivedLiveSources: Map<
    string,
    {
      mediaAssetId: string;
      liveImageUrl: string;
      liveThumbnailUrl: string;
    }
  >;
};

function makePersistedAssetRef(
  mediaAssetId: string,
  existing?: CanvasImageAssetRef | null
): CanvasImageAssetRef {
  return (
    createCanvasImageAssetRef({
      generationId: existing?.generationId ?? null,
      mediaAssetId,
      imageUrl: buildIdbMediaUri(mediaAssetId, "original"),
      thumbnailUrl: buildIdbMediaUri(mediaAssetId, "thumb"),
    }) ?? {
      mediaAssetId,
      imageUrl: buildIdbMediaUri(mediaAssetId, "original"),
      thumbnailUrl: buildIdbMediaUri(mediaAssetId, "thumb"),
      resolvedAt: new Date().toISOString(),
    }
  );
}

function dehydrateAssetRefObject(
  value: unknown,
  lookupManagedUrl: ManagedUrlLookup
): unknown {
  const ref = readCanvasImageAssetRef(value);
  if (!ref) {
    return value;
  }

  const mediaId =
    ref.mediaAssetId ??
    parseIdbMediaUri(ref.imageUrl)?.mediaId ??
    lookupManagedUrl(ref.imageUrl)?.mediaId ??
    null;

  if (!mediaId) {
    return value;
  }

  return makePersistedAssetRef(mediaId, ref);
}

function resolveSiblingMediaId(
  record: Record<string, unknown>,
  key: string,
  lookupManagedUrl: ManagedUrlLookup
): string | null {
  const candidateAssetKey = PRIMARY_IMAGE_KEYS.has(key)
    ? "imageAsset"
    : key === "sourceImage"
      ? "sourceImageAsset"
      : key === "localImage"
        ? "localImageAsset"
        : key === "frozenOutput"
          ? "frozenOutputAsset"
          : null;

  if (!candidateAssetKey) {
    return null;
  }

  const ref = readCanvasImageAssetRef(record[candidateAssetKey]);
  if (!ref) {
    return null;
  }

  return (
    ref.mediaAssetId ??
    parseIdbMediaUri(ref.imageUrl)?.mediaId ??
    lookupManagedUrl(ref.imageUrl)?.mediaId ??
    null
  );
}

function assignPersistedAssetForKey(
  target: Record<string, unknown>,
  key: string,
  mediaId: string
) {
  const ref = makePersistedAssetRef(mediaId);
  if (PRIMARY_IMAGE_KEYS.has(key)) {
    target.imageAsset = ref;
    return;
  }
  if (key === "sourceImage") {
    target.sourceImageAsset = ref;
    return;
  }
  if (key === "localImage") {
    target.localImageAsset = ref;
    return;
  }
  if (key === "frozenOutput") {
    target.frozenOutputAsset = ref;
    if (target.frozenOutputKind === "image" && !target.imageAsset) {
      target.imageAsset = ref;
    }
  }
}

/**
 * Synchronous dehydration used on fast draft persistence:
 * converts any managed `blob:` URL or asset-paired inline URL into `idb://media/<id>`.
 */
export function dehydrateCanvasValueSync(
  value: unknown,
  lookupManagedUrl: ManagedUrlLookup
): unknown {
  if (typeof value === "string") {
    const managed = lookupManagedUrl(value);
    if (managed) {
      return buildIdbMediaUri(managed.mediaId, managed.variant);
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => dehydrateCanvasValueSync(item, lookupManagedUrl));
  }

  if (!isRecord(value)) {
    return value;
  }

  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (isUnsafeObjectKey(key)) {
      continue;
    }

    if (key === "sourceImageAssets" && Array.isArray(item)) {
      next[key] = item.map((assetItem) =>
        dehydrateAssetRefObject(assetItem, lookupManagedUrl)
      );
      continue;
    }

    if (IMAGE_ASSET_KEYS.has(key)) {
      next[key] = dehydrateAssetRefObject(item, lookupManagedUrl);
      continue;
    }

    if (typeof item === "string") {
      const managed = lookupManagedUrl(item);
      if (managed) {
        next[key] = buildIdbMediaUri(managed.mediaId, managed.variant);
        continue;
      }

      if (isInlineImageUrl(item)) {
        const siblingMediaId = resolveSiblingMediaId(value, key, lookupManagedUrl);
        if (siblingMediaId) {
          next[key] = buildIdbMediaUri(siblingMediaId, "original");
          continue;
        }

        if (item.trim().toLowerCase().startsWith("blob:")) {
          // Drop unmanaged transient blob: URLs so dead session URLs never enter drafts.
          continue;
        }
      }

      next[key] = item;
      continue;
    }

    next[key] = dehydrateCanvasValueSync(item, lookupManagedUrl);
  }

  if (Array.isArray(next.sourceImages)) {
    const sourceAssets = Array.isArray(next.sourceImageAssets)
      ? (next.sourceImageAssets as unknown[])
      : [];
    next.sourceImages = next.sourceImages
      .map((item, index) => {
        if (typeof item !== "string" || !isInlineImageUrl(item)) {
          return item;
        }
        const ref = readCanvasImageAssetRef(sourceAssets[index]);
        if (ref?.mediaAssetId) {
          return buildIdbMediaUri(ref.mediaAssetId, "original");
        }
        if (item.trim().toLowerCase().startsWith("blob:")) {
          return null;
        }
        return item;
      })
      .filter((entry) => entry !== null);
  }

  return next;
}

export function dehydrateCanvasStateSync(
  state: CanvasPersistedState,
  lookupManagedUrl: ManagedUrlLookup
): CanvasPersistedState {
  return {
    ...state,
    nodes: state.nodes.map((node) => ({
      ...node,
      ...(node.data === undefined
        ? {}
        : {
            data: dehydrateCanvasValueSync(
              node.data,
              lookupManagedUrl
            ) as Record<string, unknown>,
          }),
    })),
    edges: state.edges.map((edge) => ({
      ...edge,
      ...(edge.data === undefined
        ? {}
        : {
            data: dehydrateCanvasValueSync(
              edge.data,
              lookupManagedUrl
            ) as Record<string, unknown>,
          }),
    })),
  };
}

/**
 * Full async dehydration before saving a project or exporting:
 * reuses already-managed IndexedDB media IDs in O(1), and archives any newly created
 * inline `data:image/` or external `blob:` images into `media_blobs`.
 */
export async function dehydrateCanvasState(
  state: CanvasPersistedState,
  deps: {
    lookupManagedUrl: ManagedUrlLookup;
    archiveImage: LocalImageArchiver;
  }
): Promise<DehydrateCanvasStateResult> {
  const pendingArchives = new Map<
    string,
    Promise<{
      mediaAssetId: string;
      liveImageUrl: string;
      liveThumbnailUrl: string;
    }>
  >();
  const archivedLiveSources = new Map<
    string,
    {
      mediaAssetId: string;
      liveImageUrl: string;
      liveThumbnailUrl: string;
    }
  >();

  const archiveOnce = (sourceUrl: string, fileName: string | null) => {
    const key = sourceUrl.trim();
    let pending = pendingArchives.get(key);
    if (!pending) {
      pending = deps.archiveImage({ sourceUrl: key, fileName }).then((result) => {
        archivedLiveSources.set(key, result);
        return result;
      });
      pendingArchives.set(key, pending);
    }
    return pending;
  };

  const transformValue = async (
    value: unknown,
    fileName: string | null
  ): Promise<unknown> => {
    if (Array.isArray(value)) {
      const result: unknown[] = [];
      for (const item of value) {
        result.push(await transformValue(item, fileName));
      }
      return result;
    }

    if (!isRecord(value)) {
      return value;
    }

    const currentFileName = readDisplayFileName(value) ?? fileName;
    const next: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value)) {
      if (isUnsafeObjectKey(key)) {
        continue;
      }

      if (
        IMAGE_ASSET_KEYS.has(key) &&
        Object.prototype.hasOwnProperty.call(next, key)
      ) {
        continue;
      }

      if (key === "sourceImageAssets" && Array.isArray(item)) {
        next.sourceImageAssets = item.map((assetItem) =>
          dehydrateAssetRefObject(assetItem, deps.lookupManagedUrl)
        );
        continue;
      }

      if (IMAGE_ASSET_KEYS.has(key)) {
        next[key] = dehydrateAssetRefObject(item, deps.lookupManagedUrl);
        continue;
      }

      if (key === "sourceImages" && Array.isArray(item)) {
        const existingAssets = Array.isArray(value.sourceImageAssets)
          ? [...value.sourceImageAssets]
          : [];
        const nextValues: unknown[] = [];

        for (const [index, entry] of item.entries()) {
          if (typeof entry !== "string") {
            nextValues.push(entry);
            continue;
          }

          const existingIdb = parseIdbMediaUri(entry);
          if (existingIdb) {
            nextValues.push(entry);
            existingAssets[index] = makePersistedAssetRef(existingIdb.mediaId);
            continue;
          }

          const managed = deps.lookupManagedUrl(entry);
          if (managed) {
            nextValues.push(buildIdbMediaUri(managed.mediaId, "original"));
            existingAssets[index] = makePersistedAssetRef(managed.mediaId);
            continue;
          }

          if (isInlineImageUrl(entry)) {
            const existingRef = readCanvasImageAssetRef(existingAssets[index]);
            if (existingRef?.mediaAssetId) {
              nextValues.push(
                buildIdbMediaUri(existingRef.mediaAssetId, "original")
              );
              existingAssets[index] = makePersistedAssetRef(
                existingRef.mediaAssetId,
                existingRef
              );
              continue;
            }

            try {
              const archived = await archiveOnce(entry, currentFileName);
              nextValues.push(buildIdbMediaUri(archived.mediaAssetId, "original"));
              existingAssets[index] = makePersistedAssetRef(archived.mediaAssetId);
            } catch (err) {
              if (!entry.trim().toLowerCase().startsWith("blob:")) {
                throw err;
              }
            }
            continue;
          }

          nextValues.push(entry);
        }

        next.sourceImages = nextValues;
        if (existingAssets.some(Boolean)) {
          next.sourceImageAssets = existingAssets.map((assetItem) =>
            dehydrateAssetRefObject(assetItem, deps.lookupManagedUrl)
          );
        }
        continue;
      }

      if (typeof item === "string") {
        const existingIdb = parseIdbMediaUri(item);
        if (existingIdb) {
          next[key] = item;
          assignPersistedAssetForKey(next, key, existingIdb.mediaId);
          continue;
        }

        const managed = deps.lookupManagedUrl(item);
        if (managed) {
          next[key] = buildIdbMediaUri(managed.mediaId, managed.variant);
          assignPersistedAssetForKey(next, key, managed.mediaId);
          continue;
        }

        if (isInlineImageUrl(item)) {
          const siblingMediaId = resolveSiblingMediaId(
            value,
            key,
            deps.lookupManagedUrl
          );
          if (siblingMediaId) {
            next[key] = buildIdbMediaUri(siblingMediaId, "original");
            assignPersistedAssetForKey(next, key, siblingMediaId);
            continue;
          }

          try {
            const archived = await archiveOnce(item, currentFileName);
            next[key] = buildIdbMediaUri(archived.mediaAssetId, "original");
            assignPersistedAssetForKey(next, key, archived.mediaAssetId);
          } catch (err) {
            if (!item.trim().toLowerCase().startsWith("blob:")) {
              throw err;
            }
          }
          continue;
        }

        next[key] = item;
        continue;
      }

      next[key] = await transformValue(item, currentFileName);
    }

    return next;
  };

  const dehydratedNodes = [];
  for (const node of state.nodes) {
    dehydratedNodes.push({
      ...node,
      ...(node.data === undefined
        ? {}
        : {
            data: (await transformValue(node.data, null)) as Record<
              string,
              unknown
            >,
          }),
    });
  }

  const dehydratedEdges = [];
  for (const edge of state.edges) {
    dehydratedEdges.push({
      ...edge,
      ...(edge.data === undefined
        ? {}
        : {
            data: (await transformValue(edge.data, null)) as Record<
              string,
              unknown
            >,
          }),
    });
  }

  return {
    state: {
      ...state,
      nodes: dehydratedNodes,
      edges: dehydratedEdges,
    },
    archivedCount: pendingArchives.size,
    archivedLiveSources,
  };
}

function isRenderableHydratedUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !parseIdbMediaUri(value) &&
    isSafeCanvasImageUrl(value)
  );
}

function readHydratedAssetUrl(assetValue: unknown): string | null {
  if (!isRecord(assetValue)) {
    return null;
  }
  return isRenderableHydratedUrl(assetValue.imageUrl)
    ? assetValue.imageUrl.trim()
    : null;
}

/**
 * Reconciles hydrated `imageAsset` references back onto primary node fields
 * (`imageSrc`, `image`, `preview`, `images[*]`, `sourceImage`, `localImage`, `frozenOutput`)
 * so nodes always render their stored images across reloads, drafts, undo/redo, and paste,
 * and gracefully clear broken fields if an underlying media record was deleted.
 */
export function reconcileHydratedNodeData(
  nodeType: string | undefined,
  rawData: Record<string, unknown>
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...rawData };

  // Clean up unresolvable empty strings produced when a referenced media record was deleted
  for (const key of ["imageSrc", "image", "preview", "sourceImage", "localImage"]) {
    if (next[key] === "" || (typeof next[key] === "string" && parseIdbMediaUri(next[key]))) {
      delete next[key];
    }
  }
  if (
    next.frozenOutputKind === "image" &&
    (next.frozenOutput === "" ||
      (typeof next.frozenOutput === "string" && parseIdbMediaUri(next.frozenOutput)))
  ) {
    delete next.frozenOutput;
  }

  for (const assetKey of [
    "imageAsset",
    "sourceImageAsset",
    "localImageAsset",
    "frozenOutputAsset",
  ]) {
    const assetObj = next[assetKey];
    if (isRecord(assetObj) && !readHydratedAssetUrl(assetObj)) {
      next[assetKey] = null;
    }
  }

  if (Array.isArray(next.images)) {
    const reconciledStack = next.images
      .map((entry) => {
        if (!isRecord(entry)) {
          return null;
        }
        const item = { ...entry };
        const itemAssetUrl = readHydratedAssetUrl(item.imageAsset);
        if (!itemAssetUrl && isRecord(item.imageAsset)) {
          item.imageAsset = null;
        }
        if (!isRenderableHydratedUrl(item.imageSrc) && itemAssetUrl) {
          item.imageSrc = itemAssetUrl;
        }
        if (!isRenderableHydratedUrl(item.imageSrc)) {
          return null;
        }
        return item;
      })
      .filter((entry): entry is Record<string, unknown> => entry !== null);

    next.images = reconciledStack;
  }

  const stackPrimaryUrl =
    Array.isArray(next.images) &&
    next.images.length > 0 &&
    isRecord(next.images[0]) &&
    isRenderableHydratedUrl(next.images[0].imageSrc)
      ? next.images[0].imageSrc.trim()
      : null;

  const primaryAssetUrl = readHydratedAssetUrl(next.imageAsset) ?? stackPrimaryUrl;

  if (primaryAssetUrl) {
    if (nodeType === "imageAsset") {
      if (!isRenderableHydratedUrl(next.imageSrc)) {
        next.imageSrc = primaryAssetUrl;
      }
      if (!isRenderableHydratedUrl(next.image)) {
        next.image = primaryAssetUrl;
      }
      if (!isRenderableHydratedUrl(next.preview)) {
        next.preview = primaryAssetUrl;
      }
    } else if (
      nodeType === "imageFrame" ||
      nodeType === "image" ||
      nodeType === "imageEdit" ||
      nodeType === "imageUpscale" ||
      nodeType === "backgroundRemoval" ||
      nodeType === "imageTools"
    ) {
      if (!isRenderableHydratedUrl(next.image)) {
        next.image = primaryAssetUrl;
      }
      if (
        !isRenderableHydratedUrl(next.imageSrc) &&
        (nodeType === "imageFrame" || nodeType === "imageTools" || "imageSrc" in rawData)
      ) {
        next.imageSrc = primaryAssetUrl;
      }
      if (
        !isRenderableHydratedUrl(next.preview) &&
        (nodeType === "imageFrame" || "preview" in rawData)
      ) {
        next.preview = primaryAssetUrl;
      }
    } else if ("imageSrc" in rawData && !isRenderableHydratedUrl(next.imageSrc)) {
      next.imageSrc = primaryAssetUrl;
    }
  }

  const sourceAssetUrl = readHydratedAssetUrl(next.sourceImageAsset);
  if (sourceAssetUrl && !isRenderableHydratedUrl(next.sourceImage)) {
    next.sourceImage = sourceAssetUrl;
  }

  const localAssetUrl = readHydratedAssetUrl(next.localImageAsset);
  if (localAssetUrl && !isRenderableHydratedUrl(next.localImage)) {
    next.localImage = localAssetUrl;
  }

  const frozenAssetUrl = readHydratedAssetUrl(next.frozenOutputAsset);
  if (
    next.frozenOutputKind === "image" &&
    frozenAssetUrl &&
    !isRenderableHydratedUrl(next.frozenOutput)
  ) {
    next.frozenOutput = frozenAssetUrl;
  }

  if (Array.isArray(next.sourceImages)) {
    const sourceAssets = Array.isArray(next.sourceImageAssets)
      ? (next.sourceImageAssets as unknown[])
      : [];
    next.sourceImages = next.sourceImages
      .map((entry, index) => {
        if (isRenderableHydratedUrl(entry)) {
          return entry;
        }
        return readHydratedAssetUrl(sourceAssets[index]);
      })
      .filter((entry): entry is string => Boolean(entry));
  }

  return next;
}

/**
 * Hydrates every `idb://media/<id>[/thumb]` URI in a canvas state into a live
 * renderable browser `blob:` ObjectURL before ReactFlow mounts the nodes.
 */
export async function hydrateCanvasState(
  state: CanvasPersistedState,
  resolveIdbUri: (uri: string) => Promise<string>
): Promise<CanvasPersistedState> {
  const uriCache = new Map<string, Promise<string>>();

  const resolveCached = (uri: string) => {
    let pending = uriCache.get(uri);
    if (!pending) {
      pending = resolveIdbUri(uri);
      uriCache.set(uri, pending);
    }
    return pending;
  };

  const walk = async (value: unknown): Promise<unknown> => {
    if (typeof value === "string") {
      return parseIdbMediaUri(value) ? resolveCached(value) : value;
    }

    if (Array.isArray(value)) {
      return Promise.all(value.map((item) => walk(item)));
    }

    if (!isRecord(value)) {
      return value;
    }

    const entries = await Promise.all(
      Object.entries(value)
        .filter(([key]) => !isUnsafeObjectKey(key))
        .map(async ([key, item]) => [key, await walk(item)] as const)
    );
    const next: Record<string, unknown> = {};
    for (const [key, resolvedItem] of entries) {
      next[key] = resolvedItem;
    }

    // If an imageAsset has a mediaAssetId whose imageUrl wasn't hydrated yet, resolve it.
    if (typeof next.mediaAssetId === "string" && next.mediaAssetId.trim()) {
      const mediaId = next.mediaAssetId.trim();
      if (
        typeof next.imageUrl !== "string" ||
        !next.imageUrl.trim() ||
        parseIdbMediaUri(next.imageUrl)
      ) {
        next.imageUrl = await resolveCached(buildIdbMediaUri(mediaId, "original"));
      }
      if (
        typeof next.thumbnailUrl === "string" &&
        parseIdbMediaUri(next.thumbnailUrl)
      ) {
        next.thumbnailUrl = await resolveCached(buildIdbMediaUri(mediaId, "thumb"));
      }
    }

    return next;
  };

  const [hydratedNodes, hydratedEdges] = await Promise.all([
    Promise.all(
      state.nodes.map(async (node) => ({
        ...node,
        ...(node.data === undefined
          ? {}
          : {
              data: reconcileHydratedNodeData(
                node.type,
                (await walk(node.data)) as Record<string, unknown>
              ),
            }),
      }))
    ),
    Promise.all(
      state.edges.map(async (edge) => ({
        ...edge,
        ...(edge.data === undefined
          ? {}
          : {
              data: (await walk(edge.data)) as Record<string, unknown>,
            }),
      }))
    ),
  ]);

  return {
    ...state,
    nodes: hydratedNodes,
    edges: hydratedEdges,
  };
}

/**
 * Synchronously resolves any cached `idb://media/<id>` URIs using LocalBlobManager's
 * in-memory cache (used for 0ms same-tab node copy/paste), returning `hasUnresolved`
 * if an async IndexedDB pass is still needed (e.g. cross-tab paste).
 */
export function hydrateCanvasNodesFromCacheSync<
  T extends { type?: string; data?: Record<string, unknown> },
>(
  nodes: T[],
  getCachedUrl: (mediaId: string, variant: LocalMediaVariant) => string | null
): { nodes: T[]; hasUnresolved: boolean } {
  let hasUnresolved = false;

  const walkSync = (value: unknown): unknown => {
    if (typeof value === "string") {
      const parsed = parseIdbMediaUri(value);
      if (!parsed) {
        return value;
      }
      const cached = getCachedUrl(parsed.mediaId, parsed.variant);
      if (cached) {
        return cached;
      }
      hasUnresolved = true;
      return value;
    }

    if (Array.isArray(value)) {
      return value.map(walkSync);
    }

    if (!isRecord(value)) {
      return value;
    }

    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (isUnsafeObjectKey(key)) {
        continue;
      }
      next[key] = walkSync(item);
    }

    if (typeof next.mediaAssetId === "string" && next.mediaAssetId.trim()) {
      const mediaId = next.mediaAssetId.trim();
      if (typeof next.imageUrl !== "string" || parseIdbMediaUri(next.imageUrl)) {
        const cached = getCachedUrl(mediaId, "original");
        if (cached) {
          next.imageUrl = cached;
        } else {
          hasUnresolved = true;
        }
      }
      if (typeof next.thumbnailUrl === "string" && parseIdbMediaUri(next.thumbnailUrl)) {
        const cachedThumb = getCachedUrl(mediaId, "thumb");
        if (cachedThumb) {
          next.thumbnailUrl = cachedThumb;
        }
      }
    }

    return next;
  };

  const hydrated = nodes.map((node) => {
    if (!node.data) {
      return node;
    }
    const walked = walkSync(node.data) as Record<string, unknown>;
    return {
      ...node,
      data: hasUnresolved ? walked : reconcileHydratedNodeData(node.type, walked),
    };
  });

  return { nodes: hydrated, hasUnresolved };
}

/**
 * Collects all distinct local IndexedDB media IDs referenced anywhere in the state.
 */
export function collectReferencedMediaIds(value: unknown): string[] {
  const ids = new Set<string>();

  const visit = (item: unknown) => {
    if (typeof item === "string") {
      const parsed = parseIdbMediaUri(item);
      if (parsed) {
        ids.add(parsed.mediaId);
      }
      return;
    }

    if (Array.isArray(item)) {
      for (const child of item) {
        visit(child);
      }
      return;
    }

    if (!isRecord(item)) {
      return;
    }

    if (typeof item.mediaAssetId === "string" && item.mediaAssetId.trim()) {
      ids.add(item.mediaAssetId.trim());
    }

    for (const [key, child] of Object.entries(item)) {
      if (isUnsafeObjectKey(key)) {
        continue;
      }
      visit(child);
    }
  };

  visit(value);
  return Array.from(ids);
}

/**
 * Rewrites every referenced media ID (`idb://media/<old>` and `mediaAssetId: <old>`)
 * using `idMap` (used when importing a portable `.canvas.bundle.json`).
 */
export function remapMediaIdsInCanvasState(
  state: CanvasPersistedState,
  idMap: ReadonlyMap<string, string>
): CanvasPersistedState {
  if (idMap.size === 0) {
    return state;
  }

  const walk = (value: unknown): unknown => {
    if (typeof value === "string") {
      const parsed = parseIdbMediaUri(value);
      if (parsed) {
        const mapped = idMap.get(parsed.mediaId);
        return mapped ? buildIdbMediaUri(mapped, parsed.variant) : value;
      }
      return value;
    }

    if (Array.isArray(value)) {
      return value.map(walk);
    }

    if (!isRecord(value)) {
      return value;
    }

    const next: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (isUnsafeObjectKey(key)) {
        continue;
      }
      if (key === "mediaAssetId" && typeof child === "string") {
        const mapped = idMap.get(child.trim());
        next[key] = mapped ?? child;
        continue;
      }
      next[key] = walk(child);
    }

    return next;
  };

  return {
    ...state,
    nodes: state.nodes.map((node) => ({
      ...node,
      ...(node.data === undefined
        ? {}
        : {
            data: walk(node.data) as Record<string, unknown>,
          }),
    })),
    edges: state.edges.map((edge) => ({
      ...edge,
      ...(edge.data === undefined
        ? {}
        : {
            data: walk(edge.data) as Record<string, unknown>,
          }),
    })),
  };
}
