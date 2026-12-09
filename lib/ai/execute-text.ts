import { generateText, streamText } from "ai";
import { resolveServerImageInput } from "@/lib/ai/media-input";
import {
  resolveDynamicLanguageModel,
  resolveFallbackTextModelRef,
} from "@/lib/ai/registry";
import {
  parseCanonicalModelId,
  type AIProviderId,
  type CanvasTextTaskType,
  type ProviderRequestOverride,
} from "@/lib/ai/types";

const SYSTEM_PROMPTS: Record<CanvasTextTaskType, string> = {
  prompt_generate:
    "You are an expert AI image prompt engineer. Expand and refine the user's idea into a vivid, cohesive, production-ready image generation prompt with clear subject, composition, lighting, color palette, and texture details. Output ONLY the final prompt text without markdown fences or explanations. Match the user's language unless they ask otherwise.",
  translate:
    "You are a professional bilingual translator specializing in visual art and AI image prompts. If the input is primarily Chinese, translate it naturally into idiomatic English suitable for image generation; if it is primarily English or another language, translate it naturally into fluent Simplified Chinese. Output ONLY the translated text without explanations.",
  image_to_prompt:
    "You are an expert visual analyst and AI image prompt engineer. Describe the provided image accurately and richly according to the user's instruction, capturing subject, pose/composition, environment, lighting, lens/camera mood, color palette, and style. Output ONLY the final prompt text without markdown fences or preamble.",
};

export type ExecuteCanvasTextInput = {
  task: CanvasTextTaskType;
  modelRef?: string | null;
  prompt?: string;
  text?: string;
  image?: string;
  instructionPrompt?: string;
  override?: ProviderRequestOverride | null;
  overrideProviderId?: AIProviderId | null;
  abortSignal?: AbortSignal;
};

export type ExecuteCanvasTextResult = {
  text: string;
  providerId: AIProviderId;
  modelId: string;
};

async function prepareTextExecution(input: ExecuteCanvasTextInput) {
  const parsedModel =
    parseCanonicalModelId(input.modelRef) ??
    resolveFallbackTextModelRef(input.overrideProviderId, {
      override: input.override,
      task: input.task,
    });

  if (!parsedModel) {
    throw new Error(
      "尚未配置文本/视觉 AI 模型。请点击右上角「AI 设置」配置 OpenAI、Gemini、Claude 或 OpenAI Compatible 服务商。"
    );
  }

  const { providerId, modelId } = parsedModel;
  const model = await resolveDynamicLanguageModel(
    providerId,
    modelId,
    input.override
  );

  if (input.task === "image_to_prompt") {
    if (!input.image?.trim()) {
      throw new Error("图生词需要提供输入图片。");
    }

    const decoded = await resolveServerImageInput(input.image, input.abortSignal);
    const instruction =
      input.instructionPrompt?.trim() ||
      "Describe this image as a detailed, cohesive image generation prompt.";

    return {
      providerId,
      modelId,
      model,
      system: SYSTEM_PROMPTS.image_to_prompt,
      messages: [
        {
          role: "user" as const,
          content: [
            {
              type: "image" as const,
              image: decoded.bytes,
              mediaType: decoded.mediaType,
            },
            {
              type: "text" as const,
              text: instruction,
            },
          ],
        },
      ],
      prompt: undefined,
    };
  }

  const userText =
    input.task === "translate"
      ? input.text?.trim() ?? ""
      : input.prompt?.trim() ?? "";

  if (!userText) {
    throw new Error(
      input.task === "translate" ? "翻译文本不能为空。" : "提示词内容不能为空。"
    );
  }

  return {
    providerId,
    modelId,
    model,
    system: SYSTEM_PROMPTS[input.task],
    messages: undefined,
    prompt: userText,
  };
}

export async function executeCanvasTextTask(
  input: ExecuteCanvasTextInput
): Promise<ExecuteCanvasTextResult> {
  const prepared = await prepareTextExecution(input);

  const result = prepared.messages
    ? await generateText({
        model: prepared.model,
        system: prepared.system,
        messages: prepared.messages,
        abortSignal: input.abortSignal,
      })
    : await generateText({
        model: prepared.model,
        system: prepared.system,
        prompt: prepared.prompt!,
        abortSignal: input.abortSignal,
      });

  const output = result.text.trim();
  if (!output) {
    throw new Error("模型未返回有效文本内容。");
  }

  return { text: output, providerId: prepared.providerId, modelId: prepared.modelId };
}

export async function streamCanvasTextTask(input: ExecuteCanvasTextInput): Promise<{
  textStream: AsyncIterable<string>;
  providerId: AIProviderId;
  modelId: string;
}> {
  const prepared = await prepareTextExecution(input);

  const result = prepared.messages
    ? streamText({
        model: prepared.model,
        system: prepared.system,
        messages: prepared.messages,
        abortSignal: input.abortSignal,
      })
    : streamText({
        model: prepared.model,
        system: prepared.system,
        prompt: prepared.prompt!,
        abortSignal: input.abortSignal,
      });

  return {
    textStream: result.textStream,
    providerId: prepared.providerId,
    modelId: prepared.modelId,
  };
}
