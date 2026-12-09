import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function readProjectFile(...segments: string[]) {
  return readFileSync(join(process.cwd(), ...segments), "utf8");
}

function readProjectFileIfExists(...segments: string[]) {
  const filePath = join(process.cwd(), ...segments);
  return existsSync(filePath) ? readFileSync(filePath, "utf8") : "";
}

export function readImageGeneratorImplementationSource() {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-generator",
      "ImageGeneratorNode.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-generator",
      "ImageGeneratorControls.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-generator",
      "ImageGeneratorPreview.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-generator",
      "ImageGeneratorToolbar.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-generator",
      "useImageGeneratorResolvedInputs.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-generator",
      "useImageGeneratorRunner.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "node-runtime",
      "NodeRunStatus.tsx"
    ),
  ].join("\n");
}

export function readImageEditImplementationSource() {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "ImageEditNode.tsx"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "image-edit",
      "ImageEditToolbar.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-edit",
      "ImageEditPreview.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-edit",
      "ImageEditControls.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-edit",
      "useImageEditOptions.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-edit",
      "useImageEditResolvedInputs.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-edit",
      "useImageEditRunner.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "node-runtime",
      "NodeRunStatus.tsx"
    ),
  ].join("\n");
}

export function readPromptGeneratorImplementationSource() {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "PromptGeneratorNode.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "prompt-generator",
      "usePromptGeneratorResolvedInputs.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "prompt-generator",
      "usePromptGeneratorRunner.ts"
    ),
  ].join("\n");
}

export function readImageToPromptImplementationSource() {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "ImageToPromptNode.tsx"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-to-prompt",
      "useImageToPromptResolvedInputs.ts"
    ),
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "image-to-prompt",
      "useImageToPromptRunner.ts"
    ),
  ].join("\n");
}

export function readTextNodeImplementationSource() {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "TextNode.tsx"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "text",
      "useTextNodeResolvedInputs.ts"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "text",
      "useTextNodeRunner.ts"
    ),
  ].join("\n");
}

export function readMediaTransformImplementationSource(fileName: string) {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      fileName
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "media-transform",
      "useMediaTransformNodeState.ts"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "media-transform",
      "useMediaTransformResolvedImage.ts"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "media-transform",
      "useMediaTransformRunner.ts"
    ),
  ].join("\n");
}

export function readImageToolsImplementationSource() {
  return [
    readProjectFile(
      "components",
      "canvas-space",
      "nodes",
      "ImageToolsNode.tsx"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "image-tools",
      "image-tools-node-helpers.ts"
    ),
    readProjectFileIfExists(
      "components",
      "canvas-space",
      "nodes",
      "image-tools",
      "ImageToolsDropdownMenu.tsx"
    ),
  ].join("\n");
}

export function readCanvasAreaImplementationSource() {
  const areaDir = join(process.cwd(), "components", "canvas-space", "canvas-area");
  const subModules = existsSync(areaDir)
    ? readdirSync(areaDir)
        .filter((name) => name.endsWith(".ts") || name.endsWith(".tsx"))
        .sort()
        .map((name) => readFileSync(join(areaDir, name), "utf8"))
    : [];

  return [
    readProjectFile("components", "canvas-space", "CanvasArea.tsx"),
    ...subModules,
  ].join("\n");
}

export function readCanvasNodeImplementationSource(fileName: string) {
  if (fileName === "ImageNode.tsx") {
    return readImageGeneratorImplementationSource();
  }

  if (fileName === "ImageEditNode.tsx") {
    return readImageEditImplementationSource();
  }

  if (fileName === "PromptGeneratorNode.tsx") {
    return readPromptGeneratorImplementationSource();
  }

  if (fileName === "ImageToPromptNode.tsx") {
    return readImageToPromptImplementationSource();
  }

  if (fileName === "TextNode.tsx") {
    return readTextNodeImplementationSource();
  }

  if (fileName === "ImageToolsNode.tsx") {
    return readImageToolsImplementationSource();
  }

  if (
    fileName === "ImageUpscaleNode.tsx" ||
    fileName === "BackgroundRemovalNode.tsx"
  ) {
    return readMediaTransformImplementationSource(fileName);
  }

  return readProjectFile("components", "canvas-space", "nodes", fileName);
}
