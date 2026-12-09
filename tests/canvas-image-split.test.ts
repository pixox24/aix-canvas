import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildImageSplitAssetNodes,
  calculateImageSplitCells,
  calculateImageSplitGeneratedNodePositions,
  calculateObjectContainRect,
  createImageSplitNodeLabel,
  mapImageSplitCellToSourceRect,
  normalizeImageSplitGrid,
} from "@/lib/canvas-space/image-split";

function assertRectAlmostEqual(
  actual: { x: number; y: number; width: number; height: number },
  expected: { x: number; y: number; width: number; height: number }
) {
  const tolerance = 0.000001;
  assert.ok(Math.abs(actual.x - expected.x) < tolerance);
  assert.ok(Math.abs(actual.y - expected.y) < tolerance);
  assert.ok(Math.abs(actual.width - expected.width) < tolerance);
  assert.ok(Math.abs(actual.height - expected.height) < tolerance);
}

describe("image split helpers", () => {
  test("normalizes supported square grids and falls back to 2", () => {
    assert.equal(normalizeImageSplitGrid(2), 2);
    assert.equal(normalizeImageSplitGrid(6), 6);
    assert.equal(normalizeImageSplitGrid(1), 2);
    assert.equal(normalizeImageSplitGrid(7), 2);
    assert.equal(normalizeImageSplitGrid("3"), 2);
  });

  test("calculates centered object-contain visible image rectangles", () => {
    assertRectAlmostEqual(
      calculateObjectContainRect({
        containerWidth: 400,
        containerHeight: 400,
        imageWidth: 720,
        imageHeight: 1088,
      }),
      {
        x: 67.64705882352942,
        y: 0,
        width: 264.70588235294116,
        height: 400,
      }
    );
  });

  test("calculates row-major display cells for square grids", () => {
    const cells = calculateImageSplitCells({
      grid: 3,
      visibleRect: { x: 12, y: 20, width: 300, height: 600 },
    });

    assert.equal(cells.length, 9);
    assert.deepEqual(cells[0], {
      row: 0,
      column: 0,
      displayRect: { x: 12, y: 20, width: 100, height: 200 },
    });
    assert.deepEqual(cells[8], {
      row: 2,
      column: 2,
      displayRect: { x: 212, y: 420, width: 100, height: 200 },
    });
  });

  test("maps display cells back to source pixel rectangles", () => {
    const sourceRect = mapImageSplitCellToSourceRect({
      cellDisplayRect: {
        x: 67.64705882352942,
        y: 200,
        width: 132.35294117647058,
        height: 200,
      },
      visibleRect: {
        x: 67.64705882352942,
        y: 0,
        width: 264.70588235294116,
        height: 400,
      },
      imageWidth: 720,
      imageHeight: 1088,
    });

    assert.deepEqual(sourceRect, {
      x: 0,
      y: 544,
      width: 360,
      height: 544,
    });
  });

  test("maps odd source dimensions without source pixel overlap or gaps", () => {
    const visibleRect = { x: 0, y: 0, width: 1001, height: 997 };
    const cells = calculateImageSplitCells({
      grid: 3,
      visibleRect,
    });
    const sourceRects = cells.map((cell) =>
      mapImageSplitCellToSourceRect({
        cellDisplayRect: cell.displayRect,
        visibleRect,
        imageWidth: 1001,
        imageHeight: 997,
      })
    );

    for (let row = 0; row < 3; row += 1) {
      const rowRects = sourceRects.slice(row * 3, row * 3 + 3);
      assert.equal(rowRects[0].x, 0);
      assert.equal(rowRects[1].x, rowRects[0].x + rowRects[0].width);
      assert.equal(rowRects[2].x, rowRects[1].x + rowRects[1].width);
      assert.equal(rowRects[2].x + rowRects[2].width, 1001);
    }

    for (let row = 1; row < 3; row += 1) {
      const previousRow = sourceRects[(row - 1) * 3];
      const currentRow = sourceRects[row * 3];
      assert.equal(currentRow.y, previousRow.y + previousRow.height);
    }
    assert.equal(sourceRects[0].y, 0);
    assert.equal(sourceRects[6].y + sourceRects[6].height, 997);
  });

  test("calculates generated node positions in row-major order", () => {
    const positions = calculateImageSplitGeneratedNodePositions({
      grid: 2,
      sourceNodePosition: { x: 100, y: 200 },
      sourceNodeSize: { width: 400, height: 400 },
      visibleRect: { x: 68, y: 0, width: 264, height: 400 },
      groupGap: 96,
      cellGap: 16,
      attemptOffset: 0,
    });

    assert.deepEqual(positions, [
      { x: 596, y: 200, width: 132, height: 200 },
      { x: 744, y: 200, width: 132, height: 200 },
      { x: 596, y: 416, width: 132, height: 200 },
      { x: 744, y: 416, width: 132, height: 200 },
    ]);
  });

  test("uses the 2x2 cell display size for denser generated split grids", () => {
    const positions3x3 = calculateImageSplitGeneratedNodePositions({
      grid: 3,
      sourceNodePosition: { x: 100, y: 200 },
      sourceNodeSize: { width: 400, height: 400 },
      visibleRect: { x: 68, y: 0, width: 264, height: 400 },
      groupGap: 96,
      cellGap: 16,
      attemptOffset: 0,
    });
    const positions6x6 = calculateImageSplitGeneratedNodePositions({
      grid: 6,
      sourceNodePosition: { x: 100, y: 200 },
      sourceNodeSize: { width: 400, height: 400 },
      visibleRect: { x: 68, y: 0, width: 264, height: 400 },
      groupGap: 96,
      cellGap: 16,
      attemptOffset: 0,
    });

    assert.equal(positions3x3.length, 9);
    assert.deepEqual(positions3x3[0], { x: 596, y: 200, width: 132, height: 200 });
    assert.deepEqual(positions3x3[1], { x: 744, y: 200, width: 132, height: 200 });
    assert.deepEqual(positions3x3[3], { x: 596, y: 416, width: 132, height: 200 });
    assert.deepEqual(positions3x3[8], {
      x: 892,
      y: 632,
      width: 132,
      height: 200,
    });
    assert.equal(positions6x6.length, 36);
    assert.deepEqual(positions6x6[35], {
      x: 1336,
      y: 1280,
      width: 132,
      height: 200,
    });
  });

  test("creates labels with one-based row and column suffixes", () => {
    assert.equal(createImageSplitNodeLabel("Portrait", 0, 0), "Portrait 1-1");
    assert.equal(createImageSplitNodeLabel("", 2, 4), "Split 3-5");
  });

  test("creates split image asset nodes with bordered outer sizes aligned to the slice content", () => {
    const [node] = buildImageSplitAssetNodes({
      sourceNodeId: "image-asset-1",
      sourceLabel: "Source",
      slices: [
        {
          row: 0,
          column: 0,
          dataUrl: "data:image/png;base64,AAAA",
          width: 1069,
          height: 649,
          mimeType: "image/png",
          bytes: 4,
        },
      ],
      positions: [{ x: 100, y: 120, width: 198, height: 120 }],
      now: () => new Date("2026-06-07T00:00:00.000Z"),
    });

    assert.equal(node?.type, "imageAsset");
    assert.equal(node?.position.x, 100);
    assert.equal(node?.position.y, 120);
    assert.equal(node?.data?.width, 202);
    assert.equal(node?.data?.height, 124);
    assert.equal(node?.data?.sizeMode, "manual");
  });

  test("selects only the first split node so nearby resize handles do not overlap", () => {
    const nodes = buildImageSplitAssetNodes({
      sourceNodeId: "image-asset-1",
      sourceLabel: "Source",
      slices: [
        {
          row: 0,
          column: 0,
          dataUrl: "data:image/png;base64,AAAA",
          width: 100,
          height: 80,
          mimeType: "image/png",
          bytes: 4,
        },
        {
          row: 0,
          column: 1,
          dataUrl: "data:image/png;base64,BBBB",
          width: 100,
          height: 80,
          mimeType: "image/png",
          bytes: 4,
        },
      ],
      positions: [
        { x: 100, y: 120, width: 100, height: 80 },
        { x: 216, y: 120, width: 100, height: 80 },
      ],
      now: () => new Date("2026-06-07T00:00:00.000Z"),
    });

    assert.deepEqual(
      nodes.map((node) => node.selected),
      [true, false]
    );
  });
});
