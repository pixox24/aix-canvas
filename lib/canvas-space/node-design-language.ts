export const CANVAS_NODE_TEMPLATE_IDS = [
  "media-generator",
  "media-edit",
  "media-transform",
  "media-tool",
  "text-generator",
  "text-input",
  "media-asset",
  "reverse-media",
] as const;

export type CanvasNodeTemplateId = (typeof CANVAS_NODE_TEMPLATE_IDS)[number];

export const CANVAS_NODE_STATUS_POLICY = {
  nodeStatusIncludes: ["failed", "partial_success"],
  disabledReasonPlacement: "control",
} as const;

export const CANVAS_NODE_PORT_POLICY = {
  requireRuntimeSemanticMatch: true,
  requireCanvasPortHandle: true,
} as const;
