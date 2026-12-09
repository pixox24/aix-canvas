export type CanvasImageAssetRef = {
  generationId?: string | null;
  mediaAssetId?: string | null;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  resolvedAt?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readOptionalString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

export function readCanvasImageAssetRef(value: unknown): CanvasImageAssetRef | null {
  if (!isRecord(value)) {
    return null;
  }

  const generationId = readOptionalString(value.generationId);
  const mediaAssetId = readOptionalString(value.mediaAssetId);
  if (!generationId && !mediaAssetId) {
    return null;
  }

  return {
    generationId,
    mediaAssetId,
    imageUrl: readOptionalString(value.imageUrl),
    thumbnailUrl: readOptionalString(value.thumbnailUrl),
    resolvedAt: readOptionalString(value.resolvedAt),
  };
}

export function createCanvasImageAssetRef(input: {
  generationId?: string | null;
  mediaAssetId?: string | null;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  now?: () => Date;
}): CanvasImageAssetRef | null {
  const generationId = readOptionalString(input.generationId);
  const mediaAssetId = readOptionalString(input.mediaAssetId);
  if (!generationId && !mediaAssetId) {
    return null;
  }

  return {
    generationId,
    mediaAssetId,
    imageUrl: readOptionalString(input.imageUrl),
    thumbnailUrl: readOptionalString(input.thumbnailUrl),
    resolvedAt: (input.now ?? (() => new Date()))().toISOString(),
  };
}

export function getCanvasImageAssetRefKey(
  value: CanvasImageAssetRef | null | undefined
) {
  if (value?.generationId) {
    return `generation:${value.generationId}`;
  }

  if (value?.mediaAssetId) {
    return `media:${value.mediaAssetId}`;
  }

  return null;
}

export function resolveCanvasImageSourceRef(input: {
  imageAsset?: unknown;
  imageUrl?: unknown;
}) {
  const imageAsset = readCanvasImageAssetRef(input.imageAsset);
  const assetImageUrl = readOptionalString(imageAsset?.imageUrl);

  if (imageAsset && assetImageUrl) {
    return {
      imageUrl: assetImageUrl,
      imageAsset,
    };
  }

  const legacyImageUrl = readOptionalString(input.imageUrl);
  if (legacyImageUrl) {
    return {
      imageUrl: legacyImageUrl,
      imageAsset: null,
    };
  }

  return null;
}
