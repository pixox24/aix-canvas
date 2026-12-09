import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import {
  AIX_CANVAS_FEATURES,
  parseChangelogMarkdown,
} from "@/lib/changelog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const filePath = join(process.cwd(), "CHANGELOG.md");

  try {
    const rawMarkdown = await readFile(filePath, "utf8");
    const releases = parseChangelogMarkdown(rawMarkdown);
    return NextResponse.json({
      success: true,
      data: {
        sourcePath: "CHANGELOG.md",
        releases,
        features: AIX_CANVAS_FEATURES,
      },
    });
  } catch {
    return NextResponse.json({
      success: true,
      data: {
        sourcePath: "CHANGELOG.md",
        releases: [],
        features: AIX_CANVAS_FEATURES,
      },
    });
  }
}
