import type { Node } from "@xyflow/react";
import {
  buildCanvasImageStackPatch,
  createCanvasImageStackItem,
} from "@/lib/canvas-space/image-stack";
import { CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH } from "@/lib/canvas-space/node-resize";

export const IMAGE_SPLIT_GRIDS = [2, 3, 4, 5, 6] as const;
const IMAGE_SPLIT_GENERATED_NODE_DISPLAY_GRID = 2;

export type ImageSplitGrid = (typeof IMAGE_SPLIT_GRIDS)[number];

export type ImageSplitRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ImageSplitSize = {
  width: number;
  height: number;
};

export type ImageSplitPoint = {
  x: number;
  y: number;
};

export type ImageSplitCell = {
  row: number;
  column: number;
  displayRect: ImageSplitRect;
};

export type ImageSplitGeneratedNodePosition = ImageSplitPoint & ImageSplitSize;

export type ImageSplitSliceResult = {
  row: number;
  column: number;
  dataUrl: string;
  width: number;
  height: number;
  mimeType: string;
  bytes: number | null;
};

export class ImageSplitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageSplitError";
  }
}

function calculateImageSplitAssetNodeOuterSize({
  width,
  height,
}: ImageSplitSize): ImageSplitSize {
  const frame = CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH * 2;
  return {
    width: Math.round(width + frame),
    height: Math.round(height + frame),
  };
}

export function normalizeImageSplitGrid(value: unknown): ImageSplitGrid {
  return IMAGE_SPLIT_GRIDS.includes(value as ImageSplitGrid)
    ? (value as ImageSplitGrid)
    : 2;
}

function assertPositiveDimensions(width: number, height: number) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new ImageSplitError("Invalid image split dimensions.");
  }
}

export function calculateObjectContainRect({
  containerWidth,
  containerHeight,
  imageWidth,
  imageHeight,
}: {
  containerWidth: number;
  containerHeight: number;
  imageWidth: number;
  imageHeight: number;
}): ImageSplitRect {
  assertPositiveDimensions(containerWidth, containerHeight);
  assertPositiveDimensions(imageWidth, imageHeight);

  const scale = Math.min(
    containerWidth / imageWidth,
    containerHeight / imageHeight
  );
  const width = imageWidth * scale;
  const height = imageHeight * scale;

  return {
    x: (containerWidth - width) / 2,
    y: (containerHeight - height) / 2,
    width,
    height,
  };
}

export function calculateImageSplitCells({
  grid,
  visibleRect,
}: {
  grid: ImageSplitGrid;
  visibleRect: ImageSplitRect;
}): ImageSplitCell[] {
  const normalizedGrid = normalizeImageSplitGrid(grid);
  assertPositiveDimensions(visibleRect.width, visibleRect.height);

  const cellWidth = visibleRect.width / normalizedGrid;
  const cellHeight = visibleRect.height / normalizedGrid;
  const cells: ImageSplitCell[] = [];

  for (let row = 0; row < normalizedGrid; row += 1) {
    for (let column = 0; column < normalizedGrid; column += 1) {
      cells.push({
        row,
        column,
        displayRect: {
          x: visibleRect.x + column * cellWidth,
          y: visibleRect.y + row * cellHeight,
          width: cellWidth,
          height: cellHeight,
        },
      });
    }
  }

  return cells;
}

export function mapImageSplitCellToSourceRect({
  cellDisplayRect,
  visibleRect,
  imageWidth,
  imageHeight,
}: {
  cellDisplayRect: ImageSplitRect;
  visibleRect: ImageSplitRect;
  imageWidth: number;
  imageHeight: number;
}): ImageSplitRect {
  assertPositiveDimensions(visibleRect.width, visibleRect.height);
  assertPositiveDimensions(imageWidth, imageHeight);

  const x = Math.round(
    ((cellDisplayRect.x - visibleRect.x) / visibleRect.width) * imageWidth
  );
  const y = Math.round(
    ((cellDisplayRect.y - visibleRect.y) / visibleRect.height) * imageHeight
  );
  const right = Math.round(
    ((cellDisplayRect.x + cellDisplayRect.width - visibleRect.x) /
      visibleRect.width) *
      imageWidth
  );
  const bottom = Math.round(
    ((cellDisplayRect.y + cellDisplayRect.height - visibleRect.y) /
      visibleRect.height) *
      imageHeight
  );

  return {
    x,
    y,
    width: right - x,
    height: bottom - y,
  };
}

