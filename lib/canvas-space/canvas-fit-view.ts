export type CanvasFitViewSize = {
  width: number;
  height: number;
};

export type CanvasFitViewBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type CanvasFitViewStrategy = {
  paddingX: number;
  paddingY: number;
  minZoom: number;
  maxZoom: number;
  reservedTop: number;
  reservedRight: number;
  reservedBottom: number;
  reservedLeft: number;
};

export type CanvasFitViewViewport = {
  x: number;
  y: number;
  zoom: number;
};

export const CANVAS_FLOW_MIN_ZOOM = 0.055;
export const CANVAS_FLOW_MAX_ZOOM = 2;

export function isCanvasFitViewMobile(viewport: CanvasFitViewSize) {
  return viewport.width < 640;
}

export function getCanvasFitViewStrategy(
  viewport: CanvasFitViewSize
): CanvasFitViewStrategy {
  if (isCanvasFitViewMobile(viewport)) {
    return {
      paddingX: 0.1,
      paddingY: 0.14,
      minZoom: CANVAS_FLOW_MIN_ZOOM,
      maxZoom: CANVAS_FLOW_MAX_ZOOM,
      reservedTop: 0,
      reservedRight: 0,
      reservedBottom: Math.min(156, Math.max(112, viewport.height * 0.22)),
      reservedLeft: Math.min(112, Math.max(88, viewport.width * 0.22)),
    };
  }

  return {
    paddingX: 0.18,
    paddingY: 0.18,
    minZoom: 0.1,
    maxZoom: CANVAS_FLOW_MAX_ZOOM,
    reservedTop: 0,
    reservedRight: 0,
    reservedBottom: 0,
    reservedLeft: 0,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function getCanvasFitViewViewport({
  bounds,
  viewport,
  strategy = getCanvasFitViewStrategy(viewport),
}: {
  bounds: CanvasFitViewBounds;
  viewport: CanvasFitViewSize;
  strategy?: CanvasFitViewStrategy;
}): CanvasFitViewViewport {
  const boundsWidth = Math.max(bounds.maxX - bounds.minX, 1);
  const boundsHeight = Math.max(bounds.maxY - bounds.minY, 1);
  const framedWidth = Math.max(
    viewport.width - strategy.reservedLeft - strategy.reservedRight,
    1
  );
  const framedHeight = Math.max(
    viewport.height - strategy.reservedTop - strategy.reservedBottom,
    1
  );
  const availableWidth = Math.max(framedWidth * (1 - strategy.paddingX * 2), 1);
  const availableHeight = Math.max(
    framedHeight * (1 - strategy.paddingY * 2),
    1
  );
  const nextZoom = clamp(
    Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight),
    strategy.minZoom,
    strategy.maxZoom
  );
  const centerX = bounds.minX + boundsWidth / 2;
  const centerY = bounds.minY + boundsHeight / 2;
  const viewportCenterX = strategy.reservedLeft + framedWidth / 2;
  const viewportCenterY = strategy.reservedTop + framedHeight / 2;

  return {
    x: viewportCenterX - centerX * nextZoom,
    y: viewportCenterY - centerY * nextZoom,
    zoom: nextZoom,
  };
}
