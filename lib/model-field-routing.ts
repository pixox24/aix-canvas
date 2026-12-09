import type { FrontendModelField } from "./model-config";

export type SystemFieldKind = "ratio" | "resolution";
export type DimensionFieldKind = "width" | "height";

type RoutableField = Pick<
  FrontendModelField,
  "originalKey" | "label" | "fieldType" | "defaultValue" | "sortOrder"
>;
type ImageCountField = Pick<
  FrontendModelField,
  | "originalKey"
  | "label"
  | "fieldType"
  | "visible"
  | "options"
  | "minValue"
  | "maxValue"
>;

export function normalizeModelFieldLookupKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

// \u56fe\u7247\u6570\u91cf\u5b57\u6bb5\u7684\u5173\u952e\u5b57\u5339\u914d\u6a21\u5f0f\uff08\u524d\u7aef\u9009\u62e9\u5668\u4e0e\u751f\u6210\u53c2\u6570\u63a8\u65ad\u5171\u7528\uff09
export const IMAGE_COUNT_KEY_PATTERNS = [
  /^n$/,
  /图片数量/,
  /图像数量/,
  /生成数量/,
  /张数/,
  /numimages/,
  /imagecount/,
  /numberofimages/,
  /imagesperprompt/,
  /outputcount/,
  /outputs$/,
  /results$/,
  /generations$/,
  /variations$/,
  /samples$/,
  /batchsize/,
];

export function matchesImageCountKey(key: string) {
  const normalizedKey = normalizeModelFieldLookupKey(key);
  return IMAGE_COUNT_KEY_PATTERNS.some((pattern) => pattern.test(normalizedKey));
}

function matchesImageCountFieldIdentity(
  field: Pick<ImageCountField, "originalKey" | "label">
) {
  return matchesImageCountKey(field.originalKey) || matchesImageCountKey(field.label);
}

function isImageCountFieldCandidate(field: ImageCountField) {
  return (
    field.visible &&
    (field.fieldType === "number" ||
      field.fieldType === "slider" ||
      field.fieldType === "select" ||
      field.fieldType === "hidden") &&
    matchesImageCountFieldIdentity(field)
  );
}

// \u5728\u6a21\u578b\u5b57\u6bb5\u4e2d\u5b9a\u4f4d\u300c\u56fe\u7247\u6570\u91cf\u300d\u5b57\u6bb5\uff08\u7528\u4e8e\u8ba9\u7528\u6237\u624b\u52a8\u9009\u62e9\u5e76\u5199\u56de\uff09
export function getImageCountField<
  T extends ImageCountField,
>(fields: T[]): T | undefined {
  return fields.find(isImageCountFieldCandidate);
}

function normalizeImageCountOption(value: string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  const rounded = Math.round(parsed);
  return rounded >= 1 && rounded <= 4 ? rounded : null;
}

export function getImageCountOptions(field?: ImageCountField) {
  if (!field) {
    return [];
  }

  const fromOptions = Array.from(
    new Set(
      field.options
        .map((option) => normalizeImageCountOption(option.value))
        .filter((value): value is number => value !== null)
    )
  ).sort((left, right) => left - right);

  if (fromOptions.length > 0) {
    return fromOptions;
  }

  const min = field.minValue ?? 1;
  const max = field.maxValue ?? 4;
  const allowed: number[] = [];

  for (const option of [1, 2, 3, 4]) {
    if (option >= min && option <= max) {
      allowed.push(option);
    }
  }

  return allowed;
}

export function getSystemFieldKind(
  field: Pick<FrontendModelField, "originalKey" | "label">
): SystemFieldKind | null {
  const key = field.originalKey.toLowerCase();
  const label = field.label.toLowerCase();

  if (key.includes("aspect_ratio") || label.includes("aspect ratio")) {
    return "ratio";
  }

  if (key.includes("resolution") || label === "resolution") {
    return "resolution";
  }

  return null;
}

export function getDimensionFieldKind(
  field: Pick<FrontendModelField, "originalKey" | "label">
): DimensionFieldKind | null {
  const key = normalizeModelFieldLookupKey(field.originalKey);
  const label = normalizeModelFieldLookupKey(field.label);

  if (
    key.includes("width") ||
    label === "width" ||
    label === "\u5bbd" ||
    label === "\u5bbd\u5ea6"
  ) {
    return "width";
  }

  if (
    key.includes("height") ||
    label === "height" ||
    label === "\u9ad8" ||
    label === "\u9ad8\u5ea6"
  ) {
    return "height";
  }

  return null;
}

function readNumericDefault(value: string | null | undefined) {
  if (value === null || value === undefined || value.trim() === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isLikelyPrimitiveDimensionField(field: RoutableField) {
  const key = normalizeModelFieldLookupKey(field.originalKey);
  const numericDefault = readNumericDefault(field.defaultValue);

  return (
    key.endsWith("primitiveintvalue") &&
    (field.fieldType === "number" || field.fieldType === "hidden" || field.fieldType === "slider") &&
    numericDefault !== null &&
    numericDefault >= 256 &&
    numericDefault <= 8192 &&
    numericDefault % 8 === 0
  );
}

export function getDimensionFieldKindMap(fields: RoutableField[]) {
  const result = new Map<string, DimensionFieldKind>();

  for (const field of fields) {
    const dimensionKind = getDimensionFieldKind(field);
    if (dimensionKind) {
      result.set(field.originalKey, dimensionKind);
    }
  }

  if (
    [...result.values()].includes("width") &&
    [...result.values()].includes("height")
  ) {
    return result;
  }

  if (result.size > 0) {
    return result;
  }

  const primitiveCandidates = fields
    .filter(isLikelyPrimitiveDimensionField)
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder);

  if (primitiveCandidates.length === 2) {
    result.set(primitiveCandidates[0].originalKey, "width");
    result.set(primitiveCandidates[1].originalKey, "height");
  }

  return result;
}

export function isManagedSizeField(
  field: Pick<FrontendModelField, "originalKey" | "label">
) {
  const normalizedKey = normalizeModelFieldLookupKey(field.originalKey);
  const normalizedLabel = normalizeModelFieldLookupKey(field.label);

  return (
    normalizedKey === "size" ||
    normalizedLabel === "size" ||
    normalizedLabel === "imagesize" ||
    normalizedLabel === "outputsize"
  );
}

export function isSystemManagedSubmitField(
  field: RoutableField,
  dimensionFieldKinds: Map<string, DimensionFieldKind>
) {
  return (
    dimensionFieldKinds.has(field.originalKey) ||
    getSystemFieldKind(field) !== null ||
    isManagedSizeField(field)
  );
}

export function normalizeSystemFieldValueForProvider(
  field: Pick<FrontendModelField, "originalKey" | "label">,
  value: unknown,
  options?: {
    preserveResolutionCase?: boolean;
  }
) {
  if (getSystemFieldKind(field) !== "resolution" || typeof value !== "string") {
    return value;
  }

  const trimmedValue = value.trim();
  if (/^[124]k$/i.test(trimmedValue)) {
    if (options?.preserveResolutionCase) {
      return trimmedValue;
    }

    return trimmedValue.toLowerCase();
  }

  return value;
}
