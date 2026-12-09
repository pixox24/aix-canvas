import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIProviderDefinition } from "@/lib/ai/catalog";
import { resolveProviderCredentials } from "@/lib/ai/registry";
import { verifyTrustedCanvasApiRequest } from "@/lib/ai/request-guard";
import { createSafeOutboundFetch } from "@/lib/ai/ssrf-guard";
import { AI_PROVIDER_IDS } from "@/lib/ai/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const testRequestSchema = z.object({
  providerId: z.enum(AI_PROVIDER_IDS),
  override: z
    .object({
      apiKey: z.string().max(4096).optional(),
      baseUrl: z.string().max(2048).optional(),
    })
    .optional(),
});

async function probeProviderEndpoint(input: {
  providerId: (typeof AI_PROVIDER_IDS)[number];
  apiKey: string;
  baseUrl?: string;
  signal: AbortSignal;
}) {
  const def = getAIProviderDefinition(input.providerId);
  const effectiveBase = (input.baseUrl || def.defaultBaseUrl).replace(
    /\/+$/,
    ""
  );

  let probeUrl: string;
  const headers: Record<string, string> = {};

  switch (input.providerId) {
    case "openai":
    case "openai-compatible":
      probeUrl = `${effectiveBase}/models`;
      headers.Authorization = `Bearer ${input.apiKey}`;
      break;
    case "google":
      probeUrl = `${effectiveBase}/models`;
      headers["x-goog-api-key"] = input.apiKey;
      break;
    case "anthropic":
      probeUrl = `${effectiveBase}/models`;
      headers["x-api-key"] = input.apiKey;
      headers["anthropic-version"] = "2023-06-01";
      break;
    case "replicate":
      probeUrl = `${effectiveBase}/account`;
      headers.Authorization = `Bearer ${input.apiKey}`;
      break;
    case "fal":
      // Query Fal's zero-cost platform models endpoint to verify API key validity without triggering inference.
      probeUrl = `${
        input.baseUrl ? effectiveBase : "https://api.fal.ai"
      }/v1/models?limit=1`;
      headers.Authorization = `Key ${input.apiKey}`;
      break;
  }

  const startedAt = Date.now();
  const safeFetch = createSafeOutboundFetch();
  const response = await safeFetch(probeUrl, {
    method: "GET",
    headers,
    redirect: "error",
    signal: input.signal,
  });
  const latencyMs = Date.now() - startedAt;

  if (response.status === 401 || response.status === 403) {
    throw new Error(`鉴权失败（HTTP ${response.status}），请检查 API Key 是否有效。`);
  }

  if (!response.ok) {
    throw new Error(`上游返回异常状态（HTTP ${response.status}），请检查 Base URL 或网络连通性。`);
  }

  return { latencyMs, status: response.status };
}

export async function POST(request: NextRequest) {
  const trustCheck = verifyTrustedCanvasApiRequest(request, {
    requireJson: true,
  });
  if (!trustCheck.ok) {
    return NextResponse.json(
      { success: false, error: trustCheck.error },
      { status: trustCheck.status }
    );
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = testRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "测试参数无效。" },
        { status: 400 }
      );
    }

    const credentials = await resolveProviderCredentials(
      parsed.data.providerId,
      parsed.data.override
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    const onRequestAbort = () => controller.abort();
    request.signal.addEventListener("abort", onRequestAbort, { once: true });
    try {
      const probe = await probeProviderEndpoint({
        providerId: parsed.data.providerId,
        apiKey: credentials.apiKey,
        baseUrl: credentials.baseUrl,
        signal: controller.signal,
      });

      return NextResponse.json({
        success: true,
        data: {
          ok: true,
          latencyMs: probe.latencyMs,
        },
      });
    } finally {
      clearTimeout(timeout);
      request.signal.removeEventListener("abort", onRequestAbort);
    }
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message.trim()
        : "连通性测试失败。";
    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
