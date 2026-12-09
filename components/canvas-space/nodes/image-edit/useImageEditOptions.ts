"use client";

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
  normalizeCanvasRatio,
  type CanvasRatioId,
} from "@/lib/canvas-space/canvas-ratios";
import {
  filterCanvasModelsByUseCase,
  getDefaultCanvasModelIdByUseCase,
} from "@/lib/canvas-space/model-capabilities";
import type { FrontendModelConfig } from "@/lib/model-config";
import type { ImageEditRatioOption } from "@/components/canvas-space/nodes/image-edit/ImageEditControls";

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

export const IMAGE_EDIT_RATIO_OPTIONS: ImageEditRatioOption[] =
  CANVAS_RATIO_OPTIONS.map((ratio) => ({
    id: ratio,
    label: ratio,
    ...RATIO_ICON_MAP[ratio],
  }));

export function useImageEditOptions({
  models,
  selectedModelId,
  selectedRatioId,
}: {
  models: FrontendModelConfig[];
  selectedModelId?: string;
  selectedRatioId?: string;
}) {
  const [modelSearch, setModelSearch] = useState("");
  const imageModels = useMemo(
    () => filterCanvasModelsByUseCase(models, "image_edit"),
    [models]
  );
  const defaultModelId = useMemo(
    () => getDefaultCanvasModelIdByUseCase(models, "image_edit"),
    [models]
  );
  const selectedModel =
    imageModels.find((model) => model.id === selectedModelId) ??
    imageModels.find((model) => model.id === defaultModelId) ??
    imageModels[0] ??
    null;
  const selectedRatioIdNormalized = normalizeCanvasRatio(selectedRatioId);
  const selectedRatio =
    IMAGE_EDIT_RATIO_OPTIONS.find(
      (ratio) => ratio.id === selectedRatioIdNormalized
    ) ?? IMAGE_EDIT_RATIO_OPTIONS[0];
  const normalizedSearch = modelSearch.trim().toLowerCase();
  const filteredModels = normalizedSearch
    ? imageModels.filter((model) =>
        model.name.toLowerCase().includes(normalizedSearch)
      )
    : imageModels;

  return {
    ImageIcon,
    imageModels,
    filteredModels,
    defaultModelId,
    selectedModel,
    modelSearch,
    setModelSearch,
    ratioOptions: IMAGE_EDIT_RATIO_OPTIONS,
    selectedRatio,
  };
}
