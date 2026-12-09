import type { AIProviderId } from "@/lib/ai/types";
import type { FrontendModelConfig } from "@/lib/model-config";
import type { MediaCapability } from "@/lib/media/types";
import type { CanvasAIModelOption } from "@/lib/canvas-space/ai-model-options";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";

export type CanvasRunResult =
  | { kind: "text"; text: string }
  | {
      kind: "image";
      imageUrl: string;
      thumbnailUrl?: string | null;
      generationId?: string | null;
      imageAsset?: CanvasImageAssetRef | null;
    };

export type CanvasRuntimeError = {
  message: string;
  code?: string;
};

export type CanvasImageRunInput = {
  nodeId: string;
  capability: Extract<MediaCapability, "image_generate" | "image_edit">;
  model: FrontendModelConfig;
  prompt: string;
  ratio?: string;
  fieldValues: Record<string, string>;
  sourceImage?: string | null;
  sourceImages?: string[] | null;
  signal?: AbortSignal;
  runId?: string;
  clientRequestId?: string;
};

export type CanvasPromptGenerateInput = {
  nodeId: string;
  prompt: string;
  modelKey?: string;
  signal?: AbortSignal;
  onDelta?: (accumulatedText: string) => void;
};

export type CanvasTranslateInput = {
  nodeId: string;
  text: string;
  signal?: AbortSignal;
  onDelta?: (accumulatedText: string) => void;
};

export type CanvasImageToPromptInput = {
  nodeId: string;
  image: string;
  imageAsset?: CanvasImageAssetRef | null;
  instructionPrompt: string;
  modelKey?: string;
  signal?: AbortSignal;
  onDelta?: (accumulatedText: string) => void;
};

export type CanvasRuntime = {
  userId: string | null;
  models: FrontendModelConfig[];
  aiModels: CanvasAIModelOption[];
  configuredProvidersCount: number;
  isAIConfigReady: boolean;
  openProviderSettings(preferredProviderId?: AIProviderId): void;
  runImageModel(input: CanvasImageRunInput): Promise<CanvasRunResult>;
  runPromptGenerate(input: CanvasPromptGenerateInput): Promise<CanvasRunResult>;
  runTranslate(input: CanvasTranslateInput): Promise<CanvasRunResult>;
  runImageToPrompt(input: CanvasImageToPromptInput): Promise<CanvasRunResult>;
};
