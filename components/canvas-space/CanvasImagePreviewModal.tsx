"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  Brush,
  Download,
  Eraser,
  ExternalLink,
  Hand,
  Minus,
  MousePointer2,
  Plus,
  Save,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { CanvasActionTooltip } from "@/components/canvas-space/CanvasActionButton";
import OptimizedImage from "@/components/shared/OptimizedImage";
import { isSafeCanvasImageUrl } from "@/lib/canvas-space/image-persistence";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.12;
const ORIGINAL_SIZE_SCALE_EPSILON = 0.01;
const DEFAULT_COLOR = "#ff3b30";
const DEFAULT_STROKE_WIDTH = 8;
const DEFAULT_TEXT_SIZE = 24;
const MIN_STROKE_WIDTH = 2;
const MAX_STROKE_WIDTH = 24;
const STROKE_WIDTH_STEP = 1;
const ANNOTATION_SELECTION_OUTLINE_STROKE_WIDTH = 1;
const ANNOTATION_SELECTION_OUTLINE_OPACITY = 0.4;
const ANNOTATION_RESIZE_HANDLE_SIZE = 9;
const ANNOTATION_RESIZE_HANDLE_HIT_TARGET = 14;
const MIN_RESIZE_SIZE = 4;
const MIN_TEXT_FONT_SIZE = 8;
const TEXT_FONT_WEIGHT = 500;
const TEXT_WIDTH_FACTOR = 0.62;
const TEXT_HEIGHT_FACTOR = 1.15;
let textMeasureCanvas: HTMLCanvasElement | null = null;

const ANNOTATION_RESIZE_ANCHORS = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
] as const;

const ANNOTATION_TOOL_OPTIONS = [
  { id: "select", label: "Select and move", shortcut: "V", key: "v" },
  { id: "pan", label: "Pan", shortcut: "H", key: "h" },
  { id: "brush", label: "Brush", shortcut: "B", key: "b" },
  { id: "rect", label: "Rectangle", shortcut: "R", key: "r" },
  { id: "arrow", label: "Arrow", shortcut: "A", key: "a" },
  { id: "text", label: "Text", shortcut: "T", key: "t" },
] as const;

type Point = {
  x: number;
  y: number;
};

type Size = {
  width: number;
  height: number;
};

type PreviewMode = "view" | "annotate";

type AnnotationTool = (typeof ANNOTATION_TOOL_OPTIONS)[number]["id"];

const ANNOTATION_TOOL_ICONS = {
  select: MousePointer2,
  pan: Hand,
  brush: Brush,
  rect: Square,
  arrow: ArrowUpRight,
  text: Type,
} satisfies Record<AnnotationTool, typeof MousePointer2>;

type AnnotationShortcutAction =
  | { type: "tool"; tool: AnnotationTool }
  | { type: "delete-selected" }
  | { type: "clear" }
  | { type: "undo" }
  | { type: "save" }
  | { type: "create-node" }
  | { type: "exit" }
  | { type: "open-color" }
  | { type: "decrease-stroke" }
  | { type: "increase-stroke" };

export type AnnotationExportMetadata = {
  naturalWidth: number;
  naturalHeight: number;
  aspect: number;
};

type AnnotationShape =
  | { id: string; type: "brush"; points: Point[]; color: string; width: number }
  | {
      id: string;
      type: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      type: "arrow";
      start: Point;
      end: Point;
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      type: "text";
      x: number;
      y: number;
      text: string;
      color: string;
      fontSize: number;
    };

type PendingText =
  | {
      mode: "create";
      point: Point;
      value: string;
    }
  | {
      mode: "edit";
      point: Point;
      shapeId: string;
      originalValue: string;
      value: string;
    };

type AnnotationDragState = {
  pointerId: number;
  tool: Exclude<AnnotationTool, "select" | "pan" | "text">;
  start: Point;
};

type AnnotationMoveState = {
  pointerId: number;
  shapeId: string;
  start: Point;
  originalShape: AnnotationShape;
  hasMoved: boolean;
  hasHistory: boolean;
};

type ResizeAnchor = (typeof ANNOTATION_RESIZE_ANCHORS)[number];

type AnnotationResizeState = {
  pointerId: number;
  shapeId: string;
  anchor: ResizeAnchor;
  originalShape: AnnotationShape;
  originalBounds: ShapeBounds;
  hasResized: boolean;
  hasHistory: boolean;
};

type ShapeBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type CanvasImagePreviewModalProps = {
  imageSrc: string | null;
  title: string;
  initialMode?: PreviewMode;
  onClose: () => void;
  onSaveAnnotatedImage?: (
    imageDataUrl: string,
    metadata: AnnotationExportMetadata
  ) => void;
  onCreateAnnotatedNode?: (
    imageDataUrl: string,
    metadata: AnnotationExportMetadata
  ) => void;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isEditableAnnotationTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;

  if (!element) {
    return false;
  }

  if (element.isContentEditable) {
    return true;
  }

  const tagName = element.tagName?.toLowerCase();
  return tagName === "input" || tagName === "textarea" || tagName === "select";
}

function getAnnotationShortcutAction(
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">
): AnnotationShortcutAction | null {
  if (event.altKey) {
    return null;
  }

  const key = event.key.toLowerCase();
  const hasModifier = event.metaKey || event.ctrlKey;

  if (hasModifier) {
    if (!event.shiftKey && key === "z") {
      return { type: "undo" };
    }

    if (!event.shiftKey && key === "s") {
      return { type: "save" };
    }

    if (!event.shiftKey && key === "enter") {
      return { type: "create-node" };
    }

    return null;
  }

  if (event.shiftKey && (key === "delete" || key === "backspace")) {
    return { type: "clear" };
  }

  if (!event.shiftKey && (key === "delete" || key === "backspace")) {
    return { type: "delete-selected" };
  }

  if (!event.shiftKey && key === "escape") {
    return { type: "exit" };
  }

  if (!event.shiftKey && key === "c") {
    return { type: "open-color" };
  }

  if (!event.shiftKey && key === "[") {
    return { type: "decrease-stroke" };
  }

  if (!event.shiftKey && key === "]") {
    return { type: "increase-stroke" };
  }

  if (event.shiftKey) {
    return null;
  }

  const tool = ANNOTATION_TOOL_OPTIONS.find((option) => option.key === key);
  return tool ? { type: "tool", tool: tool.id } : null;
}

function TooltipAnchor({
  label,
  shortcut,
  placement = "top",
  children,
}: {
  label: string;
  shortcut?: string;
  placement?: "top" | "bottom";
  children: ReactNode;
}) {
  return (
    <div className="group relative inline-flex">
      {children}
      <CanvasActionTooltip
        label={label}
        shortcut={shortcut}
        placement={placement}
      />
    </div>
  );
}

function normalizeRect(shape: Extract<AnnotationShape, { type: "rect" }>) {
  const x = Math.min(shape.x, shape.x + shape.width);
  const y = Math.min(shape.y, shape.y + shape.height);
  return {
    x,
    y,
    width: Math.abs(shape.width),
    height: Math.abs(shape.height),
  };
}

function getArrowHeadPoints(start: Point, end: Point, size: number) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const left = {
    x: end.x - size * Math.cos(angle - Math.PI / 6),
    y: end.y - size * Math.sin(angle - Math.PI / 6),
  };
  const right = {
    x: end.x - size * Math.cos(angle + Math.PI / 6),
    y: end.y - size * Math.sin(angle + Math.PI / 6),
  };

  return [left, end, right];
}

function getPointDistance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

type TextLayoutMetrics = {
  width: number;
  height: number;
  ascent: number;
};

function getMeasuredTextLayout(text: string, fontSize: number): TextLayoutMetrics {
  const fallbackWidth = Math.max(
    1,
    Math.max(text.length, 1) * fontSize * TEXT_WIDTH_FACTOR
  );
  const fallbackHeight = Math.max(1, fontSize * TEXT_HEIGHT_FACTOR);

  if (typeof document === "undefined") {
    return {
      width: fallbackWidth,
      height: fallbackHeight,
      ascent: fallbackHeight * 0.78,
    };
  }

  textMeasureCanvas ??= document.createElement("canvas");
  const context = textMeasureCanvas.getContext("2d");

  if (!context) {
    return {
      width: fallbackWidth,
      height: fallbackHeight,
      ascent: fallbackHeight * 0.78,
    };
  }

  context.font = `${TEXT_FONT_WEIGHT} ${fontSize}px sans-serif`;
  const measurement = context.measureText(text || " ");
  const ascent = measurement.actualBoundingBoxAscent ?? fallbackHeight * 0.78;
  const descent = measurement.actualBoundingBoxDescent ?? fallbackHeight * 0.22;
  return {
    width: Math.max(1, measurement.width),
    height: Math.max(1, ascent + descent),
    ascent,
  };
}

