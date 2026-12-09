type CanvasNodeSize = {
  width: number;
  height: number;
};

type CanvasPoint = {
  x: number;
  y: number;
};

const DEFAULT_NODE_SIZE: CanvasNodeSize = { width: 400, height: 260 };

const CANVAS_NODE_SIZES: Record<string, CanvasNodeSize> = {
  imageAsset: { width: 400, height: 400 },
  image: { width: 600, height: 600 },
  imageEdit: { width: 600, height: 600 },
  imageTools: { width: 600, height: 600 },
  imageUpscale: { width: 500, height: 440 },
  backgroundRemoval: { width: 500, height: 420 },
  imageToPrompt: { width: 500, height: 460 },
  promptGenerator: { width: 400, height: 420 },
  text: { width: 400, height: 228 },
  stickyNote: { width: 320, height: 220 },
  imageFrame: { width: 280, height: 320 },
};

export function getCanvasNodeSize(type: string): CanvasNodeSize {
  return CANVAS_NODE_SIZES[type] ?? DEFAULT_NODE_SIZE;
}

export function getCanvasNodeAddScreenPoint({
  type,
  viewportWidth,
  viewportHeight,
  offset = 0,
}: {
  type: string;
  viewportWidth: number;
  viewportHeight: number;
  offset?: number;
}): CanvasPoint {
  const size = getCanvasNodeSize(type);

  return {
    x: viewportWidth / 2 - size.width / 2 + offset,
    y: viewportHeight / 2 - size.height / 2 + offset,
  };
}

export function getCanvasNodeCenter({
  type,
  position,
}: {
  type: string;
  position: CanvasPoint;
}): CanvasPoint {
  const size = getCanvasNodeSize(type);

  return {
    x: position.x + size.width / 2,
    y: position.y + size.height / 2,
  };
}

export function getCanvasNodePositionNextToAnchor({
  anchorPosition,
  anchorType,
  gap = 96,
}: {
  type: string;
  anchorPosition: CanvasPoint;
  anchorType: string;
  gap?: number;
}): CanvasPoint {
  const anchorSize = getCanvasNodeSize(anchorType);

  return {
    x: anchorPosition.x + anchorSize.width + gap,
    y: anchorPosition.y,
  };
}
