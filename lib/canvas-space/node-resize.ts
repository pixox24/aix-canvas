export type CanvasNodeSize = {
  width: number;
  height: number;
};

export type CanvasResizeCorner = 
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

const DEFAULT_IMAGE_FIT_TARGET_LONG_SIDE = 400;
const MIN_INTRINSIC_IMAGE_EDGE = 1;
export const CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH = 2;

export const CANVAS_UPLOADED_IMAGE_FIT_MIN_SIZE = { width: 280, height: 220 };
export const CANVAS_UPLOADED_IMAGE_FIT_MAX_SIZE = { width: 560, height: 520 };
export const CANVAS_IMAGE_FRAME_FIT_MIN_SIZE = { width: 220, height: 180 };
export const CANVAS_IMAGE_FRAME_FIT_MAX_SIZE = { width: 560, height: 520 };
export const CANVAS_INTRINSIC_IMAGE_MIN_SIZE = {
  width: MIN_INTRINSIC_IMAGE_EDGE,
  height: MIN_INTRINSIC_IMAGE_EDGE,
};

function readPositiveNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

export function readCanvasNodeSize(
  input: { width?: number | null; height?: number | null },
  fallback: CanvasNodeSize
): CanvasNodeSize {
  return {
    width: readPositiveNumber(input.width) ?? fallback.width,
    height: readPositiveNumber(input.height) ?? fallback.height,
  };
}

export function clampCanvasNodeSize(
  input: { width?: number | null; height?: number | null },
  fallback: CanvasNodeSize,
  minSize: CanvasNodeSize
): CanvasNodeSize {
  const size = readCanvasNodeSize(input, fallback);

  return {
    width: Math.max(minSize.width, size.width),
    height: Math.max(minSize.height, size.height),
  };
}

export function calculateCanvasNodeProportionalSize({
  currentSize,
  nextAspect,
  minSize,
  maxSize,
}: {
  currentSize: CanvasNodeSize;
  nextAspect: number;
  minSize: CanvasNodeSize;
  maxSize: CanvasNodeSize;
}) {
  if (!Number.isFinite(nextAspect) || nextAspect <= 0) {
    return currentSize;
  }

  const width = Math.max(
    minSize.width,
    Math.min(maxSize.width, currentSize.width)
  );
  const height = Math.round(width / nextAspect);
  if (height >= minSize.height && height <= maxSize.height) {
    return {
      width,
      height,
    };
  }

  const heightBound = height < minSize.height ? minSize.height : maxSize.height;
  const widthBound = Math.round(heightBound * nextAspect);
  if (widthBound >= minSize.width && widthBound <= maxSize.width) {
    return {
      width: widthBound,
      height: heightBound,
    };
  }

  const clampedWidth = Math.max(minSize.width, Math.min(maxSize.width, widthBound));
  return {
    width: clampedWidth,
    height: Math.max(
      minSize.height,
      Math.min(maxSize.height, Math.round(clampedWidth / nextAspect))
    ),
  };
}

