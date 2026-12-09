export interface ModelFieldOption {
  label: string;
  value: string;
}

function normalizeOptionText(value: string) {
  return value.trim();
}

export function normalizeModelFieldOption(value: unknown): ModelFieldOption | null {
  if (typeof value === "string") {
    const normalized = normalizeOptionText(value);
    return normalized ? { label: normalized, value: normalized } : null;
  }

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const optionValue =
    typeof record.value === "string" ? normalizeOptionText(record.value) : "";
  const optionLabel =
    typeof record.label === "string" ? normalizeOptionText(record.label) : "";

  if (!optionValue && !optionLabel) {
    return null;
  }

  return {
    label: optionLabel || optionValue,
    value: optionValue || optionLabel,
  };
}

export function normalizeModelFieldOptions(value: unknown): ModelFieldOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seenValues = new Set<string>();
  const options: ModelFieldOption[] = [];

  for (const item of value) {
    const option = normalizeModelFieldOption(item);
    if (!option || seenValues.has(option.value)) {
      continue;
    }

    seenValues.add(option.value);
    options.push(option);
  }

  return options;
}

export function parseModelFieldOptionsJson(optionsJson: string | null): ModelFieldOption[] {
  if (!optionsJson) {
    return [];
  }

  try {
    return normalizeModelFieldOptions(JSON.parse(optionsJson));
  } catch {
    return [];
  }
}

export function serializeModelFieldOptions(options: ModelFieldOption[]) {
  const normalizedOptions = normalizeModelFieldOptions(options);
  return normalizedOptions.length ? JSON.stringify(normalizedOptions) : null;
}

export function formatModelFieldOptionsInput(options: ModelFieldOption[]) {
  return normalizeModelFieldOptions(options)
    .map((option) =>
      option.label === option.value ? option.value : `${option.label}=${option.value}`
    )
    .join(", ");
}

export function parseModelFieldOptionsInput(value: string): ModelFieldOption[] {
  return normalizeModelFieldOptions(
    value
      .split(",")
      .map((item) => {
        const normalized = item.trim();
        if (!normalized) {
          return null;
        }

        const separatorIndex = normalized.indexOf("=");
        if (separatorIndex === -1) {
          return normalized;
        }

        return {
          label: normalized.slice(0, separatorIndex).trim(),
          value: normalized.slice(separatorIndex + 1).trim(),
        };
      })
      .filter(Boolean)
  );
}

export function getModelFieldOptionLabel(
  options: ModelFieldOption[],
  value: string
) {
  return (
    normalizeModelFieldOptions(options).find((option) => option.value === value)
      ?.label ?? value
  );
}
