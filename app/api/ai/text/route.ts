import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  executeCanvasTextTask,
  streamCanvasTextTask,
} from "@/lib/ai/execute-text";
import { verifyTrustedCanvasApiRequest } from "@/lib/ai/request-guard";
import { AI_PROVIDER_IDS } from "@/lib/ai/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const overrideSchema = z
  .object({
    apiKey: z.string().max(4096).optional(),
    baseUrl: z.string().max(2048).optional(),
  })
  .optional();

const textRequestSchema = z.object({
  task: z.enum(["prompt_generate", "translate", "image_to_prompt"]),
  modelRef: z.string().max(256, "模型标识过长。").optional().nullable(),
  prompt: z.string().max(20_000, "提示词内容过长（上限 20,000 字符）。").optional(),
  text: z.string().max(20_000, "待翻译文本过长（上限 20,000 字符）。").optional(),
  image: z
    .string()
    .max(
      20_000_000,
      "输入参考图片体积过大（超过单图 15MB 上限），请使用图像工具压缩后再试。"
    )
    .optional(),
  instructionPrompt: z
    .string()
    .max(4_000, "反推指令过长（上限 4,000 字符）。")
    .optional(),
  stream: z.boolean().optional(),
  override: overrideSchema,
  overrideProviderId: z.enum(AI_PROVIDER_IDS).optional().nullable(),
});

function readErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return "文本 AI 任务执行失败。";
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
    const parsed = textRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message ?? "请求参数格式无效。",
        },
        { status: 400 }
      );
    }

    if (parsed.data.stream) {
      const { textStream, providerId, modelId } = await streamCanvasTextTask({
        ...parsed.data,
        abortSignal: request.signal,
      });

      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        async start(controller) {
          let accumulated = "";
          try {
            for await (const delta of textStream) {
              if (request.signal.aborted) {
                break;
              }
              if (!delta) continue;
              accumulated += delta;
              controller.enqueue(
                encoder.encode(
                  `${JSON.stringify({ type: "delta", delta, text: accumulated })}\n`
                )
              );
            }

            if (request.signal.aborted) {
              controller.close();
              return;
            }

            const finalText = accumulated.trim();
            if (!finalText) {
              controller.enqueue(
                encoder.encode(
                  `${JSON.stringify({ type: "error", error: "模型未返回有效文本内容。" })}\n`
                )
              );
            } else {
              controller.enqueue(
                encoder.encode(
                  `${JSON.stringify({
                    type: "done",
                    text: finalText,
                    providerId,
                    modelId,
                  })}\n`
                )
              );
            }
            controller.close();
          } catch (streamError) {
            if (!request.signal.aborted) {
              controller.enqueue(
                encoder.encode(
                  `${JSON.stringify({
                    type: "error",
                    error: readErrorMessage(streamError),
                  })}\n`
                )
              );
            }
            controller.close();
          }
        },
      });

      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        },
      });
    }

    const result = await executeCanvasTextTask({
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
        { success: false, error: "请求已取消。" },
        { status: 499 }
      );
    }

    const message = readErrorMessage(error);
    const status = /尚未配置|需要配置|无效|不能为空|安全策略/.test(message)
      ? 400
      : 502;
    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