function getEstimatedTextWidth(text: string, fontSize: number) {
  return getMeasuredTextLayout(text, fontSize).width;
}

function getEstimatedTextHeight(fontSize: number) {
  return getMeasuredTextLayout("Mg", fontSize).height;
}

function getDistanceToSegment(point: Point, start: Point, end: Point) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0) {
    return getPointDistance(point, start);
  }

  const t = clamp(
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
    0,
    1
  );
  const projection = {
    x: start.x + t * dx,
    y: start.y + t * dy,
  };

  return getPointDistance(point, projection);
}

function getShapeBounds(shape: AnnotationShape): ShapeBounds {
  if (shape.type === "brush") {
    const xs = shape.points.map((point) => point.x);
    const ys = shape.points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return {
      x,
      y,
      width: Math.max(1, Math.max(...xs) - x),
      height: Math.max(1, Math.max(...ys) - y),
    };
  }

  if (shape.type === "rect") {
    return normalizeRect(shape);
  }

  if (shape.type === "arrow") {
    const x = Math.min(shape.start.x, shape.end.x);
    const y = Math.min(shape.start.y, shape.end.y);
    return {
      x,
      y,
      width: Math.max(1, Math.abs(shape.end.x - shape.start.x)),
      height: Math.max(1, Math.abs(shape.end.y - shape.start.y)),
    };
  }

  const textLayout = getMeasuredTextLayout(shape.text, shape.fontSize);
  return {
    x: shape.x,
    y: shape.y,
    width: Math.max(1, textLayout.width),
    height: Math.max(1, textLayout.height),
  };
}

function getResizeAnchorPoint(bounds: ShapeBounds, anchor: ResizeAnchor): Point {
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;

  switch (anchor) {
    case "nw":
      return { x: bounds.x, y: bounds.y };
    case "n":
      return { x: centerX, y: bounds.y };
    case "ne":
      return { x: right, y: bounds.y };
    case "e":
      return { x: right, y: centerY };
    case "se":
      return { x: right, y: bottom };
    case "s":
      return { x: centerX, y: bottom };
    case "sw":
      return { x: bounds.x, y: bottom };
    case "w":
      return { x: bounds.x, y: centerY };
  }
}

function getResizeAnchorCursor(anchor: ResizeAnchor) {
  switch (anchor) {
    case "nw":
    case "se":
      return "nwse-resize";
    case "ne":
    case "sw":
      return "nesw-resize";
    case "n":
    case "s":
      return "ns-resize";
    case "e":
    case "w":
      return "ew-resize";
  }
}

function getResizeMinimumSize(shape: AnnotationShape): Size {
  if (shape.type !== "text") {
    return { width: MIN_RESIZE_SIZE, height: MIN_RESIZE_SIZE };
  }

  return {
    width: getEstimatedTextWidth(shape.text, MIN_TEXT_FONT_SIZE),
    height: getEstimatedTextHeight(MIN_TEXT_FONT_SIZE),
  };
}

