import type { ModelFieldOption } from "@/lib/model-field-options";
import type { MediaCapability } from "@/lib/media/types";

export type FrontendModelExecutionStrategy = "legacy_generate" | "media_job_async";

export type ModelCoverMediaType = "image" | "video";

export interface FrontendModelField {
  id: string;
  originalKey: string;
  label: string;
  fieldType: string;
  defaultValue: string | null;
  minValue: number | null;
  maxValue: number | null;
  visible: boolean;
  isAdvanced: boolean;
  isRecommended: boolean;
  placeholder: string | null;
  helpText: string | null;
  options: ModelFieldOption[];
  sortOrder: number;
}

export interface FrontendModelConfig {
  id: string;
  name: string;
  description: string | null;
  coverImage: string | null;
  coverMediaType: ModelCoverMediaType | null;
  iconType: string;
  iconValue: string | null;
  type: string;
  category: string;
  isFeatured: boolean;
  featuredRank: number | null;
  isNew: boolean;
  versionLabel: string;
  webAppId: number | null;
  executionStrategy: FrontendModelExecutionStrategy;
  executionCapability: MediaCapability | null;
  executionCapabilities?: MediaCapability[];
  fields: FrontendModelField[];
}

export function getPrimaryField(fields: FrontendModelField[]) {
  return (
    fields.find(
      (field) =>
        field.visible &&
        field.isRecommended &&
        (field.fieldType === "prompt" ||
          field.fieldType === "textarea" ||
          field.fieldType === "text")
    ) ??
    fields.find((field) => field.visible && field.fieldType === "prompt") ??
    fields.find(
      (field) =>
        field.visible &&
        (field.fieldType === "textarea" || field.fieldType === "text")
    ) ??
    fields.find((field) => field.visible)
  );
}