export function calculateCanvasImageAssetNodeProportionalSize({
  currentSize,
  nextAspect,
  minSize,
  maxSize,
  borderWidth = CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH,
}: {
  currentSize: CanvasNodeSize;
  nextAspect: number;
  minSize: CanvasNodeSize;
  maxSize: CanvasNodeSize;
  borderWidth?: number;
}) {
  if (!Number.isFinite(nextAspect) || nextAspect <= 0) {
    return currentSize;
  }

  const currentOuterSize = {
    width: Math.max(
      minSize.width,
      Math.min(maxSize.width, Math.round(currentSize.width))
    ),
    height: Math.max(
      minSize.height,
      Math.min(maxSize.height, Math.round(currentSize.height))
    ),
  };

  if (
    isCanvasImageAssetNodeSizeAlignedToAspect({
      size: currentOuterSize,
      aspect: nextAspect,
      borderWidth,
    })
  ) {
    return currentOuterSize;
  }

  const horizontalFrame = Math.max(0, borderWidth * 2);
  const verticalFrame = Math.max(0, borderWidth * 2);
  const innerCurrentSize = {
    width: Math.max(MIN_INTRINSIC_IMAGE_EDGE, currentSize.width - horizontalFrame),
    height: Math.max(
      MIN_INTRINSIC_IMAGE_EDGE,
      currentSize.height - verticalFrame
    ),
  };
  const innerMinSize = {
    width: Math.max(MIN_INTRINSIC_IMAGE_EDGE, minSize.width - horizontalFrame),
    height: Math.max(MIN_INTRINSIC_IMAGE_EDGE, minSize.height - verticalFrame),
  };
  const innerMaxSize = {
    width: Math.max(MIN_INTRINSIC_IMAGE_EDGE, maxSize.width - horizontalFrame),
    height: Math.max(MIN_INTRINSIC_IMAGE_EDGE, maxSize.height - verticalFrame),
  };
  let bestCandidate: CanvasNodeSize | null = null;
  let bestScore: [number, number, number] | null = null;

  for (let innerHeight = innerMinSize.height; innerHeight <= innerMaxSize.height; innerHeight += 1) {
    const innerWidth = Math.round(innerHeight * nextAspect);
    if (innerWidth < innerMinSize.width || innerWidth > innerMaxSize.width) {
      continue;
    }

    const candidate = {
      width: innerWidth + horizontalFrame,
      height: innerHeight + verticalFrame,
    };
    const aspectError = Math.abs(innerWidth / innerHeight - nextAspect);
    const distance =
      Math.abs(candidate.width - currentSize.width) +
      Math.abs(candidate.height - currentSize.height);
    const dominantAxisDistance =
      nextAspect >= 1
        ? Math.abs(candidate.width - currentSize.width)
        : Math.abs(candidate.height - currentSize.height);
    const score: [number, number, number] = [
      aspectError,
      distance,
      dominantAxisDistance,
    ];

    if (
      bestScore === null ||
      score[0] < bestScore[0] ||
      (score[0] === bestScore[0] && score[1] < bestScore[1]) ||
      (score[0] === bestScore[0] &&
        score[1] === bestScore[1] &&
        score[2] < bestScore[2])
    ) {
      bestCandidate = candidate;
      bestScore = score;
    }
  }

  if (bestCandidate) {
    return bestCandidate;
  }

  const innerNextSize = calculateCanvasNodeProportionalSize({
    currentSize: innerCurrentSize,
    nextAspect,
    minSize: innerMinSize,
    maxSize: innerMaxSize,
  });

  return {
    width: Math.min(maxSize.width, innerNextSize.width + horizontalFrame),
    height: Math.min(maxSize.height, innerNextSize.height + verticalFrame),
  };
}

export function calculateCanvasImageAssetNodeLiveProportionalSize({
  currentSize,
  nextAspect,
  minSize,
  maxSize,
  borderWidth = CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH,
}: {
  currentSize: CanvasNodeSize;
  nextAspect: number;
  minSize: CanvasNodeSize;
  maxSize: CanvasNodeSize;
  borderWidth?: number;
}) {
  if (!Number.isFinite(nextAspect) || nextAspect <= 0) {
    return currentSize;
  }

  const horizontalFrame = Math.max(0, borderWidth * 2);
  const verticalFrame = Math.max(0, borderWidth * 2);
  const outerWidth = Math.max(
    minSize.width,
    Math.min(maxSize.width, Math.round(currentSize.width))
  );
  const outerHeight = Math.max(
    minSize.height,
    Math.min(maxSize.height, Math.round(currentSize.height))
  );
  const innerMinWidth = Math.max(MIN_INTRINSIC_IMAGE_EDGE, minSize.width - horizontalFrame);
  const innerMinHeight = Math.max(
    MIN_INTRINSIC_IMAGE_EDGE,
    minSize.height - verticalFrame
  );
  const innerMaxWidth = Math.max(MIN_INTRINSIC_IMAGE_EDGE, maxSize.width - horizontalFrame);
  const innerMaxHeight = Math.max(
    MIN_INTRINSIC_IMAGE_EDGE,
    maxSize.height - verticalFrame
  );

  if (nextAspect >= 1) {
    const innerWidth = Math.max(
      innerMinWidth,
      Math.min(innerMaxWidth, outerWidth - horizontalFrame)
    );
    const projectedInnerHeight = Math.floor(innerWidth / nextAspect);
    if (projectedInnerHeight >= innerMinHeight && projectedInnerHeight <= innerMaxHeight) {
      return {
        width: innerWidth + horizontalFrame,
        height: projectedInnerHeight + verticalFrame,
      };
    }

    const boundedInnerHeight = Math.max(
      innerMinHeight,
      Math.min(innerMaxHeight, projectedInnerHeight)
    );
    const boundedInnerWidth = Math.max(
      innerMinWidth,
      Math.min(innerMaxWidth, Math.round(boundedInnerHeight * nextAspect))
    );
    return {
      width: boundedInnerWidth + horizontalFrame,
      height: boundedInnerHeight + verticalFrame,
    };
  }

  const innerHeight = Math.max(
    innerMinHeight,
    Math.min(innerMaxHeight, outerHeight - verticalFrame)
  );
  const projectedInnerWidth = Math.floor(innerHeight * nextAspect);
  if (projectedInnerWidth >= innerMinWidth && projectedInnerWidth <= innerMaxWidth) {
    return {
      width: projectedInnerWidth + horizontalFrame,
      height: innerHeight + verticalFrame,
    };
  }

  const boundedInnerWidth = Math.max(
    innerMinWidth,
    Math.min(innerMaxWidth, projectedInnerWidth)
  );
  const boundedInnerHeight = Math.max(
    innerMinHeight,
    Math.min(innerMaxHeight, Math.round(boundedInnerWidth / nextAspect))
  );
  return {
    width: boundedInnerWidth + horizontalFrame,
    height: boundedInnerHeight + verticalFrame,
  };
}

