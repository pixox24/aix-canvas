import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getPrimaryField } from "@/lib/model-config";
import { buildCanvasAssetCopyName } from "@/lib/canvas-space/canvas-asset-names";

const PROJECT_ROOT = process.cwd();

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, acc);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      acc.push(full);
    }
  }
  return acc;
}

test("standalone repo contains zero OOXOO backend/auth/prisma/template couplings", () => {
  const forbiddenPatterns = [
    /@prisma\/client/,
    /\/api\/canvas\/versions/,
    /\/api\/canvas\/assets/,
    /\/api\/canvas\/ai\//,
    /\/api\/admin\/templates/,
    /\/api\/templates\//,
    /\/api\/media\/jobs/,
    /\/api\/history/,
    /\/api\/me\/uploads/,
    /\/studio\/canvas/,
    /\/me\?asset=/,
  ];

  const files = [
    ...collectSourceFiles(path.join(PROJECT_ROOT, "app")),
    ...collectSourceFiles(path.join(PROJECT_ROOT, "components")),
    ...collectSourceFiles(path.join(PROJECT_ROOT, "lib")),
    ...collectSourceFiles(path.join(PROJECT_ROOT, "types")),
  ];

  assert.ok(files.length > 150, `Expected >150 source files, got ${files.length}`);

  const violations: string[] = [];
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(content)) {
        violations.push(`${path.relative(PROJECT_ROOT, file)} matched ${pattern}`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test("Prisma-free getPrimaryField selects recommended prompt field first", () => {
  const field = getPrimaryField([
    {
      id: "1",
      originalKey: "seed",
      label: "Seed",
      fieldType: "number",
      defaultValue: null,
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: true,
      isRecommended: false,
      placeholder: null,
      helpText: null,
      options: [],
      sortOrder: 1,
    },
    {
      id: "2",
      originalKey: "prompt",
      label: "Prompt",
      fieldType: "prompt",
      defaultValue: "",
      minValue: null,
      maxValue: null,
      visible: true,
      isAdvanced: false,
      isRecommended: true,
      placeholder: null,
      helpText: null,
      options: [],
      sortOrder: 2,
    },
  ]);

  assert.equal(field?.id, "2");
});

test("buildCanvasAssetCopyName deduplicates local canvas project copy names", () => {
  const copy1 = buildCanvasAssetCopyName("分镜草图", ["分镜草图"]);
  const copy2 = buildCanvasAssetCopyName("分镜草图", ["分镜草图", copy1]);
  assert.equal(copy1, "分镜草图 副本");
  assert.equal(copy2, "分镜草图 副本 2");
});
