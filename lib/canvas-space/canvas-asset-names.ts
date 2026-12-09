export const CANVAS_ASSET_NAME_MAX_LENGTH = 80;

const COPY_SUFFIX = " 副本";

export function normalizeCanvasAssetName(value: unknown) {
  return typeof value === "string"
    ? value.trim().slice(0, CANVAS_ASSET_NAME_MAX_LENGTH)
    : "";
}

function appendSuffixWithinLimit(name: string, suffix: string) {
  const maxBaseLength = Math.max(1, CANVAS_ASSET_NAME_MAX_LENGTH - suffix.length);
  return `${name.slice(0, maxBaseLength).trim()}${suffix}`;
}

export function buildCanvasAssetCopyName(
  sourceName: string,
  existingNames: Iterable<string>
) {
  const baseName = normalizeCanvasAssetName(sourceName) || "Untitled canvas";
  const existingNameSet = new Set(
    Array.from(existingNames)
      .map((name) => normalizeCanvasAssetName(name))
      .filter(Boolean)
  );

  const firstCandidate = appendSuffixWithinLimit(baseName, COPY_SUFFIX);
  if (!existingNameSet.has(firstCandidate)) {
    return firstCandidate;
  }

  for (let index = 2; index < 1000; index += 1) {
    const suffix = `${COPY_SUFFIX} ${index}`;
    const candidate = appendSuffixWithinLimit(baseName, suffix);
    if (!existingNameSet.has(candidate)) {
      return candidate;
    }
  }

  return appendSuffixWithinLimit(baseName, `${COPY_SUFFIX} ${Date.now()}`);
}