export function fitCanvasImageNodeToAspect({
  aspect,
  baseSize,
  minSize,
  maxSize,
}: {
  aspect: number | null | undefined;
  baseSize: CanvasNodeSize;
  minSize: CanvasNodeSize;
  maxSize: CanvasNodeSize;
}) {
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) {
    return baseSize;
  }

  return calculateCanvasNodeProportionalSize({
    currentSize: baseSize,
    nextAspect: aspect,
    minSize,
    maxSize,
  });
}

export function fitCanvasImageAssetNodeToAspect({
  aspect,
  baseSize,
  minSize,
  maxSize,
  borderWidth = CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH,
}: {
  aspect: number | null | undefined;
  baseSize: CanvasNodeSize;
  minSize: CanvasNodeSize;
  maxSize: CanvasNodeSize;
  borderWidth?: number;
}) {
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) {
    return baseSize;
  }

  return calculateCanvasImageAssetNodeProportionalSize({
    currentSize: baseSize,
    nextAspect: aspect,
    minSize,
    maxSize,
    borderWidth,
  });
}

export function isCanvasNodeSizeAlignedToAspect({
  size,
  aspect,
  tolerance = 0.02,
}: {
  size: { width?: number | null; height?: number | null };
  aspect: number | null | undefined;
  tolerance?: number;
}) {
  const width = readPositiveNumber(size.width);
  const height = readPositiveNumber(size.height);

  if (
    width === null ||
    height === null ||
    typeof aspect !== "number" ||
    !Number.isFinite(aspect) ||
    aspect <= 0
  ) {
    return false;
  }

  return Math.abs(width / height - aspect) <= tolerance;
}

export function isCanvasImageAssetNodeSizeAlignedToAspect({
  size,
  aspect,
  tolerance = 0.02,
  borderWidth = CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH,
}: {
  size: { width?: number | null; height?: number | null };
  aspect: number | null | undefined;
  tolerance?: number;
  borderWidth?: number;
}) {
  const width = readPositiveNumber(size.width);
  const height = readPositiveNumber(size.height);

  if (
    width === null ||
    height === null ||
    typeof aspect !== "number" ||
    !Number.isFinite(aspect) ||
    aspect <= 0
  ) {
    return false;
  }

  const horizontalFrame = Math.max(0, borderWidth * 2);
  const verticalFrame = Math.max(0, borderWidth * 2);
  const innerWidth = Math.max(MIN_INTRINSIC_IMAGE_EDGE, width - horizontalFrame);
  const innerHeight = Math.max(
    MIN_INTRINSIC_IMAGE_EDGE,
    height - verticalFrame
  );

  return Math.abs(innerWidth / innerHeight - aspect) <= tolerance;
}

export function shouldAutoFitCanvasImageNodeSize(input: {
  width?: number | null;
  height?: number | null;
  sizeMode?: unknown;
}) {
  if (input.sizeMode === "auto") {
    return true;
  }
  if (input.sizeMode === "manual") {
    return false;
  }

  return (
    readPositiveNumber(input.width) === null &&
    readPositiveNumber(input.height) === null
  );
}

export function readCanvasImageAspectFromDimensions(input: {
  width?: number | null;
  height?: number | null;
}) {
  const width = readPositiveNumber(input.width);
  const height = readPositiveNumber(input.height);

  return width !== null && height !== null ? width / height : null;
}

