import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { readCanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import { isSafeCanvasImageUrl } from "@/lib/canvas-space/image-persistence";
import { parseIdbMediaUri } from "@/lib/local-store/types";

export type CanvasImageStackItem = {
  id: string;
  imageSrc: string;
  label?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  persistentImageSrc?: string | null;
  isPendingPersistentImageSrc?: boolean | null;
  aspect?: number | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  bytes?: number | null;
  createdAt?: string | null;
};

type CanvasImageNodeLike = {
  id?: string;
  type?: string | null;
  data?: Record<string, unknown>;
};

const STACKABLE_IMAGE_NODE_TYPES = new Set(["imageAsset", "imageFrame"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

function readNullableString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function readFiniteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readPositiveInteger(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null;
}

function readPositiveNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function readRenderableAssetUrl(value: unknown) {
  const asset = readCanvasImageAssetRef(value);
  if (!asset?.imageUrl) {
    return null;
  }

  const trimmed = asset.imageUrl.trim();
  if (!trimmed || parseIdbMediaUri(trimmed) || !isSafeCanvasImageUrl(trimmed)) {
    return null;
  }

  return trimmed;
}

function readSafeImageCandidate(value: unknown) {
  const candidate = readString(value);
  if (!candidate || parseIdbMediaUri(candidate) || !isSafeCanvasImageUrl(candidate)) {
    return null;
  }
  return candidate;
}

function readImageSrc(data: Record<string, unknown>) {
  return (
    readSafeImageCandidate(data.imageSrc) ??
    readSafeImageCandidate(data.image) ??
    readSafeImageCandidate(data.preview) ??
    readSafeImageCandidate(data.sourceImage) ??
    readRenderableAssetUrl(data.imageAsset) ??
    null
  );
}

function normalizeStackItem(
  value: unknown,
  index: number
): CanvasImageStackItem | null {
  if (!isRecord(value)) {
    return null;
  }

  const imageSrc = readImageSrc(value);
  if (!imageSrc) {
    return null;
  }

  const item: CanvasImageStackItem = {
    id: readString(value.id) ?? `image-${index + 1}`,
    imageSrc,
    label: readNullableString(value.label),
    imageAsset: readCanvasImageAssetRef(value.imageAsset),
    persistentImageSrc: readNullableString(value.persistentImageSrc),
    isPendingPersistentImageSrc:
      value.isPendingPersistentImageSrc === true ? true : null,
    aspect: readFiniteNumber(value.aspect),
    mimeType: readNullableString(value.mimeType),
    bytes: readFiniteNumber(value.bytes),
    createdAt: readNullableString(value.createdAt),
  };

  const width = readPositiveInteger(value.width);
  const height = readPositiveInteger(value.height);
  if (width !== null) {
    item.width = width;
  }
  if (height !== null) {
    item.height = height;
  }

  return item;
}

export function createCanvasImageStackItem({
  id,
  imageSrc,
  label,
  imageAsset,
  persistentImageSrc,
  isPendingPersistentImageSrc,
  aspect,
  width,
  height,
  mimeType,
  bytes,
  createdAt,
}: {
  id: string;
  imageSrc: string;
  label?: string | null;
  imageAsset?: CanvasImageAssetRef | null;
  persistentImageSrc?: string | null;
  isPendingPersistentImageSrc?: boolean | null;
  aspect?: number | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  bytes?: number | null;
  createdAt?: string | null;
}): CanvasImageStackItem {
  const item: CanvasImageStackItem = {
    id,
    imageSrc,
    label: label ?? null,
    imageAsset: imageAsset ?? null,
    aspect: aspect ?? null,
    mimeType: mimeType ?? null,
    bytes: bytes ?? null,
    createdAt: createdAt ?? null,
  };

  if (persistentImageSrc != null) {
    item.persistentImageSrc = persistentImageSrc;
  }
  if (isPendingPersistentImageSrc === true) {
    item.isPendingPersistentImageSrc = true;
  }
  if (width != null) {
    item.width = Math.round(width);
  }
  if (height != null) {
    item.height = Math.round(height);
  }

  return item;
}

export function formatCanvasImageStackItemResolution(
  item: CanvasImageStackItem | null | undefined
) {
  if (!item?.width || !item?.height) {
    return null;
  }

  return `${item.width.toLocaleString()} × ${item.height.toLocaleString()} px`;
}

export function readCanvasImageStackItemAspect(
  item: CanvasImageStackItem | null | undefined
) {
  if (item?.aspect && Number.isFinite(item.aspect) && item.aspect > 0) {
    return item.aspect;
  }

  if (
    item?.width &&
    item.height &&
    Number.isFinite(item.width) &&
    Number.isFinite(item.height) &&
    item.width > 0 &&
    item.height > 0
  ) {
    return item.width / item.height;
  }

  return null;
}

export function getCanvasImageStackItems(
  data: Record<string, unknown> | null | undefined
): CanvasImageStackItem[] {
  if (!data) {
    return [];
  }

  if (Array.isArray(data.images)) {
    const items = data.images
      .map((item, index) => normalizeStackItem(item, index))
      .filter((item): item is CanvasImageStackItem => Boolean(item));

    if (items.length > 0) {
      const fallbackWidth = readPositiveInteger(data.imageWidth);
      const fallbackHeight = readPositiveInteger(data.imageHeight);
      if (
        (fallbackWidth !== null || fallbackHeight !== null) &&
        (items[0]?.width == null || items[0]?.height == null)
      ) {
        const primary = items[0];
        if (primary) {
          const patchedPrimary: CanvasImageStackItem = {
            ...primary,
          };
          if (primary.width == null && fallbackWidth !== null) {
            patchedPrimary.width = fallbackWidth;
          }
          if (primary.height == null && fallbackHeight !== null) {
            patchedPrimary.height = fallbackHeight;
          }
          items[0] = patchedPrimary;
        }
      }
      return items;
    }
  }

  const imageSrc = readImageSrc(data);
  if (!imageSrc) {
    return [];
  }

  const imageWidth = readPositiveInteger(data.imageWidth);
  const imageHeight = readPositiveInteger(data.imageHeight);
  const nodeWidth = readPositiveNumber(data.width);
  const nodeHeight = readPositiveNumber(data.height);
  const nodeAspect =
    nodeWidth !== null && nodeHeight !== null ? nodeWidth / nodeHeight : null;
  const imageAspect = readFiniteNumber(data.aspect);
  const hasNodeFitAspect =
    nodeAspect !== null &&
    imageAspect !== null &&
    Math.abs(nodeAspect - imageAspect) < 0.02;

  return [
    createCanvasImageStackItem({
      id: "image-1",
      imageSrc,
      label: readNullableString(data.label),
      imageAsset: readCanvasImageAssetRef(data.imageAsset),
      aspect: readFiniteNumber(data.aspect),
      width: imageWidth ?? (hasNodeFitAspect ? null : readPositiveInteger(data.width)),
      height: imageHeight ?? (hasNodeFitAspect ? null : readPositiveInteger(data.height)),
    }),
  ];
}

export function getCanvasImageStackOutputs(
  node: CanvasImageNodeLike | null | undefined
) {
  return getCanvasImageStackItems(node?.data).map((item) => item.imageSrc);
}

export function getPrimaryCanvasImageStackItem(
  data: Record<string, unknown> | null | undefined
) {
  return getCanvasImageStackItems(data)[0] ?? null;
}

export function setCanvasImageStackPrimaryItem(
  data: Record<string, unknown> | null | undefined,
  item: CanvasImageStackItem
) {
  const items = getCanvasImageStackItems(data);
  if (items.length === 0) {
    return buildCanvasImageStackPatch([item]);
  }

  return buildCanvasImageStackPatch([item, ...items.slice(1)]);
}

export function promoteCanvasImageStackItemToPrimary(
  items: readonly CanvasImageStackItem[],
  index: number
) {
  if (!Number.isInteger(index) || index <= 0 || index >= items.length) {
    return [...items];
  }

  const nextItems = [...items];
  const [primary] = nextItems.splice(index, 1);
  if (!primary) {
    return [...items];
  }

  return [primary, ...nextItems];
}

export function isStackableCanvasImageNodeType(
  nodeType: string | null | undefined
) {
  return Boolean(nodeType && STACKABLE_IMAGE_NODE_TYPES.has(nodeType));
}

export function isStackableCanvasImageNode(
  node: CanvasImageNodeLike | null | undefined
) {
  return isStackableCanvasImageNodeType(node?.type);
}

export function buildCanvasImageStackPatch(
  items: readonly CanvasImageStackItem[]
): Record<string, unknown> {
  const normalizedItems = items.filter((item) => item.imageSrc.trim());
  const primary = normalizedItems[0] ?? null;
  const primaryWidth = primary?.width ?? null;
  const primaryHeight = primary?.height ?? null;
  const primaryAspect = readCanvasImageStackItemAspect(primary);

  return {
    images: normalizedItems.map((item, index) => ({
      id: item.id || `image-${index + 1}`,
      imageSrc: item.imageSrc,
      label: item.label ?? null,
      imageAsset: item.imageAsset ?? null,
      ...(item.persistentImageSrc != null
        ? { persistentImageSrc: item.persistentImageSrc }
        : {}),
      ...(item.isPendingPersistentImageSrc === true
        ? { isPendingPersistentImageSrc: true }
        : {}),
      aspect: readCanvasImageStackItemAspect(item),
      mimeType: item.mimeType ?? null,
      bytes: item.bytes ?? null,
      createdAt: item.createdAt ?? null,
      ...(item.width != null ? { width: item.width } : {}),
      ...(item.height != null ? { height: item.height } : {}),
    })),
    imageSrc: primary?.imageSrc ?? null,
    image: primary?.imageSrc ?? null,
    preview: primary?.imageSrc ?? null,
    imageAsset: primary?.imageAsset ?? null,
    ...(primary?.persistentImageSrc != null
      ? { persistentImageSrc: primary.persistentImageSrc }
      : {}),
    ...(primary?.isPendingPersistentImageSrc === true
      ? { isPendingPersistentImageSrc: true }
      : {}),
    aspect: primaryAspect,
    ...(primaryWidth != null ? { imageWidth: primaryWidth } : {}),
    ...(primaryHeight != null ? { imageHeight: primaryHeight } : {}),
  };
}

export function appendCanvasImageStackItem(
  data: Record<string, unknown> | null | undefined,
  item: CanvasImageStackItem
) {
  return buildCanvasImageStackPatch([...getCanvasImageStackItems(data), item]);
}

export function mergeCanvasImageStackItems(
  targetData: Record<string, unknown> | null | undefined,
  sourceData: Record<string, unknown> | null | undefined
) {
  return buildCanvasImageStackPatch([
    ...getCanvasImageStackItems(targetData),
    ...getCanvasImageStackItems(sourceData),
  ]);
}

export function reorderCanvasImageStackItems(
  items: readonly CanvasImageStackItem[],
  fromIndex: number,
  insertionIndex: number
) {
  if (
    !Number.isInteger(fromIndex) ||
    fromIndex < 0 ||
    fromIndex >= items.length
  ) {
    return [...items];
  }

  const clampedInsertionIndex = Math.max(
    0,
    Math.min(
      items.length,
      Number.isInteger(insertionIndex) ? insertionIndex : fromIndex
    )
  );
  const nextItems = [...items];
  const [movedItem] = nextItems.splice(fromIndex, 1);
  if (!movedItem) {
    return [...items];
  }

  const adjustedInsertionIndex =
    fromIndex < clampedInsertionIndex
      ? clampedInsertionIndex - 1
      : clampedInsertionIndex;
  nextItems.splice(adjustedInsertionIndex, 0, movedItem);
  return nextItems;
}