function resizeBoundsFromAnchor(
  originalBounds: ShapeBounds,
  anchor: ResizeAnchor,
  point: Point,
  naturalSize: Size,
  minimumSize: Size
): ShapeBounds {
  let left = originalBounds.x;
  let top = originalBounds.y;
  let right = originalBounds.x + originalBounds.width;
  let bottom = originalBounds.y + originalBounds.height;

  if (anchor.includes("w")) {
    left = clamp(point.x, 0, right - minimumSize.width);
  }

  if (anchor.includes("e")) {
    right = clamp(point.x, left + minimumSize.width, naturalSize.width);
  }

  if (anchor.includes("n")) {
    top = clamp(point.y, 0, bottom - minimumSize.height);
  }

  if (anchor.includes("s")) {
    bottom = clamp(point.y, top + minimumSize.height, naturalSize.height);
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

function getTextResizeScaleFromAnchor(
  originalBounds: ShapeBounds,
  anchor: ResizeAnchor,
  point: Point
) {
  const originalWidth = Math.max(1, originalBounds.width);
  const originalHeight = Math.max(1, originalBounds.height);
  const right = originalBounds.x + originalBounds.width;
  const bottom = originalBounds.y + originalBounds.height;

  if (anchor === "e") {
    return (point.x - originalBounds.x) / originalWidth;
  }

  if (anchor === "w") {
    return (right - point.x) / originalWidth;
  }

  if (anchor === "s") {
    return (point.y - originalBounds.y) / originalHeight;
  }

  if (anchor === "n") {
    return (bottom - point.y) / originalHeight;
  }

  const widthScale = anchor.includes("e")
    ? (point.x - originalBounds.x) / originalWidth
    : (right - point.x) / originalWidth;
  const heightScale = anchor.includes("s")
    ? (point.y - originalBounds.y) / originalHeight
    : (bottom - point.y) / originalHeight;

  return Math.max(widthScale, heightScale);
}

function getTextResizeMaxScale(
  originalBounds: ShapeBounds,
  anchor: ResizeAnchor,
  naturalSize: Size
) {
  const originalWidth = Math.max(1, originalBounds.width);
  const originalHeight = Math.max(1, originalBounds.height);
  const right = originalBounds.x + originalBounds.width;
  const bottom = originalBounds.y + originalBounds.height;
  const centerX = originalBounds.x + originalBounds.width / 2;
  const centerY = originalBounds.y + originalBounds.height / 2;

  const maxWidth = anchor.includes("e")
    ? naturalSize.width - originalBounds.x
    : anchor.includes("w")
      ? right
      : 2 * Math.min(centerX, naturalSize.width - centerX);
  const maxHeight = anchor.includes("s")
    ? naturalSize.height - originalBounds.y
    : anchor.includes("n")
      ? bottom
      : 2 * Math.min(centerY, naturalSize.height - centerY);

  return Math.max(
    0.01,
    Math.min(maxWidth / originalWidth, maxHeight / originalHeight)
  );
}

function getScaledTextBounds(
  originalBounds: ShapeBounds,
  anchor: ResizeAnchor,
  scale: number
): ShapeBounds {
  const width = Math.max(1, originalBounds.width * scale);
  const height = Math.max(1, originalBounds.height * scale);
  const right = originalBounds.x + originalBounds.width;
  const bottom = originalBounds.y + originalBounds.height;
  const centerX = originalBounds.x + originalBounds.width / 2;
  const centerY = originalBounds.y + originalBounds.height / 2;

  if (anchor === "e") {
    return { x: originalBounds.x, y: centerY - height / 2, width, height };
  }

  if (anchor === "w") {
    return { x: right - width, y: centerY - height / 2, width, height };
  }

  if (anchor === "s") {
    return { x: centerX - width / 2, y: originalBounds.y, width, height };
  }

  if (anchor === "n") {
    return { x: centerX - width / 2, y: bottom - height, width, height };
  }

  return {
    x: anchor.includes("w") ? right - width : originalBounds.x,
    y: anchor.includes("n") ? bottom - height : originalBounds.y,
    width,
    height,
  };
}

function resizeTextBoundsFromAnchor(
  originalBounds: ShapeBounds,
  anchor: ResizeAnchor,
  point: Point,
  naturalSize: Size,
  minimumSize: Size
): ShapeBounds {
  const minScale = Math.max(
    minimumSize.width / Math.max(1, originalBounds.width),
    minimumSize.height / Math.max(1, originalBounds.height)
  );
  const maxScale = getTextResizeMaxScale(originalBounds, anchor, naturalSize);
  const rawScale = getTextResizeScaleFromAnchor(originalBounds, anchor, point);
  const scale =
    maxScale >= minScale ? clamp(rawScale, minScale, maxScale) : maxScale;

  return getScaledTextBounds(originalBounds, anchor, scale);
}

function mapPointBetweenBounds(
  point: Point,
  originalBounds: ShapeBounds,
  nextBounds: ShapeBounds
): Point {
  const originalWidth = Math.max(1, originalBounds.width);
  const originalHeight = Math.max(1, originalBounds.height);

  return {
    x:
      nextBounds.x +
      ((point.x - originalBounds.x) / originalWidth) * nextBounds.width,
    y:
      nextBounds.y +
      ((point.y - originalBounds.y) / originalHeight) * nextBounds.height,
  };
}

function resizeShapeToBounds(
  shape: AnnotationShape,
  originalBounds: ShapeBounds,
  nextBounds: ShapeBounds
): AnnotationShape {
  if (shape.type === "brush") {
    return {
      ...shape,
      points: shape.points.map((point) =>
        mapPointBetweenBounds(point, originalBounds, nextBounds)
      ),
    };
  }

  if (shape.type === "rect") {
    return {
      ...shape,
      x: nextBounds.x,
      y: nextBounds.y,
      width: nextBounds.width,
      height: nextBounds.height,
    };
  }

  if (shape.type === "arrow") {
    return {
      ...shape,
      start: mapPointBetweenBounds(shape.start, originalBounds, nextBounds),
      end: mapPointBetweenBounds(shape.end, originalBounds, nextBounds),
    };
  }

  const fontSize = Math.max(
    MIN_TEXT_FONT_SIZE,
    shape.fontSize * (nextBounds.height / Math.max(1, originalBounds.height))
  );

  return {
    ...shape,
    x: nextBounds.x,
    y: nextBounds.y,
    fontSize,
  };
}

function getResizeAnchorAtPoint(
  point: Point,
  shape: AnnotationShape,
  naturalSize: Size,
  displaySize: Size
): ResizeAnchor | null {
  const bounds = getShapeBounds(shape);
  const tolerance = Math.max(
    MIN_RESIZE_SIZE,
    (ANNOTATION_RESIZE_HANDLE_HIT_TARGET / Math.max(displaySize.width, 1)) *
      naturalSize.width,
    (ANNOTATION_RESIZE_HANDLE_HIT_TARGET / Math.max(displaySize.height, 1)) *
      naturalSize.height
  );

  for (const anchor of ANNOTATION_RESIZE_ANCHORS) {
    if (getPointDistance(point, getResizeAnchorPoint(bounds, anchor)) <= tolerance) {
      return anchor;
    }
  }

  return null;
}

function isPointInShape(point: Point, shape: AnnotationShape, tolerance: number) {
  if (shape.type === "brush") {
    return shape.points.some((current, index) => {
      const previous = shape.points[index - 1];
      if (!previous) {
        return getPointDistance(point, current) <= tolerance;
      }

      return getDistanceToSegment(point, previous, current) <= tolerance;
    });
  }

  if (shape.type === "rect") {
    const rect = normalizeRect(shape);
    const nearLeft = Math.abs(point.x - rect.x) <= tolerance;
    const nearRight = Math.abs(point.x - (rect.x + rect.width)) <= tolerance;
    const nearTop = Math.abs(point.y - rect.y) <= tolerance;
    const nearBottom = Math.abs(point.y - (rect.y + rect.height)) <= tolerance;
    const withinX = point.x >= rect.x - tolerance && point.x <= rect.x + rect.width + tolerance;
    const withinY = point.y >= rect.y - tolerance && point.y <= rect.y + rect.height + tolerance;

    return (withinY && (nearLeft || nearRight)) || (withinX && (nearTop || nearBottom));
  }

  if (shape.type === "arrow") {
    return getDistanceToSegment(point, shape.start, shape.end) <= tolerance;
  }

  const bounds = getShapeBounds(shape);
  return (
    point.x >= bounds.x - tolerance &&
    point.x <= bounds.x + bounds.width + tolerance &&
    point.y >= bounds.y - tolerance &&
    point.y <= bounds.y + bounds.height + tolerance
  );
}

function translateShape(shape: AnnotationShape, delta: Point): AnnotationShape {
  if (shape.type === "brush") {
    return {
      ...shape,
      points: shape.points.map((point) => ({
        x: point.x + delta.x,
        y: point.y + delta.y,
      })),
    };
  }

  if (shape.type === "rect") {
    return {
      ...shape,
      x: shape.x + delta.x,
      y: shape.y + delta.y,
    };
  }

  if (shape.type === "arrow") {
    return {
      ...shape,
      start: {
        x: shape.start.x + delta.x,
        y: shape.start.y + delta.y,
      },
      end: {
        x: shape.end.x + delta.x,
        y: shape.end.y + delta.y,
      },
    };
  }

  return {
    ...shape,
    x: shape.x + delta.x,
    y: shape.y + delta.y,
  };
}

function constrainShapeTranslation(
  shape: AnnotationShape,
  delta: Point,
  naturalSize: Size
) {
  const bounds = getShapeBounds(shape);
  return {
    x: clamp(delta.x, -bounds.x, naturalSize.width - (bounds.x + bounds.width)),
    y: clamp(delta.y, -bounds.y, naturalSize.height - (bounds.y + bounds.height)),
  };
}

function shouldCommitShape(shape: AnnotationShape) {
  if (shape.type === "brush") {
    return shape.points.length > 1;
  }

  if (shape.type === "rect") {
    return Math.abs(shape.width) > 2 && Math.abs(shape.height) > 2;
  }

  if (shape.type === "arrow") {
    return getPointDistance(shape.start, shape.end) > 2;
  }

  return shape.text.trim().length > 0;
}

function getSvgPoints(points: Point[], naturalSize: Size, displaySize: Size) {
  return points
    .map((point) => {
      const x = (point.x / naturalSize.width) * displaySize.width;
      const y = (point.y / naturalSize.height) * displaySize.height;
      return `${x},${y}`;
    })
    .join(" ");
}

function scalePoint(point: Point, naturalSize: Size, displaySize: Size): Point {
  return {
    x: (point.x / naturalSize.width) * displaySize.width,
    y: (point.y / naturalSize.height) * displaySize.height,
  };
}

function drawArrowOnCanvas(
  context: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  strokeWidth: number
) {
  const headSize = Math.max(16, strokeWidth * 4);
  const [left, tip, right] = getArrowHeadPoints(start, end, headSize);

  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();

  context.beginPath();
  context.moveTo(left.x, left.y);
  context.lineTo(tip.x, tip.y);
  context.lineTo(right.x, right.y);
  context.stroke();
}

function drawShapeOnCanvas(
  context: CanvasRenderingContext2D,
  shape: AnnotationShape
) {
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";

  if (shape.type === "brush") {
    if (shape.points.length < 2) {
      context.restore();
      return;
    }

    context.strokeStyle = shape.color;
    context.lineWidth = shape.width;
    context.beginPath();
    context.moveTo(shape.points[0].x, shape.points[0].y);
    for (const point of shape.points.slice(1)) {
      context.lineTo(point.x, point.y);
    }
    context.stroke();
  } else if (shape.type === "rect") {
    const rect = normalizeRect(shape);
    context.strokeStyle = shape.color;
    context.lineWidth = shape.strokeWidth;
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);
  } else if (shape.type === "arrow") {
    context.strokeStyle = shape.color;
    context.lineWidth = shape.strokeWidth;
    drawArrowOnCanvas(context, shape.start, shape.end, shape.strokeWidth);
  } else if (shape.type === "text") {
    const textLayout = getMeasuredTextLayout(shape.text, shape.fontSize);
    context.fillStyle = shape.color;
    context.font = `${TEXT_FONT_WEIGHT} ${shape.fontSize}px sans-serif`;
    context.textBaseline = "alphabetic";
    context.fillText(shape.text, shape.x, shape.y + textLayout.ascent);
  }

  context.restore();
}

function loadImageForCanvas(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image export blocked."));

    if (!source.startsWith("data:") && !source.startsWith("blob:")) {
      image.crossOrigin = "anonymous";
    }

    image.src = source;
  });
}

function getSafeDownloadTitle(title: string) {
  return (title || "canvas-image")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-");
}

