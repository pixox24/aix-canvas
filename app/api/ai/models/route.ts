import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIProviderDefinition } from "@/lib/ai/catalog";
import { resolveProviderCredentials } from "@/lib/ai/registry";
import { verifyTrustedCanvasApiRequest } from "@/lib/ai/request-guard";
import { createSafeOutboundFetch } from "@/lib/ai/ssrf-guard";
import { AI_PROVIDER_IDS, type AIModelCapability } from "@/lib/ai/types";

export const runtime = "nodejs";
export const maxDuration = 25;

const modelsRequestSchema = z.object({
  providerId: z.enum(AI_PROVIDER_IDS),
  override: z
    .object({
      apiKey: z.string().max(4096).optional(),
      baseUrl: z.string().max(2048).optional(),
    })
    .optional(),
});

export type DiscoveredProviderModel = {
  modelId: string;
  label: string;
  suggestedCapabilities: AIModelCapability[];
};

function inferSuggestedCapabilities(modelId: string): AIModelCapability[] {
  const lower = modelId.toLowerCase();
  if (/remove[-_]?bg|birefnet|cutout|segment/.test(lower)) {
    return ["background_removal"];
  }
  if (/upscal|esrgan|clarity|super[-_]?res/.test(lower)) {
    return ["image_upscale"];
  }
  if (/kontext|inpaint|edit/.test(lower)) {
    return ["image_edit"];
  }
  if (/gpt-image|gemini.*image/.test(lower)) {
    return ["image_generate", "image_edit"];
  }
  if (
    /flux|dall-e|imagen|ideogram|recraft|seedream|sdxl|stable-diffusion|midjourney|kolors/.test(
      lower
    )
  ) {
    return ["image_generate"];
  }
  if (
    /gpt-4|gpt-5|gemini|claude|qwen.*vl|llava|pixtral|vision|o3|o4/.test(lower)
  ) {
    return ["text", "vision"];
  }
  return ["text"];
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
    const parsed = modelsRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "拉取模型参数无效。" },
        { status: 400 }
      );
    }

    const { providerId, override } = parsed.data;
    if (providerId === "fal" || providerId === "replicate") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Fal / Replicate 模型市场体量庞大，请直接从官网复制 Model ID 粘贴添加，或选用内置推荐模型。",
        },
        { status: 400 }
      );
    }

    const credentials = await resolveProviderCredentials(providerId, override);
    const def = getAIProviderDefinition(providerId);
    const effectiveBase = (credentials.baseUrl || def.defaultBaseUrl).replace(
      /\/+$/,
      ""
    );

    const headers: Record<string, string> = { Accept: "application/json" };
    let url = `${effectiveBase}/models`;

    if (providerId === "google") {
      url = `${effectiveBase}/models?pageSize=100`;
      headers["x-goog-api-key"] = credentials.apiKey;
    } else if (providerId === "anthropic") {
      headers["x-api-key"] = credentials.apiKey;
      headers["anthropic-version"] = "2023-06-01";
    } else {
      headers.Authorization = `Bearer ${credentials.apiKey}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const safeFetch = createSafeOutboundFetch();
      const response = await safeFetch(url, {
        method: "GET",
        headers,
        redirect: "error",
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        return NextResponse.json(
          { success: false, error: `鉴权失败（HTTP ${response.status}），请先检查 API Key。` },
          { status: 400 }
        );
      }

      if (!response.ok) {
        return NextResponse.json(
          { success: false, error: `服务商返回异常状态（HTTP ${response.status}）。` },
          { status: 502 }
        );
      }

      const json = (await response.json().catch(() => null)) as {
        data?: Array<{ id?: string; display_name?: string; name?: string }>;
        models?: Array<{ name?: string; displayName?: string }>;
      } | null;

      const discovered: DiscoveredProviderModel[] = [];
      const seen = new Set<string>();

      if (providerId === "google" && Array.isArray(json?.models)) {
        for (const item of json.models) {
          const rawName = item.name?.trim() ?? "";
          const modelId = rawName.replace(/^models\//, "");
          if (!modelId || seen.has(modelId)) continue;
          if (/embedding|aqa|bison|gecko|imagen-3\.0-generate-001/i.test(modelId)) {
            continue;
          }
          seen.add(modelId);
          discovered.push({
            modelId,
            label: item.displayName?.trim() || modelId,
            suggestedCapabilities: inferSuggestedCapabilities(modelId),
          });
        }
      } else if (Array.isArray(json?.data)) {
        for (const item of json.data) {
          const modelId = item.id?.trim() ?? "";
          if (!modelId || seen.has(modelId)) continue;
          if (/embedding|whisper|tts-|moderation|babbage|davinci/i.test(modelId)) {
            continue;
          }
          seen.add(modelId);
          discovered.push({
            modelId,
            label: item.display_name?.trim() || item.name?.trim() || modelId,
            suggestedCapabilities: inferSuggestedCapabilities(modelId),
          });
        }
      }

      discovered.sort((a, b) => a.modelId.localeCompare(b.modelId));

      return NextResponse.json({
        success: true,
        data: {
          models: discovered.slice(0, 250),
        },
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message.trim()
        : "拉取可用模型列表失败。";
    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
