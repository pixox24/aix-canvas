import type { CanvasPortKind } from "@/lib/canvas-space/connection-rules";

export function getCanvasPortColorVar(
  kind: CanvasPortKind | null | undefined
) {
  switch (kind) {
    case "text":
      return "var(--canvas-port-text)";
    case "image":
      return "var(--canvas-port-image)";
    default:
      return "var(--canvas-port-fallback)";
  }
}
