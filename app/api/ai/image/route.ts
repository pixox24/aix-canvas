import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeCanvasImageTask } from "@/lib/ai/execute-image";
import { verifyTrustedCanvasApiRequest } from "@/lib/ai/request-guard";

export const runtime = "nodejs";
export const maxDuration = 180;

const overrideSchema = z
  .object({
    apiKey: z.string().max(4096).optional(),
    baseUrl: z.string().max(2048).optional(),
  })
  .optional();

const imageRequestSchema = z.object({
  task: z.enum([
    "image_generate",
    "image_edit",
    "image_upscale",
    "background_removal",
  ]),
  modelRef: z.string().min(1, "请选择要运行的图像模型。").max(256, "模型标识过长。"),
  prompt: z.string().max(20_000, "提示词内容过长（上限 20,000 字符）。").optional(),
  aspectRatio: z.string().max(32, "画幅比例参数无效。").optional(),
  sourceImages: z
    .array(
      z
        .string()
        .max(
          20_000_000,
          "单张参考图片体积过大（超过 15MB 上限），请使用图像工具压缩后再试。"
        )
    )
    .max(10, "单次最多支持传入 10 张参考图片。")
    .optional(),
  fieldValues: z.record(z.string(), z.string().max(4000, "模型参数值过长。")).optional(),
  override: overrideSchema,
});

function readErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return "图像 AI 任务执行失败。";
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
    const parsed = imageRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message ?? "图像生成请求参数无效。",
        },
        { status: 400 }
      );
    }

    const result = await executeCanvasImageTask({
      ...parsed.data,
      abortSignal: request.signal,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (request.signal.aborted) {
      return NextResponse.json(
        { success: false, error: "图像任务已取消。" },
        { status: 499 }
      );
    }

    const message = readErrorMessage(error);
    const status = /尚未配置|尚未选择|需要配置|无效|不能为空|至少一张|安全策略|仅支持/.test(
      message
    )
      ? 400
      : 502;
    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
