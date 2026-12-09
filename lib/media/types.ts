export const MEDIA_CAPABILITIES = [
  "image_generate",
  "image_edit",
  "video_generate",
] as const;

export type MediaCapability = (typeof MEDIA_CAPABILITIES)[number];