export function buildCanvasImageFitNodeSize({
  aspect,
  minSize,
  maxSize,
  targetLongSide = DEFAULT_IMAGE_FIT_TARGET_LONG_SIDE,
}: {
  aspect: number | null | undefined;
  minSize: CanvasNodeSize;
  maxSize: CanvasNodeSize;
  targetLongSide?: number;
}): CanvasNodeSize | null {
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) {
    return null;
  }

  const target = Math.max(
    Math.max(minSize.width, minSize.height),
    Math.min(Math.max(maxSize.width, maxSize.height), targetLongSide)
  );
  const isLandscape = aspect >= 1;
  const rawSize = isLandscape
    ? { width: target, height: target / aspect }
    : { width: target * aspect, height: target };

  const scale = Math.max(
    minSize.width / rawSize.width,
    minSize.height / rawSize.height,
    rawSize.width / maxSize.width,
    rawSize.height / maxSize.height,
    1
  );
  const fittedSize = {
    width: rawSize.width * scale,
    height: rawSize.height * scale,
  };

  return {
    width: Math.round(
      Math.max(minSize.width, Math.min(maxSize.width, fittedSize.width))
    ),
    height: Math.round(
      Math.max(minSize.height, Math.min(maxSize.height, fittedSize.height))
    ),
  };
}

export function buildCanvasImageIntrinsicNodeSize({
  aspect,
  maxSize,
  targetLongSide = DEFAULT_IMAGE_FIT_TARGET_LONG_SIDE,
}: {
  aspect: number | null | undefined;
  maxSize: CanvasNodeSize;
  targetLongSide?: number;
}): CanvasNodeSize | null {
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) {
    return null;
  }

  const longSideTarget = Math.max(
    MIN_INTRINSIC_IMAGE_EDGE,
    Math.min(targetLongSide, Math.max(maxSize.width, maxSize.height))
  );

  if (aspect >= 1) {
    const width = Math.min(longSideTarget, maxSize.width);
    const height = width / aspect;

    if (height <= maxSize.height) {
      return {
        width: Math.max(MIN_INTRINSIC_IMAGE_EDGE, Math.round(width)),
        height: Math.max(MIN_INTRINSIC_IMAGE_EDGE, Math.round(height)),
      };
    }

    const constrainedHeight = maxSize.height;
    return {
      width: Math.max(
        MIN_INTRINSIC_IMAGE_EDGE,
        Math.round(constrainedHeight * aspect)
      ),
      height: Math.max(MIN_INTRINSIC_IMAGE_EDGE, Math.round(constrainedHeight)),
    };
  }

  const height = Math.min(longSideTarget, maxSize.height);
  const width = height * aspect;

  if (width <= maxSize.width) {
    return {
      width: Math.max(MIN_INTRINSIC_IMAGE_EDGE, Math.round(width)),
      height: Math.max(MIN_INTRINSIC_IMAGE_EDGE, Math.round(height)),
    };
  }

  const constrainedWidth = maxSize.width;
  return {
    width: Math.max(MIN_INTRINSIC_IMAGE_EDGE, Math.round(constrainedWidth)),
    height: Math.max(
      MIN_INTRINSIC_IMAGE_EDGE,
      Math.round(constrainedWidth / aspect)
    ),
  };
}

export function buildCanvasImageAssetNodeSize({
  aspect,
  maxSize,
  targetLongSide = DEFAULT_IMAGE_FIT_TARGET_LONG_SIDE,
  borderWidth = CANVAS_IMAGE_NODE_FRAME_BORDER_WIDTH,
}: {
  aspect: number | null | undefined;
  maxSize: CanvasNodeSize;
  targetLongSide?: number;
  borderWidth?: number;
}): CanvasNodeSize | null {
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) {
    return null;
  }

  const horizontalFrame = Math.max(0, borderWidth * 2);
  const verticalFrame = Math.max(0, borderWidth * 2);
  const maxInnerWidth = Math.max(
    MIN_INTRINSIC_IMAGE_EDGE,
    maxSize.width - horizontalFrame
  );
  const maxInnerHeight = Math.max(
    MIN_INTRINSIC_IMAGE_EDGE,
    maxSize.height - verticalFrame
  );
  const innerSize = buildCanvasImageIntrinsicNodeSize({
    aspect,
    maxSize: {
      width: maxInnerWidth,
      height: maxInnerHeight,
    },
    targetLongSide: Math.max(
      MIN_INTRINSIC_IMAGE_EDGE,
      targetLongSide - Math.max(horizontalFrame, verticalFrame)
    ),
  });

  if (!innerSize) {
    return null;
  }

  return {
    width: Math.min(maxSize.width, innerSize.width + horizontalFrame),
    height: Math.min(maxSize.height, innerSize.height + verticalFrame),
  };
}
