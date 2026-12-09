import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  CANVAS_FLOW_MAX_ZOOM,
  CANVAS_FLOW_MIN_ZOOM,
  getCanvasFitViewStrategy,
  getCanvasFitViewViewport,
  isCanvasFitViewMobile,
} from "@/lib/canvas-space/canvas-fit-view";

test("canvas fit view keeps desktop framing compatible with the existing baseline", () => {
  const viewport = getCanvasFitViewViewport({
    bounds: { minX: 0, minY: 0, maxX: 400, maxY: 200 },
    viewport: { width: 1000, height: 800 },
  });

  assert.equal(isCanvasFitViewMobile({ width: 1000, height: 800 }), false);
  assert.equal(viewport.zoom, 1.6);
  assert.equal(viewport.x, 180);
  assert.equal(viewport.y, 240);
});

test("canvas fit view reserves mobile overlay space and shifts nodes above bottom controls", () => {
  const mobileSize = { width: 390, height: 640 };
  const mobileStrategy = getCanvasFitViewStrategy(mobileSize);
  const desktopStrategy = getCanvasFitViewStrategy({ width: 1200, height: 900 });
  const viewport = getCanvasFitViewViewport({
    bounds: { minX: 0, minY: 0, maxX: 780, maxY: 420 },
    viewport: mobileSize,
  });

  assert.equal(isCanvasFitViewMobile(mobileSize), true);
  assert.ok(
    mobileStrategy.reservedBottom > desktopStrategy.reservedBottom,
    "mobile fit view should reserve the bottom toolbar and nav affordance"
  );
  assert.ok(
    mobileStrategy.reservedLeft > desktopStrategy.reservedLeft,
    "mobile fit view should reserve the floating left toolbar"
  );
  assert.ok(
    mobileStrategy.paddingX < desktopStrategy.paddingX,
    "mobile fit view should spend less horizontal space on decorative padding"
  );
  assert.ok(
    viewport.x > mobileSize.width / 2 - 390 * viewport.zoom,
    "mobile viewport should shift fitted nodes right away from the left toolbar"
  );
  assert.ok(
    viewport.y < mobileSize.height / 2 - 210 * viewport.zoom,
    "mobile viewport should shift fitted nodes upward away from bottom controls"
  );
  assert.ok(viewport.zoom >= mobileStrategy.minZoom);
});

test("canvas fit view keeps wide mobile node groups inside the safe frame", () => {
  const mobileSize = { width: 390, height: 844 };
  const strategy = getCanvasFitViewStrategy(mobileSize);
  const bounds = { minX: 0, minY: 0, maxX: 4200, maxY: 520 };
  const viewport = getCanvasFitViewViewport({
    bounds,
    viewport: mobileSize,
    strategy,
  });

  const projectedLeft = viewport.x + bounds.minX * viewport.zoom;
  const projectedRight = viewport.x + bounds.maxX * viewport.zoom;

  assert.ok(
    projectedLeft >= strategy.reservedLeft,
    "wide mobile fit view should keep the group clear of the left toolbar"
  );
  assert.ok(
    projectedRight <= mobileSize.width - strategy.reservedRight,
    "wide mobile fit view should keep the group inside the right edge"
  );
});

test("React Flow runtime zoom limits match fit view strategy limits", () => {
  const source = readFileSync(
    join(process.cwd(), "components", "canvas-space", "CanvasArea.tsx"),
    "utf8"
  );

  assert.equal(CANVAS_FLOW_MIN_ZOOM, 0.055);
  assert.equal(CANVAS_FLOW_MAX_ZOOM, 2);
  assert.match(source, /minZoom=\{CANVAS_FLOW_MIN_ZOOM\}/);
  assert.match(source, /maxZoom=\{CANVAS_FLOW_MAX_ZOOM\}/);
});
