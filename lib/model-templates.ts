export const MODEL_TEMPLATE_TYPES = [
  "text_to_image",
  "image_to_image",
  "background_removal",
  "image_upscale",
] as const;

export type ModelTemplateType = (typeof MODEL_TEMPLATE_TYPES)[number];

export type TemplateRequiredFieldKind = "prompt" | "image" | "model" | "scale";

export interface ModelTemplateOption {
  value: ModelTemplateType;
  label: string;
  description: string;
  requiredFields: TemplateRequiredFieldKind[];
  requiresPrimaryPrompt: boolean;
  output: {
    type: "image";
    transparent?: boolean;
  };
}

export const MODEL_TEMPLATE_OPTIONS: ModelTemplateOption[] = [
  {
    value: "text_to_image",
    label: "文生图",
    description: "通过文本提示词生成图片。",
    requiredFields: ["prompt", "model"],
    requiresPrimaryPrompt: true,
    output: { type: "image" },
  },
  {
    value: "image_to_image",
    label: "图生图",
    description: "基于输入图片和提示词生成或改写图片。",
    requiredFields: ["image", "prompt", "model"],
    requiresPrimaryPrompt: true,
    output: { type: "image" },
  },
  {
    value: "background_removal",
    label: "抠图",
    description: "上传图片后移除背景，输出透明图片。",
    requiredFields: ["image", "model"],
    requiresPrimaryPrompt: false,
    output: { type: "image", transparent: true },
  },
  {
    value: "image_upscale",
    label: "图片放大",
    description: "上传图片后按指定倍率放大或增强。",
    requiredFields: ["image", "model", "scale"],
    requiresPrimaryPrompt: false,
    output: { type: "image" },
  },
];

const TEMPLATE_BY_TYPE = new Map(
  MODEL_TEMPLATE_OPTIONS.map((template) => [template.value, template])
);

export function isFirstVersionModelTemplateType(
  value: string
): value is ModelTemplateType {
  return MODEL_TEMPLATE_TYPES.includes(value as ModelTemplateType);
}

export function getModelTemplate(value: string): ModelTemplateOption | null {
  return isFirstVersionModelTemplateType(value)
    ? TEMPLATE_BY_TYPE.get(value) ?? null
    : null;
}

export function modelTemplateRequiresPrimaryPrompt(value: string) {
  return getModelTemplate(value)?.requiresPrimaryPrompt ?? true;
}
