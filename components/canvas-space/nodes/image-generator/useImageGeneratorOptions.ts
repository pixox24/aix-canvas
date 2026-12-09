import { useMemo, useState } from "react";
import {
  Image as ImageIcon,
  RectangleHorizontal,
  RectangleVertical,
  Square,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  CANVAS_RATIO_OPTIONS,
  type CanvasRatioId,
} from "@/lib/canvas-space/canvas-ratios";
import {
  filterCanvasModelsByUseCase,
  getDefaultCanvasModelIdByUseCase,
} from "@/lib/canvas-space/model-capabilities";
import type { FrontendModelConfig } from "@/lib/model-config";
import type { ImageGeneratorRatioOption } from "@/components/canvas-space/nodes/image-generator/ImageGeneratorControls";

const RATIO_ICON_MAP: Record<
  CanvasRatioId,
  { icon: LucideIcon; iconClassName: string }
> = {
  "1:1": { icon: Square, iconClassName: "rotate-0" },
  "16:9": { icon: RectangleHorizontal, iconClassName: "rotate-0" },
  "9:16": { icon: RectangleVertical, iconClassName: "rotate-0" },
  "2:3": { icon: RectangleVertical, iconClassName: "rotate-0" },
  "3:4": { icon: RectangleVertical, iconClassName: "rotate-0" },
  "1:2": { icon: RectangleVertical, iconClassName: "rotate-0" },
  "2:1": { icon: RectangleHorizontal, iconClassName: "rotate-0" },
  "4:5": { icon: RectangleVertical, iconClassName: "rotate-0" },
  "3:2": { icon: RectangleHorizontal, iconClassName: "rotate-0" },
  "4:3": { icon: RectangleHorizontal, iconClassName: "rotate-0" },
};

export const IMAGE_GENERATOR_RATIO_OPTIONS: ImageGeneratorRatioOption[] =
  CANVAS_RATIO_OPTIONS.map((ratio) => ({
    id: ratio,
    label: ratio,
    ...RATIO_ICON_MAP[ratio],
  }));

export function useImageGeneratorOptions({
  models,
  selectedModelId,
  selectedRatioId,
}: {
  models: FrontendModelConfig[];
  selectedModelId?: string;
  selectedRatioId: CanvasRatioId;
}) {
  const [modelSearch, setModelSearch] = useState("");
  const imageModels = useMemo(
    () => filterCanvasModelsByUseCase(models, "image_generate"),
    [models]
  );
  const defaultModelId = useMemo(
    () => getDefaultCanvasModelIdByUseCase(models, "image_generate"),
    [models]
  );
  const selectedModel =
    imageModels.find((model) => model.id === selectedModelId) ??
    imageModels.find((model) => model.id === defaultModelId) ??
    imageModels[0] ??
    null;
  const selectedRatio =
    IMAGE_GENERATOR_RATIO_OPTIONS.find((ratio) => ratio.id === selectedRatioId) ??
    IMAGE_GENERATOR_RATIO_OPTIONS[0];
  const normalizedSearch = modelSearch.trim().toLowerCase();
  const filteredModels = normalizedSearch
    ? imageModels.filter((model) =>
        model.name.toLowerCase().includes(normalizedSearch)
      )
    : imageModels;

  return {
    imageModels,
    filteredModels,
    selectedModel,
    modelSearch,
    setModelSearch,
    ratioOptions: IMAGE_GENERATOR_RATIO_OPTIONS,
    selectedRatio,
  };
}

export { ImageIcon };

