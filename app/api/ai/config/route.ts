import { NextRequest, NextResponse } from "next/server";
import { getServerProviderStatuses } from "@/lib/ai/registry";
import { verifyTrustedCanvasApiRequest } from "@/lib/ai/request-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const trustCheck = verifyTrustedCanvasApiRequest(request);
  if (!trustCheck.ok) {
    return NextResponse.json(
      { success: false, error: trustCheck.error },
      { status: trustCheck.status }
    );
  }

  return NextResponse.json({
    success: true,
    data: {
      providers: getServerProviderStatuses(),
    },
  });
}