export function calculateImageSplitGeneratedNodePositions({
  grid,
  sourceNodePosition,
  sourceNodeSize,
  visibleRect,
  groupGap = 96,
  cellGap = 16,
  attemptOffset = 0,
}: {
  grid: ImageSplitGrid;
  sourceNodePosition: ImageSplitPoint;
  sourceNodeSize: ImageSplitSize;
  visibleRect: ImageSplitRect;
  groupGap?: number;
  cellGap?: number;
  attemptOffset?: number;
}): ImageSplitGeneratedNodePosition[] {
  const normalizedGrid = normalizeImageSplitGrid(grid);
  const cells = calculateImageSplitCells({
    grid: normalizedGrid,
    visibleRect,
  });
  const displayCellWidth =
    visibleRect.width / IMAGE_SPLIT_GENERATED_NODE_DISPLAY_GRID;
  const displayCellHeight =
    visibleRect.height / IMAGE_SPLIT_GENERATED_NODE_DISPLAY_GRID;
  const groupX =
    sourceNodePosition.x + sourceNodeSize.width + groupGap + attemptOffset;
  const groupY = sourceNodePosition.y + visibleRect.y + attemptOffset;

  return cells.map((cell) => ({
    x: Math.round(groupX + cell.column * (displayCellWidth + cellGap)),
    y: Math.round(groupY + cell.row * (displayCellHeight + cellGap)),
    width: Math.round(displayCellWidth),
    height: Math.round(displayCellHeight),
  }));
}

export function createImageSplitNodeLabel(
  sourceLabel: string | null | undefined,
  row: number,
  column: number
) {
  const base = sourceLabel?.trim() ? sourceLabel.trim() : "Split";
  return `${base} ${row + 1}-${column + 1}`;
}

function estimateDataUrlBytes(dataUrl: string) {
  const commaIndex = dataUrl.indexOf(",");
  if (commaIndex < 0) {
    return null;
  }

  const payload = dataUrl.slice(commaIndex + 1);
  return Math.round((payload.length * 3) / 4);
}

export function readImageSplitMimeType(dataUrl: string) {
  const match = /^data:([^;]+);base64,/.exec(dataUrl);
  return match?.[1] ?? "image/png";
}

function loadImageElement(imageSrc: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new ImageSplitError("Could not load the image for splitting."));
    if (!imageSrc.startsWith("data:")) {
      image.crossOrigin = "anonymous";
    }
    image.src = imageSrc;
  });
}

export async function splitImageIntoDataUrls({
  imageSrc,
  grid,
  visibleRect,
  outputMimeType = "image/png",
}: {
  imageSrc: string;
  grid: ImageSplitGrid;
  visibleRect: ImageSplitRect;
  outputMimeType?: string;
}): Promise<ImageSplitSliceResult[]> {
  const image = await loadImageElement(imageSrc);
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  assertPositiveDimensions(imageWidth, imageHeight);

  const cells = calculateImageSplitCells({ grid, visibleRect });

  return cells.map((cell) => {
    const sourceRect = mapImageSplitCellToSourceRect({
      cellDisplayRect: cell.displayRect,
      visibleRect,
      imageWidth,
      imageHeight,
    });
    const canvas = document.createElement("canvas");
    canvas.width = sourceRect.width;
    canvas.height = sourceRect.height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new ImageSplitError("Could not create split nodes.");
    }

    try {
      context.drawImage(
        image,
        sourceRect.x,
        sourceRect.y,
        sourceRect.width,
        sourceRect.height,
        0,
        0,
        sourceRect.width,
        sourceRect.height
      );
      const dataUrl = canvas.toDataURL(outputMimeType);
      return {
        row: cell.row,
        column: cell.column,
        dataUrl,
        width: sourceRect.width,
        height: sourceRect.height,
        mimeType: readImageSplitMimeType(dataUrl),
        bytes: estimateDataUrlBytes(dataUrl),
      };
    } catch {
      throw new ImageSplitError(
        "This image cannot be split in the browser. Try an uploaded or same-origin image."
      );
    }
  });
}

export function buildImageSplitAssetNodes({
  sourceNodeId,
  sourceLabel,
  slices,
  positions,
  now = () => new Date(),
}: {
  sourceNodeId: string;
  sourceLabel?: string | null;
  slices: readonly ImageSplitSliceResult[];
  positions: readonly ImageSplitGeneratedNodePosition[];
  now?: () => Date;
}): Node[] {
  const createdAt = now().toISOString();
  const idSafeCreatedAt = createdAt.replace(/[^a-zA-Z0-9]/g, "");

  return slices.map((slice, index) => {
    const position = positions[index];
    if (!position) {
      throw new ImageSplitError("Could not create split nodes.");
    }

    const label = createImageSplitNodeLabel(
      sourceLabel,
      slice.row,
      slice.column
    );
    const item = createCanvasImageStackItem({
      id: `${sourceNodeId}-split-${idSafeCreatedAt}-${slice.row}-${slice.column}`,
      imageSrc: slice.dataUrl,
      label,
      aspect: slice.width / slice.height,
      width: slice.width,
      height: slice.height,
      mimeType: slice.mimeType,
      bytes: slice.bytes,
      createdAt,
    });
    const outerSize = calculateImageSplitAssetNodeOuterSize(position);

    return {
      id: `${sourceNodeId}-split-node-${idSafeCreatedAt}-${slice.row}-${slice.column}`,
      type: "imageAsset",
      position: { x: position.x, y: position.y },
      selected: index === 0,
      data: {
        type: "imageAsset",
        label,
        width: outerSize.width,
        height: outerSize.height,
        sizeMode: "manual",
        ...buildCanvasImageStackPatch([item]),
      },
    };
  });
}