export default function CanvasImagePreviewModal({
  imageSrc,
  title,
  initialMode = "view",
  onClose,
  onSaveAnnotatedImage,
  onCreateAnnotatedNode,
}: CanvasImagePreviewModalProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startOffset: Point;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startOffset: { x: 0, y: 0 },
  });
  const annotationDragRef = useRef<AnnotationDragState | null>(null);
  const annotationMoveRef = useRef<AnnotationMoveState | null>(null);
  const annotationResizeRef = useRef<AnnotationResizeState | null>(null);
  const activeShapeRef = useRef<AnnotationShape | null>(null);
  const annotationIdRef = useRef(0);
  const zoomRef = useRef(1);
  const offsetRef = useRef<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState<Size>({ width: 0, height: 0 });
  const [viewportSize, setViewportSize] = useState<Size>({ width: 0, height: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<PreviewMode>(initialMode);
  const [activeTool, setActiveTool] = useState<AnnotationTool>("brush");
  const [annotationColor, setAnnotationColor] = useState(DEFAULT_COLOR);
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE_WIDTH);
  const [shapes, setShapes] = useState<AnnotationShape[]>([]);
  const [shapeHistory, setShapeHistory] = useState<AnnotationShape[][]>([]);
  const [activeShape, setActiveShape] = useState<AnnotationShape | null>(null);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [pendingText, setPendingText] = useState<PendingText | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [localImageSrc, setLocalImageSrc] = useState<string | null>(null);

  const activeImageSrc = localImageSrc ?? imageSrc;
  const canAnnotate = Boolean(onSaveAnnotatedImage || onCreateAnnotatedNode);

  const fitScale = useMemo(() => {
    if (
      !naturalSize.width ||
      !naturalSize.height ||
      !viewportSize.width ||
      !viewportSize.height
    ) {
      return 1;
    }

    return Math.min(
      viewportSize.width / naturalSize.width,
      viewportSize.height / naturalSize.height,
      1
    );
  }, [naturalSize, viewportSize]);

  const displaySize = useMemo(
    () => ({
      width: naturalSize.width * fitScale * zoom,
      height: naturalSize.height * fitScale * zoom,
    }),
    [fitScale, naturalSize.height, naturalSize.width, zoom]
  );

  const imageScaleLabel = `${Math.round(fitScale * zoom * 100)}%`;
  const isOriginalSize = Math.abs(fitScale * zoom - 1) <= ORIGINAL_SIZE_SCALE_EPSILON;
  const hasImageSize = naturalSize.width > 0 && naturalSize.height > 0;
  const isImageOverflowingViewport =
    displaySize.width > viewportSize.width ||
    displaySize.height > viewportSize.height;
  const canDragImage =
    isImageOverflowingViewport &&
    (mode === "view" || activeTool === "pan");
  const canExport =
    Boolean(activeImageSrc) &&
    hasImageSize &&
    shapes.length > 0 &&
    !activeShape &&
    !pendingText &&
    !isExporting;

  const selectedShape = selectedShapeId
    ? shapes.find((shape) => shape.id === selectedShapeId) ?? null
    : null;
  const pendingTextShape =
    pendingText?.mode === "edit"
      ? shapes.find(
          (shape): shape is Extract<AnnotationShape, { type: "text" }> =>
            shape.id === pendingText.shapeId && shape.type === "text"
        ) ?? null
      : null;
  const pendingTextColor = pendingTextShape?.color ?? annotationColor;
  const pendingTextNaturalFontSize =
    pendingTextShape?.fontSize ?? DEFAULT_TEXT_SIZE;
  const pendingTextLayout = pendingText
    ? getMeasuredTextLayout(
        pendingText.value || "Text",
        pendingTextNaturalFontSize
      )
    : null;
  const pendingTextFontSize =
    naturalSize.height > 0
      ? Math.max(
          12,
          (pendingTextNaturalFontSize / naturalSize.height) * displaySize.height
        )
      : 12;
  const pendingTextInputWidth =
    pendingTextLayout && naturalSize.width > 0
      ? Math.max(
          24,
          (pendingTextLayout.width / naturalSize.width) * displaySize.width
        )
      : undefined;
  const pendingTextInputHeight =
    pendingTextLayout && naturalSize.height > 0
      ? Math.max(
          1,
          (pendingTextLayout.height / naturalSize.height) * displaySize.height
        )
      : undefined;

  const createAnnotationId = useCallback(() => {
    annotationIdRef.current += 1;
    return `annotation-${Date.now()}-${annotationIdRef.current}`;
  }, []);

  const pushShapeHistory = useCallback(() => {
    setShapeHistory((history) => [...history.slice(-39), shapes]);
  }, [shapes]);

  const setDraftShape = useCallback((shape: AnnotationShape | null) => {
    activeShapeRef.current = shape;
    setActiveShape(shape);
  }, []);

  const discardTemporaryAnnotations = useCallback(() => {
    setShapes([]);
    setShapeHistory([]);
    setDraftShape(null);
    annotationDragRef.current = null;
    annotationMoveRef.current = null;
    annotationResizeRef.current = null;
    setSelectedShapeId(null);
    setPendingText(null);
    setHasUnsavedChanges(false);
  }, [setDraftShape]);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowDiscardDialog(true);
      return;
    }

    onClose();
  }, [hasUnsavedChanges, onClose]);

  const enterAnnotationMode = useCallback(() => {
    setMode("annotate");
    setActiveTool("brush");
  }, []);

  const deleteSelectedShape = useCallback(() => {
    if (!selectedShapeId) {
      return false;
    }

    pushShapeHistory();
    setShapes((current) => {
      const next = current.filter((shape) => shape.id !== selectedShapeId);
      setHasUnsavedChanges(next.length > 0);
      return next;
    });
    setSelectedShapeId(null);
    return true;
  }, [pushShapeHistory, selectedShapeId]);

  const changeTool = useCallback((tool: AnnotationTool) => {
    setActiveTool(tool);
    setPendingText(null);
    setDraftShape(null);
    annotationDragRef.current = null;
    annotationResizeRef.current = null;

    if (tool !== "select") {
      annotationMoveRef.current = null;
    }
  }, [setDraftShape]);

  const handleUndo = useCallback(() => {
    setPendingText(null);
    setDraftShape(null);
    annotationDragRef.current = null;
    annotationMoveRef.current = null;
    annotationResizeRef.current = null;
    setShapeHistory((history) => {
      const previous = history.at(-1);
      if (!previous) {
        return history;
      }

      setShapes(previous);
      setSelectedShapeId(null);
      setHasUnsavedChanges(previous.length > 0);
      return history.slice(0, -1);
    });
  }, [setDraftShape]);

  const handleClear = useCallback(() => {
    if (shapes.length === 0 && !activeShape && !pendingText) {
      return;
    }

    pushShapeHistory();
    setShapes([]);
    setDraftShape(null);
    annotationDragRef.current = null;
    annotationMoveRef.current = null;
    annotationResizeRef.current = null;
    setSelectedShapeId(null);
    setPendingText(null);
    setHasUnsavedChanges(false);
  }, [
    activeShape,
    pendingText,
    pushShapeHistory,
    setDraftShape,
    shapes.length,
  ]);

  useEffect(() => {
    if (!activeImageSrc) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [activeImageSrc]);

  useEffect(() => {
    if (!activeImageSrc) {
      return;
    }

    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    const measure = () => {
      setViewportSize({
        width: viewport.clientWidth,
        height: viewport.clientHeight,
      });
    };

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(viewport);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [activeImageSrc]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  useEffect(() => {
    if (!imageSrc) {
      setLocalImageSrc(null);
      return;
    }

    setLocalImageSrc(imageSrc);
    setMode(initialMode);
    setActiveTool(initialMode === "annotate" ? "brush" : "pan");
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize({ width: 0, height: 0 });
    setViewportSize({ width: 0, height: 0 });
    setIsDragging(false);
    setShowDiscardDialog(false);
    discardTemporaryAnnotations();
    dragStateRef.current = {
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      startOffset: { x: 0, y: 0 },
    };
  }, [discardTemporaryAnnotations, imageSrc, initialMode]);

  useEffect(() => {
    if (pendingText && textInputRef.current) {
      textInputRef.current.focus();
    }
  }, [pendingText]);

  const clampOffsetForZoom = useCallback(
    (candidate: Point, zoomValue: number) => {
      if (
        !naturalSize.width ||
        !naturalSize.height ||
        !viewportSize.width ||
        !viewportSize.height
      ) {
        return candidate;
      }

      if (zoomValue <= 1) {
        return { x: 0, y: 0 };
      }

      const width = naturalSize.width * fitScale * zoomValue;
      const height = naturalSize.height * fitScale * zoomValue;
      const maxX = Math.max(0, (width - viewportSize.width) / 2);
      const maxY = Math.max(0, (height - viewportSize.height) / 2);

      return {
        x: clamp(candidate.x, -maxX, maxX),
        y: clamp(candidate.y, -maxY, maxY),
      };
    },
    [
      fitScale,
      naturalSize.height,
      naturalSize.width,
      viewportSize.height,
      viewportSize.width,
    ]
  );

  useEffect(() => {
    if (!activeImageSrc) {
      return;
    }

    setOffset((current) => clampOffsetForZoom(current, zoomRef.current));
  }, [activeImageSrc, clampOffsetForZoom]);

  const resetView = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const applyZoom = useCallback(
    (nextZoom: number, anchor: Point) => {
      const maxZoomForImage = Math.max(MAX_ZOOM, 1 / fitScale);
      const clampedZoom = clamp(nextZoom, MIN_ZOOM, maxZoomForImage);
      const currentZoom = zoomRef.current;
      const currentOffset = offsetRef.current;

      if (clampedZoom <= 1) {
        setZoom(clampedZoom);
        setOffset({ x: 0, y: 0 });
        return;
      }

      const ratio = clampedZoom / currentZoom;
      const nextOffset = clampOffsetForZoom(
        {
          x: currentOffset.x + anchor.x * (1 - ratio),
          y: currentOffset.y + anchor.y * (1 - ratio),
        },
        clampedZoom
      );

      setZoom(clampedZoom);
      setOffset(nextOffset);
    },
    [clampOffsetForZoom, fitScale]
  );

  const toggleImageScaleTarget = useCallback(() => {
    if (isOriginalSize) {
      resetView();
      return;
    }

    const targetZoom = 1 / fitScale;
    applyZoom(targetZoom, { x: 0, y: 0 });
  }, [applyZoom, fitScale, isOriginalSize, resetView]);

  const handlePreviewDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (mode !== "view" || !hasImageSize) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (isOriginalSize) {
        resetView();
        return;
      }

      const rect = event.currentTarget.getBoundingClientRect();
      const anchor: Point = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      };
      const targetZoom = 1 / fitScale;
      applyZoom(targetZoom, anchor);
    },
    [applyZoom, fitScale, hasImageSize, isOriginalSize, mode, resetView]
  );

  useEffect(() => {
    if (!activeImageSrc) {
      return;
    }

    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const rect = viewport.getBoundingClientRect();
      const anchor: Point = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      };
      const factor = event.deltaY > 0 ? 1 / ZOOM_STEP : ZOOM_STEP;
      applyZoom(zoomRef.current * factor, anchor);
    };

    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [activeImageSrc, applyZoom]);

  const getImagePointFromClient = useCallback(
    (clientX: number, clientY: number, shouldClamp = false) => {
      const viewport = viewportRef.current;
      if (!viewport || !hasImageSize || !displaySize.width || !displaySize.height) {
        return null;
      }

      const rect = viewport.getBoundingClientRect();
      const imageLeft = rect.left + rect.width / 2 - displaySize.width / 2 + offsetRef.current.x;
      const imageTop = rect.top + rect.height / 2 - displaySize.height / 2 + offsetRef.current.y;
      const displayX = clientX - imageLeft;
      const displayY = clientY - imageTop;

      if (
        !shouldClamp &&
        (displayX < 0 ||
          displayX > displaySize.width ||
          displayY < 0 ||
          displayY > displaySize.height)
      ) {
        return null;
      }

      return {
        x: clamp((displayX / displaySize.width) * naturalSize.width, 0, naturalSize.width),
        y: clamp((displayY / displaySize.height) * naturalSize.height, 0, naturalSize.height),
      };
    },
    [displaySize.height, displaySize.width, hasImageSize, naturalSize.height, naturalSize.width]
  );

  const handlePanPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.stopPropagation();

      if (event.button !== 0 || !canDragImage) {
        return;
      }

      event.preventDefault();

      dragStateRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startOffset: offsetRef.current,
      };
      setIsDragging(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events do not always create a capturable active pointer.
      }
    },
    [canDragImage]
  );

  const handlePanPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.stopPropagation();

      if (
        !dragStateRef.current.active ||
        dragStateRef.current.pointerId !== event.pointerId
      ) {
        return;
      }

      event.preventDefault();

      const nextOffset = clampOffsetForZoom(
        {
          x: dragStateRef.current.startOffset.x + (event.clientX - dragStateRef.current.startX),
          y: dragStateRef.current.startOffset.y + (event.clientY - dragStateRef.current.startY),
        },
        zoomRef.current
      );

      setOffset(nextOffset);
    },
    [clampOffsetForZoom]
  );

  const stopPanDragging = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();

    if (
      !dragStateRef.current.active ||
      dragStateRef.current.pointerId !== event.pointerId
    ) {
      return;
    }

    event.preventDefault();
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // A synthetic pointerup can arrive without a native capture to release.
    }
  }, []);

  const appendShape = useCallback((shape: AnnotationShape) => {
    if (!shouldCommitShape(shape)) {
      return;
    }

    pushShapeHistory();
    setShapes((current) => [...current, shape]);
    setSelectedShapeId(null);
    setHasUnsavedChanges(true);
  }, [pushShapeHistory]);

  const commitPendingText = useCallback(() => {
    if (!pendingText) {
      return;
    }

    const text = pendingText.value.trim();

    if (pendingText.mode === "create") {
      if (text) {
        appendShape({
          id: createAnnotationId(),
          type: "text",
          x: pendingText.point.x,
          y: pendingText.point.y,
          text,
          color: annotationColor,
          fontSize: DEFAULT_TEXT_SIZE,
        });
      }

      setPendingText(null);
      return;
    }

    if (text && text !== pendingText.originalValue) {
      pushShapeHistory();
      setShapes((current) =>
        current.map((shape) =>
          shape.id === pendingText.shapeId && shape.type === "text"
            ? { ...shape, text }
            : shape
        )
      );
      setHasUnsavedChanges(true);
    }

    setSelectedShapeId(pendingText.shapeId);
    setPendingText(null);
  }, [
    annotationColor,
    appendShape,
    createAnnotationId,
    pendingText,
    pushShapeHistory,
  ]);

  const cancelPendingText = useCallback(() => {
    if (pendingText?.mode === "edit") {
      setSelectedShapeId(pendingText.shapeId);
    }

    setPendingText(null);
  }, [pendingText]);

  const handlePendingTextKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitPendingText();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelPendingText();
    }
  };

  const handleAnnotationPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (mode !== "annotate" || activeTool === "pan" || event.button !== 0) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (pendingText) {
        commitPendingText();
        return;
      }

      const point = getImagePointFromClient(event.clientX, event.clientY);
      if (!point) {
        setSelectedShapeId(null);
        return;
      }

      const resizeAnchor = selectedShape
        ? getResizeAnchorAtPoint(point, selectedShape, naturalSize, displaySize)
        : null;

      if (selectedShape && resizeAnchor) {
        annotationResizeRef.current = {
          pointerId: event.pointerId,
          shapeId: selectedShape.id,
          anchor: resizeAnchor,
          originalShape: selectedShape,
          originalBounds: getShapeBounds(selectedShape),
          hasResized: false,
          hasHistory: false,
        };

        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best effort for synthetic events.
        }

        return;
      }

      const tolerance = Math.max(
        8,
        (12 / Math.max(displaySize.width, 1)) * naturalSize.width,
        (12 / Math.max(displaySize.height, 1)) * naturalSize.height
      );
      const hitShape = [...shapes]
        .reverse()
        .find((shape) => isPointInShape(point, shape, tolerance));

      if (hitShape) {
        setSelectedShapeId(hitShape.id);
        annotationResizeRef.current = null;
        annotationMoveRef.current = {
          pointerId: event.pointerId,
          shapeId: hitShape.id,
          start: point,
          originalShape: hitShape,
          hasMoved: false,
          hasHistory: false,
        };

        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best effort for synthetic events.
        }

        return;
      }

      setSelectedShapeId(null);

      if (activeTool === "select") {
        return;
      }

      if (activeTool === "text") {
        setPendingText({ mode: "create", point, value: "" });
        return;
      }

      const tool = activeTool;
      annotationDragRef.current = {
        pointerId: event.pointerId,
        tool,
        start: point,
      };

      const draft =
        tool === "brush"
          ? ({
              id: createAnnotationId(),
              type: "brush",
              points: [point],
              color: annotationColor,
              width: strokeWidth,
            } as AnnotationShape)
          : tool === "rect"
            ? ({
                id: createAnnotationId(),
                type: "rect",
                x: point.x,
                y: point.y,
                width: 0,
                height: 0,
                color: annotationColor,
                strokeWidth,
              } as AnnotationShape)
            : ({
                id: createAnnotationId(),
                type: "arrow",
                start: point,
                end: point,
                color: annotationColor,
                strokeWidth,
              } as AnnotationShape);

      setDraftShape(draft);

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best effort for synthetic events.
      }
    },
    [
      displaySize,
      activeTool,
      annotationColor,
      commitPendingText,
      createAnnotationId,
      getImagePointFromClient,
      mode,
      naturalSize,
      pendingText,
      selectedShape,
      setDraftShape,
      shapes,
      strokeWidth,
    ]
  );

  const handleAnnotationDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (mode !== "annotate" || activeTool === "pan" || pendingText) {
        return;
      }

      const point = getImagePointFromClient(event.clientX, event.clientY);
      if (!point) {
        return;
      }

      const tolerance = Math.max(
        8,
        (12 / Math.max(displaySize.width, 1)) * naturalSize.width,
        (12 / Math.max(displaySize.height, 1)) * naturalSize.height
      );
      const textShape = [...shapes]
        .reverse()
        .find(
          (shape): shape is Extract<AnnotationShape, { type: "text" }> =>
            shape.type === "text" && isPointInShape(point, shape, tolerance)
        );

      if (!textShape) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      annotationDragRef.current = null;
      annotationMoveRef.current = null;
      annotationResizeRef.current = null;
      setDraftShape(null);
      setSelectedShapeId(textShape.id);
      setPendingText({
        mode: "edit",
        point: { x: textShape.x, y: textShape.y },
        shapeId: textShape.id,
        originalValue: textShape.text,
        value: textShape.text,
      });
    },
    [
      activeTool,
      displaySize.height,
      displaySize.width,
      getImagePointFromClient,
      mode,
      naturalSize.height,
      naturalSize.width,
      pendingText,
      setDraftShape,
      shapes,
    ]
  );

  const handleAnnotationPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const resizeState = annotationResizeRef.current;
      if (resizeState && resizeState.pointerId === event.pointerId) {
        event.preventDefault();
        event.stopPropagation();

        const point = getImagePointFromClient(event.clientX, event.clientY, true);
        if (!point) {
          return;
        }

        if (!resizeState.hasHistory) {
          pushShapeHistory();
          resizeState.hasHistory = true;
        }

        const resizeMinimumSize = getResizeMinimumSize(resizeState.originalShape);
        const resizedBounds =
          resizeState.originalShape.type === "text"
            ? resizeTextBoundsFromAnchor(
                resizeState.originalBounds,
                resizeState.anchor,
                point,
                naturalSize,
                resizeMinimumSize
              )
            : resizeBoundsFromAnchor(
                resizeState.originalBounds,
                resizeState.anchor,
                point,
                naturalSize,
                resizeMinimumSize
              );
        const resizedShape = resizeShapeToBounds(
          resizeState.originalShape,
          resizeState.originalBounds,
          resizedBounds
        );

        resizeState.hasResized = true;
        setShapes((current) =>
          current.map((shape) =>
            shape.id === resizeState.shapeId ? resizedShape : shape
          )
        );
        return;
      }

      const moveState = annotationMoveRef.current;
      if (moveState && moveState.pointerId === event.pointerId) {
        event.preventDefault();
        event.stopPropagation();

        const point = getImagePointFromClient(event.clientX, event.clientY, true);
        if (!point) {
          return;
        }

        const delta = constrainShapeTranslation(
          moveState.originalShape,
          {
            x: point.x - moveState.start.x,
            y: point.y - moveState.start.y,
          },
          naturalSize
        );
        const movedShape = translateShape(moveState.originalShape, delta);
        if (!moveState.hasHistory) {
          pushShapeHistory();
          moveState.hasHistory = true;
        }
        moveState.hasMoved = true;
        setShapes((current) =>
          current.map((shape) =>
            shape.id === moveState.shapeId ? movedShape : shape
          )
        );
        return;
      }

      const dragState = annotationDragRef.current;
      if (!dragState || dragState.pointerId !== event.pointerId) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const point = getImagePointFromClient(event.clientX, event.clientY, true);
      if (!point) {
        return;
      }

      const current = activeShapeRef.current;
      if (!current) {
        return;
      }

      if (dragState.tool === "brush" && current.type === "brush") {
        setDraftShape({
          ...current,
          points: [...current.points, point],
        });
      } else if (dragState.tool === "rect" && current.type === "rect") {
        setDraftShape({
          ...current,
          width: point.x - dragState.start.x,
          height: point.y - dragState.start.y,
        });
      } else if (dragState.tool === "arrow" && current.type === "arrow") {
        setDraftShape({
          ...current,
          end: point,
        });
      }
    },
    [getImagePointFromClient, naturalSize, pushShapeHistory, setDraftShape]
  );

  const stopAnnotationDrawing = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const resizeState = annotationResizeRef.current;
      if (resizeState && resizeState.pointerId === event.pointerId) {
        event.preventDefault();
        event.stopPropagation();

        if (resizeState.hasResized) {
          setHasUnsavedChanges(true);
        }

        annotationResizeRef.current = null;
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore missing pointer capture.
        }
        return;
      }

      const moveState = annotationMoveRef.current;
      if (moveState && moveState.pointerId === event.pointerId) {
        event.preventDefault();
        event.stopPropagation();

        if (moveState.hasMoved) {
          setHasUnsavedChanges(true);
        }

        annotationMoveRef.current = null;
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore missing pointer capture.
        }
        return;
      }

      const dragState = annotationDragRef.current;
      if (!dragState || dragState.pointerId !== event.pointerId) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const shape = activeShapeRef.current;
      if (shape) {
        appendShape(shape);
      }

      annotationDragRef.current = null;
      setDraftShape(null);

      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore missing pointer capture.
      }
    },
    [appendShape, setDraftShape]
  );

  const handleDownload = () => {
    if (!activeImageSrc || !isSafeCanvasImageUrl(activeImageSrc)) {
      return;
    }

    const safeTitle = getSafeDownloadTitle(title);
    const link = document.createElement("a");
    link.href = activeImageSrc;
    link.download = `${safeTitle || "canvas-image"}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportAnnotatedImage = useCallback(async () => {
    if (!activeImageSrc || !hasImageSize || shapes.length === 0) {
      return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = naturalSize.width;
    canvas.height = naturalSize.height;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas export is unavailable.");
    }

    const image = await loadImageForCanvas(activeImageSrc);
    context.drawImage(image, 0, 0, naturalSize.width, naturalSize.height);
    for (const shape of shapes) {
      drawShapeOnCanvas(context, shape);
    }

    const dataUrl = canvas.toDataURL("image/png");
    return {
      dataUrl,
      metadata: {
        naturalWidth: naturalSize.width,
        naturalHeight: naturalSize.height,
        aspect: naturalSize.width / naturalSize.height,
      },
    };
  }, [activeImageSrc, hasImageSize, naturalSize.height, naturalSize.width, shapes]);

  const handleExportError = useCallback((error: unknown) => {
    const message =
      error instanceof Error && error.message === "Canvas export is unavailable."
        ? error.message
        : "Cannot export this image because the source blocks browser canvas export.";
    toast.error(message);
  }, []);

  const handleSaveAnnotatedImage = useCallback(async () => {
    if (!onSaveAnnotatedImage || !canExport) {
      return;
    }

    setIsExporting(true);
    try {
      const result = await exportAnnotatedImage();
      if (!result) {
        return;
      }

      onSaveAnnotatedImage(result.dataUrl, result.metadata);
      setLocalImageSrc(result.dataUrl);
      discardTemporaryAnnotations();
      onClose();
    } catch (error) {
      handleExportError(error);
    } finally {
      setIsExporting(false);
    }
  }, [
    canExport,
    discardTemporaryAnnotations,
    exportAnnotatedImage,
    handleExportError,
    onClose,
    onSaveAnnotatedImage,
  ]);

  const handleCreateAnnotatedNode = useCallback(async () => {
    if (!onCreateAnnotatedNode || !canExport) {
      return;
    }

    setIsExporting(true);
    try {
      const result = await exportAnnotatedImage();
      if (!result) {
        return;
      }

      onCreateAnnotatedNode(result.dataUrl, result.metadata);
      discardTemporaryAnnotations();
      onClose();
    } catch (error) {
      handleExportError(error);
    } finally {
      setIsExporting(false);
    }
  }, [
    canExport,
    discardTemporaryAnnotations,
    exportAnnotatedImage,
    handleExportError,
    onClose,
    onCreateAnnotatedNode,
  ]);

  const handleDiscardConfirmed = () => {
    discardTemporaryAnnotations();
    setShowDiscardDialog(false);
    setMode("view");
    onClose();
  };

  useEffect(() => {
    if (!activeImageSrc) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) {
        return;
      }

      if (showDiscardDialog && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setShowDiscardDialog(false);
        return;
      }

      const isEditingText = isEditableAnnotationTarget(event.target);

      if (mode === "annotate" && !isEditingText) {
        const action = getAnnotationShortcutAction(event);

        if (action) {
          event.preventDefault();
          event.stopPropagation();

          switch (action.type) {
            case "tool":
              changeTool(action.tool);
              return;
            case "delete-selected":
              deleteSelectedShape();
              return;
            case "clear":
              handleClear();
              return;
            case "undo":
              handleUndo();
              return;
            case "save":
              void handleSaveAnnotatedImage();
              return;
            case "create-node":
              void handleCreateAnnotatedNode();
              return;
            case "exit":
              requestClose();
              return;
            case "open-color":
              colorInputRef.current?.focus();
              colorInputRef.current?.click();
              return;
            case "decrease-stroke":
              setStrokeWidth((current) =>
                clamp(
                  current - STROKE_WIDTH_STEP,
                  MIN_STROKE_WIDTH,
                  MAX_STROKE_WIDTH
                )
              );
              return;
            case "increase-stroke":
              setStrokeWidth((current) =>
                clamp(
                  current + STROKE_WIDTH_STEP,
                  MIN_STROKE_WIDTH,
                  MAX_STROKE_WIDTH
                )
              );
              return;
          }
        }
      }

      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      requestClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    activeImageSrc,
    changeTool,
    deleteSelectedShape,
    handleClear,
    handleCreateAnnotatedNode,
    handleSaveAnnotatedImage,
    handleUndo,
    mode,
    requestClose,
    showDiscardDialog,
  ]);

  const renderSelectionOutline = (shape: AnnotationShape | null) => {
    if (!shape || !hasImageSize) {
      return null;
    }

    const bounds = getShapeBounds(shape);
    const start = scalePoint({ x: bounds.x, y: bounds.y }, naturalSize, displaySize);
    const width = (bounds.width / naturalSize.width) * displaySize.width;
    const height = (bounds.height / naturalSize.height) * displaySize.height;
    const displayBounds = {
      x: start.x,
      y: start.y,
      width,
      height,
    };

    return (
      <g key="selection-outline" data-annotation-selection="true">
        <rect
          x={start.x - 6}
          y={start.y - 6}
          width={width + 12}
          height={height + 12}
          fill="none"
          stroke="#ffffff"
          strokeDasharray="6 5"
          strokeWidth={ANNOTATION_SELECTION_OUTLINE_STROKE_WIDTH}
          strokeOpacity={ANNOTATION_SELECTION_OUTLINE_OPACITY}
          rx={6}
          vectorEffect="non-scaling-stroke"
        />
        {ANNOTATION_RESIZE_ANCHORS.map((anchor) => {
          const anchorPoint = getResizeAnchorPoint(displayBounds, anchor);
          const handleOffset = ANNOTATION_RESIZE_HANDLE_SIZE / 2;

          return (
            <rect
              key={anchor}
              data-annotation-resize-anchor={anchor}
              x={anchorPoint.x - handleOffset}
              y={anchorPoint.y - handleOffset}
              width={ANNOTATION_RESIZE_HANDLE_SIZE}
              height={ANNOTATION_RESIZE_HANDLE_SIZE}
              rx={2}
              fill="#f8fafc"
              stroke="#18181b"
              strokeWidth={1.5}
              style={{ cursor: getResizeAnchorCursor(anchor) }}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </g>
    );
  };

  const renderShape = (shape: AnnotationShape, index: number | "draft") => {
    if (!hasImageSize) {
      return null;
    }

    if (
      shape.type === "text" &&
      pendingText?.mode === "edit" &&
      shape.id === pendingText.shapeId
    ) {
      return null;
    }

    if (shape.type === "brush") {
      return (
        <polyline
          key={index === "draft" ? "draft-brush" : shape.id}
          points={getSvgPoints(shape.points, naturalSize, displaySize)}
          fill="none"
          stroke={shape.color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={(shape.width / naturalSize.width) * displaySize.width}
        />
      );
    }

    if (shape.type === "rect") {
      const rect = normalizeRect(shape);
      const start = scalePoint({ x: rect.x, y: rect.y }, naturalSize, displaySize);
      const width = (rect.width / naturalSize.width) * displaySize.width;
      const height = (rect.height / naturalSize.height) * displaySize.height;

      return (
        <rect
          key={index === "draft" ? "draft-rect" : shape.id}
          x={start.x}
          y={start.y}
          width={width}
          height={height}
          fill="none"
          stroke={shape.color}
          strokeWidth={(shape.strokeWidth / naturalSize.width) * displaySize.width}
          rx={4}
        />
      );
    }

    if (shape.type === "arrow") {
      const start = scalePoint(shape.start, naturalSize, displaySize);
      const end = scalePoint(shape.end, naturalSize, displaySize);
      const stroke = (shape.strokeWidth / naturalSize.width) * displaySize.width;
      const head = getArrowHeadPoints(start, end, Math.max(12, stroke * 4));

      return (
        <g key={index === "draft" ? "draft-arrow" : shape.id} fill="none" stroke={shape.color} strokeLinecap="round" strokeLinejoin="round">
          <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} strokeWidth={stroke} />
          <polyline
            points={head.map((point) => `${point.x},${point.y}`).join(" ")}
            strokeWidth={stroke}
          />
        </g>
      );
    }

    const point = scalePoint(shape, naturalSize, displaySize);
    const fontSize = (shape.fontSize / naturalSize.height) * displaySize.height;
    const textLayout = getMeasuredTextLayout(shape.text, shape.fontSize);
    const ascent = (textLayout.ascent / naturalSize.height) * displaySize.height;
    return (
      <text
        key={index === "draft" ? "draft-text" : shape.id}
        x={point.x}
        y={point.y + ascent}
        fill={shape.color}
        fontSize={fontSize}
        fontWeight={TEXT_FONT_WEIGHT}
        dominantBaseline="alphabetic"
      >
        {shape.text}
      </text>
    );
  };

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {activeImageSrc ? (
        <div
          className="fixed inset-0 z-[1000] overflow-hidden bg-black/95 p-5"
          onMouseDown={requestClose}
        >
          <motion.div
            className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:24px_24px] opacity-30"
            initial={{ opacity: 0 }}
            animate={{ opacity: showDiscardDialog ? 0.12 : 0.3 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative flex h-full w-full overflow-hidden rounded-[14px] border border-zinc-700/70 bg-zinc-950"
            role="dialog"
            aria-modal="true"
            aria-label={`${title} preview`}
            data-canvas-image-preview-modal="true"
            data-testid="canvas-image-preview-modal"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: showDiscardDialog ? 0.72 : 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="absolute left-0 right-0 top-0 z-20 flex h-12 items-center justify-between border-b border-white/5 bg-zinc-800/95 px-4 backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={requestClose}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-100 transition-colors hover:bg-white/10"
                  title="Close"
                  aria-label="Close preview"
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
                <span
                  className="truncate text-xs font-semibold text-zinc-100"
                  data-testid="canvas-image-preview-title"
                >
                  {title}
                </span>
                {mode === "annotate" ? (
                  <span className="rounded-full border border-red-400/30 bg-red-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-red-200">
                    Annotating
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                {mode === "annotate" ? (
                  <>
                    {onCreateAnnotatedNode ? (
                      <TooltipAnchor
                        label="Create annotated node"
                        shortcut="⌘↵ / Ctrl+↵"
                        placement="bottom"
                      >
                        <button
                          type="button"
                          onClick={handleCreateAnnotatedNode}
                          disabled={!canExport}
                          className="flex h-8 items-center gap-1.5 rounded-md bg-zinc-700 px-3 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-600 disabled:cursor-not-allowed disabled:opacity-45"
                          aria-label="Create annotated node"
                        >
                          <Plus size={14} />
                          <span>New node</span>
                        </button>
                      </TooltipAnchor>
                    ) : null}
                    {onSaveAnnotatedImage ? (
                      <TooltipAnchor
                        label="Save annotation"
                        shortcut="⌘S / Ctrl+S"
                        placement="bottom"
                      >
                        <button
                          type="button"
                          onClick={handleSaveAnnotatedImage}
                          disabled={!canExport}
                          className="flex h-8 items-center gap-1.5 rounded-md bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                          aria-label="Save annotation"
                        >
                          <Save size={14} />
                          <span>{isExporting ? "Saving" : "Save"}</span>
                        </button>
                      </TooltipAnchor>
                    ) : null}
                    <TooltipAnchor
                      label="Exit annotation mode"
                      shortcut="Esc"
                      placement="bottom"
                    >
                      <button
                        type="button"
                        onClick={() => setMode("view")}
                        className="flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-zinc-100 transition-colors hover:bg-white/10"
                        aria-label="Exit annotation mode"
                      >
                        <X size={14} />
                        <span>Exit annotation</span>
                      </button>
                    </TooltipAnchor>
                  </>
                ) : canAnnotate ? (
                  <TooltipAnchor label="Annotate image" placement="bottom">
                    <button
                      type="button"
                      onClick={enterAnnotationMode}
                      className="flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-zinc-100 transition-colors hover:bg-white/10"
                      aria-label="Annotate image"
                    >
                      <Brush size={14} />
                      <span>Annotate</span>
                    </button>
                  </TooltipAnchor>
                ) : null}
                {isSafeCanvasImageUrl(activeImageSrc) ? (
                  <a
                    href={activeImageSrc}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-100 transition-colors hover:bg-white/10"
                    title="Open image"
                    aria-label="Open image"
                  >
                    <ExternalLink size={16} />
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-100 transition-colors hover:bg-white/10"
                  title="Download image"
                  aria-label="Download image"
                >
                  <Download size={16} />
                </button>
              </div>
            </header>

            <main className="relative h-full w-full bg-[#111111] px-6 pb-6 pt-16">
              <div
                ref={viewportRef}
                className={`relative h-full w-full overflow-hidden rounded-[12px] bg-[#111111] ${
                  mode === "annotate" && activeTool !== "pan"
                    ? activeTool === "select"
                      ? "cursor-default"
                      : "cursor-crosshair"
                    : canDragImage
                      ? isDragging
                        ? "cursor-grabbing"
                        : "cursor-grab"
                      : "cursor-default"
                }`}
                style={{ touchAction: mode === "annotate" || canDragImage ? "none" : "auto" }}
                onPointerDown={handlePanPointerDown}
                onPointerMove={handlePanPointerMove}
                onPointerUp={stopPanDragging}
                onPointerCancel={stopPanDragging}
                onDoubleClick={handlePreviewDoubleClick}
              >
                {!hasImageSize ? (
                  <div className="flex h-full w-full items-center justify-center text-xs text-zinc-400">
                    Loading image...
                  </div>
                ) : null}
                <div
                  className="absolute left-1/2 top-1/2"
                  style={
                    hasImageSize
                      ? {
                          width: `${displaySize.width}px`,
                          height: `${displaySize.height}px`,
                          transform: `translate(-50%, -50%) translate3d(${offset.x}px, ${offset.y}px, 0)`,
                          opacity: 1,
                        }
                      : {
                          transform: "translate(-50%, -50%)",
                          opacity: 0,
                        }
                  }
                  onPointerDown={handleAnnotationPointerDown}
                  onPointerMove={handleAnnotationPointerMove}
                  onPointerUp={stopAnnotationDrawing}
                  onPointerCancel={stopAnnotationDrawing}
                  onDoubleClick={handleAnnotationDoubleClick}
                >
                  <OptimizedImage
                    src={activeImageSrc}
                    alt={title}
                    className={
                      hasImageSize
                        ? "block h-full w-full select-none object-contain"
                        : "block select-none"
                    }
                    draggable={false}
                    onLoad={(event) => {
                      setNaturalSize({
                        width: event.currentTarget.naturalWidth,
                        height: event.currentTarget.naturalHeight,
                      });
                    }}
                  />
                  {hasImageSize ? (
                    <svg
                      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                      viewBox={`0 0 ${displaySize.width} ${displaySize.height}`}
                      aria-hidden="true"
                    >
                      {shapes.map((shape, index) => renderShape(shape, index))}
                      {renderSelectionOutline(selectedShape)}
                      {activeShape ? renderShape(activeShape, "draft") : null}
                    </svg>
                  ) : null}
                  {pendingText && hasImageSize ? (
                    <input
                      ref={textInputRef}
                      value={pendingText.value}
                      onChange={(event) =>
                        setPendingText((current) =>
                          current ? { ...current, value: event.target.value } : current
                        )
                      }
                      onKeyDown={handlePendingTextKeyDown}
                      className="nodrag nowheel absolute min-w-6 bg-transparent p-0 outline-none caret-white"
                      style={{
                        left: `${(pendingText.point.x / naturalSize.width) * displaySize.width}px`,
                        top: `${(pendingText.point.y / naturalSize.height) * displaySize.height}px`,
                        width: pendingTextInputWidth
                          ? `${pendingTextInputWidth}px`
                          : undefined,
                        height: pendingTextInputHeight
                          ? `${pendingTextInputHeight}px`
                          : undefined,
                        color: pendingTextColor,
                        fontSize: `${pendingTextFontSize}px`,
                        fontWeight: TEXT_FONT_WEIGHT,
                        lineHeight: pendingTextInputHeight
                          ? `${pendingTextInputHeight}px`
                          : 1.15,
                        boxSizing: "border-box",
                      }}
                      onPointerDown={(event) => event.stopPropagation()}
                      aria-label="Annotation text"
                    />
                  ) : null}
                </div>
              </div>
            </main>

            {mode === "annotate" ? (
              <div className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/10 bg-zinc-900/90 p-1.5 text-zinc-100 backdrop-blur-md">
                {ANNOTATION_TOOL_OPTIONS.map((tool) => {
                  const Icon = ANNOTATION_TOOL_ICONS[tool.id];
                  return (
                    <TooltipAnchor
                      key={tool.id}
                      label={tool.label}
                      shortcut={tool.shortcut}
                    >
                      <button
                        type="button"
                        onClick={() => changeTool(tool.id)}
                        className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                          activeTool === tool.id
                            ? "bg-indigo-600 text-white"
                            : "text-zinc-300 hover:bg-white/10 hover:text-white"
                        }`}
                        aria-label={`${tool.label} (${tool.shortcut})`}
                        aria-pressed={activeTool === tool.id}
                      >
                        <Icon size={16} />
                      </button>
                    </TooltipAnchor>
                  );
                })}
                <div className="mx-1 h-5 w-px bg-white/10" />
                <TooltipAnchor label="Undo annotation" shortcut="⌘Z / Ctrl+Z">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={shapeHistory.length === 0 && !activeShape && !pendingText}
                    className="flex h-9 w-9 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Undo annotation"
                  >
                    <Undo2 size={16} />
                  </button>
                </TooltipAnchor>
                <TooltipAnchor label="Clear all annotations" shortcut="Shift+Del">
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={shapes.length === 0 && !activeShape && !pendingText}
                    className="flex h-9 w-9 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Clear all annotations"
                  >
                    <Eraser size={16} />
                  </button>
                </TooltipAnchor>
                <div className="mx-1 h-5 w-px bg-white/10" />
                <TooltipAnchor label="Annotation color" shortcut="C">
                  <label className="relative flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-zinc-950 text-zinc-300">
                    <span
                      className="h-5 w-5 rounded-full border border-white/40"
                      style={{ backgroundColor: annotationColor }}
                    />
                    <input
                      ref={colorInputRef}
                      type="color"
                      value={annotationColor}
                      onChange={(event) => setAnnotationColor(event.target.value)}
                      className="absolute inset-0 cursor-pointer opacity-0"
                      aria-label="Annotation color"
                    />
                  </label>
                </TooltipAnchor>
                <TooltipAnchor label="Stroke width" shortcut="[ / ]">
                  <div className="flex items-center gap-2 rounded-md border border-white/10 bg-zinc-950 px-2 py-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                      Stroke
                    </span>
                    <input
                      type="range"
                      min={MIN_STROKE_WIDTH}
                      max={MAX_STROKE_WIDTH}
                      step={1}
                      value={strokeWidth}
                      onChange={(event) => setStrokeWidth(Number(event.target.value))}
                      className="w-24 accent-indigo-500"
                      aria-label="Stroke width"
                    />
                    <span className="w-5 text-right text-xs font-semibold text-zinc-300">
                      {strokeWidth}
                    </span>
                  </div>
                </TooltipAnchor>
              </div>
            ) : null}

            <div className="absolute bottom-4 right-4">
              {canDragImage ? (
                <div
                  data-canvas-image-preview-drag-hint=""
                  className="pointer-events-none absolute right-[calc(100%+8px)] top-1/2 flex -translate-y-1/2 items-center gap-1.5 rounded-full bg-zinc-800/85 px-3 py-2 text-xs font-medium text-zinc-100 backdrop-blur-md"
                >
                  <Hand size={13} />
                  <span>Drag</span>
                </div>
              ) : null}

              <div
                data-canvas-image-preview-zoom-controls=""
                className="flex items-center rounded-full bg-zinc-800/85 p-1 text-xs font-semibold text-zinc-100 backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => applyZoom(zoomRef.current / ZOOM_STEP, { x: 0, y: 0 })}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-100 transition-colors hover:bg-white/10"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <Minus size={14} />
                </button>
                <TooltipAnchor
                  label={isOriginalSize ? "Fit image to viewport" : "View at original size"}
                >
                  <button
                    type="button"
                    onClick={toggleImageScaleTarget}
                    className="min-w-14 rounded-full px-3 py-1.5 text-center transition-colors hover:bg-white/10"
                    aria-label={isOriginalSize ? "Fit image to viewport" : "View at original size"}
                  >
                    {imageScaleLabel}
                  </button>
                </TooltipAnchor>
                <button
                  type="button"
                  onClick={() => applyZoom(zoomRef.current * ZOOM_STEP, { x: 0, y: 0 })}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-100 transition-colors hover:bg-white/10"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </motion.div>

          <AnimatePresence>
            {showDiscardDialog ? (
              <motion.div
                className="absolute inset-0 z-40 flex items-center justify-center bg-black/35 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onMouseDown={(event) => event.stopPropagation()}
              >
                <motion.div
                  className="w-[min(560px,calc(100vw-48px))] rounded-[18px] border border-white/10 bg-[#211b1d]/95 px-8 py-8 text-center"
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                >
                  <Trash2 className="mx-auto mb-4 text-red-500" size={36} strokeWidth={2.4} />
                  <h2 className="text-xl font-bold text-zinc-100">Are you sure?</h2>
                  <p className="mt-4 text-base font-medium text-zinc-200">
                    This action will discard all changes.
                  </p>
                  <div className="mt-8 flex items-center justify-center gap-4">
                    <button
                      type="button"
                      onClick={() => setShowDiscardDialog(false)}
                      className="min-w-28 rounded-xl border border-white/15 px-6 py-3 text-sm font-bold text-zinc-100 transition-colors hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDiscardConfirmed}
                      className="min-w-28 rounded-xl bg-[#ff5a45] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#ff6c58]"
                    >
                      Discard
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
