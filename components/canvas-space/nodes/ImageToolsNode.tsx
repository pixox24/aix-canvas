"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Position,
  type NodeProps,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import {
  FlipHorizontal,
  FlipVertical,
  Loader,
  Maximize2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Undo2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  CanvasImageNodeEmptyState,
  CanvasImageNodeInputActions,
} from "@/components/canvas-space/CanvasImageInputActions";
import CanvasPortHandle from "@/components/canvas-space/CanvasPortHandle";
import { CANVAS_ACTION_SHORTCUTS } from "@/components/canvas-space/canvas-shortcuts";
import { MediaToolNodeTemplate } from "@/components/canvas-space/node-templates/MediaToolNodeTemplate";
import {
  buildNodeStatus,
  NodeLoadingState,
} from "@/components/canvas-space/node-runtime/NodeRunStatus";
import { NodeFloatingToolbar } from "@/components/canvas-space/node-runtime/NodeFloatingToolbar";
import { NodeImagePreviewModal } from "@/components/canvas-space/node-runtime/NodeImagePreviewModal";
import { NodeMediaPreviewFrame } from "@/components/canvas-space/node-runtime/NodeMediaPreviewFrame";
import { NodeOutsideTitle } from "@/components/canvas-space/node-runtime/NodeOutsideTitle";
import {
  NodePillControlGroup,
  NodePillIconButton,
  NodePillInput,
  NodePillRange,
  NodePillRunButton,
  NodePillSelect,
} from "@/components/canvas-space/node-runtime/NodePillControls";
import {
  NodePrimaryToolbarActions,
  NodeToolbarAction,
} from "@/components/canvas-space/node-runtime/NodeToolbarActions";
import { useCanvasFloatingDropdown } from "@/components/canvas-space/node-runtime/useCanvasFloatingDropdown";
import { useCanvasImagePreviewState } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";
import { useCanvasLocalImageSource } from "@/components/canvas-space/node-runtime/useCanvasLocalImageSource";
import { useCanvasNodeRunLifecycle } from "@/components/canvas-space/node-runtime/useCanvasNodeRunLifecycle";
import { useCanvasNodeRunTask } from "@/components/canvas-space/node-runtime/useCanvasNodeRunTask";
import { useCanvasNodeTitle } from "@/components/canvas-space/node-runtime/useCanvasNodeTitle";
import {
  createCanvasNodeRunContext,
  registerCanvasNodeRunner,
  runCanvasNode,
  type CanvasNodeRunContext,
} from "@/components/canvas-space/runtime/node-runners";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import { useCanvasNodeDelete } from "@/components/canvas-space/useCanvasNodeDelete";
import { useCanvasNodeDuplicate } from "@/components/canvas-space/useCanvasNodeDuplicate";
import { useCanvasNodeActiveEdges } from "@/components/canvas-space/useCanvasTargetedEdges";
import { useCanvasNodeShortcuts } from "@/components/canvas-space/useCanvasNodeShortcuts";
import { useCanvasNodeToolbarVisibility } from "@/components/canvas-space/useCanvasNodeToolbarVisibility";
import {
  resolveImageToolsSourceReadiness,
  useCanvasImageSourcePreflightSnapshot,
} from "@/components/canvas-space/nodes/image-source-preflight";
import {
  CROP_HANDLES,
  CROP_OPTIONS,
  FORMAT_OPTIONS,
  IMAGE_TOOLS_OBJECT_URL_REVOKE_DELAY_MS,
  MAX_SIDE_PRESETS,
  MISSING_SOURCE_MESSAGE,
  clamp,
  estimateDataUrlBytes,
  formatBytesLabel,
  formatImageDimensionLabel,
  formatImageFormatLabel,
  getCropOptionLabel,
  getImageToolsFileExtension,
  getImageToolsTransformedDimensions,
  getMaxSideControlValue,
  getNodeDataRecord,
  loadImageElement,
  readImageMimeType,
  readImageToolsBlobAsDataUrl,
  type ImageToolsCropDragState,
  type ImageToolsDimensions,
  type ImageToolsDisplayBox,
  type ImageToolsNodeData,
  type ImageToolsPointerPosition,
} from "@/components/canvas-space/nodes/image-tools/image-tools-node-helpers";
import { ImageToolsDropdownMenu } from "@/components/canvas-space/nodes/image-tools/ImageToolsDropdownMenu";
import { getActiveCanvasEdges } from "@/lib/canvas-space/edge-state";
import {
  buildImageToolsCropRectPatch,
  buildImageToolsLocalImagePatch,
  buildImageToolsOutputPatch,
  buildImageToolsProcessingLimitHint,
  buildImageToolsResetCropPatch,
  buildImageToolsResetPatch,
  calculateImageToolsOutputSize,
  calculateImageToolsCropRectRatio,
  createCenteredImageToolsCropRect,
  IMAGE_TOOLS_DEFAULTS,
  moveImageToolsCropRect,
  normalizeImageToolsRotation,
  normalizeImageToolsSettings,
  processImageToolsSource,
  resolveImageToolsCropRect,
  resizeImageToolsCropRect,
  type ImageToolsCropAspect,
  type ImageToolsCropHandle,
  type ImageToolsNormalizedRect,
  type ImageToolsRotation,
  type ImageToolsSettings,
} from "@/lib/canvas-space/image-tools";
import { archiveCanvasImageBlob } from "@/lib/canvas-space/archive-image.client";
import {
  buildCanvasFreezePatch,
  buildCanvasUnfreezePatch,
  canFreezeCanvasNode,
  collectExistingConnectedInputs,
  getCanvasImageOutput,
  getFrozenCanvasNodeOutput,
} from "@/lib/canvas-space/run-modes";
import { cn } from "@/lib/utils";
import OptimizedImage from "@/components/shared/OptimizedImage";

const SUCCESS_PULSE_DURATION_MS = 680;

function getImageToolsCssTransform({
  rotation,
  flipX,
  flipY,
}: Pick<ImageToolsSettings, "rotation" | "flipX" | "flipY">) {
  return `translate(-50%, -50%) rotate(${rotation}deg) scale(${flipX ? -1 : 1}, ${
    flipY ? -1 : 1
  })`;
}

function getImageToolsPreviewImageStyle({
  displayBox,
  rotation,
  flipX,
  flipY,
}: { displayBox: ImageToolsDisplayBox } & Pick<
  ImageToolsSettings,
  "rotation" | "flipX" | "flipY"
>): React.CSSProperties {
  const isSideways = rotation === 90 || rotation === 270;

  return {
    left: displayBox.left + displayBox.width / 2,
    top: displayBox.top + displayBox.height / 2,
    width: isSideways ? displayBox.height : displayBox.width,
    height: isSideways ? displayBox.width : displayBox.height,
    transform: getImageToolsCssTransform({ rotation, flipX, flipY }),
    transformOrigin: "center",
  };
}

function createImageToolsObjectUrl(blob: Blob) {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("Failed to create an image preview.");
  }

  return URL.createObjectURL(blob);
}

function revokeImageToolsObjectUrl(source: string | null | undefined) {
  if (
    source?.startsWith("blob:") &&
    typeof URL !== "undefined" &&
    typeof URL.revokeObjectURL === "function"
  ) {
    URL.revokeObjectURL(source);
  }
}

function ImageToolsNode({ data, selected, id }: NodeProps) {
  const nodeData = data as ImageToolsNodeData;
  const runtime = useCanvasRuntime();
  const settings = normalizeImageToolsSettings(getNodeDataRecord(nodeData));
  const { isPreviewOpen, openPreview, closePreview } =
    useCanvasImagePreviewState();
  const stageRef = useRef<HTMLDivElement>(null);
  const successPulseTimeoutRef = useRef<number | null>(null);
  const outputObjectUrlsRef = useRef<Set<string>>(new Set());
  const outputObjectUrlRevokeTimeoutsRef = useRef<Map<string, number>>(
    new Map(),
  );
  const archiveRunSeqRef = useRef(0);
  const isMountedRef = useRef(true);
  const { updateNodeData, setNodes, setEdges, getEdges, getNodes } =
    useReactFlow();
  const runLifecycle = useCanvasNodeRunLifecycle();
  const runTask = useCanvasNodeRunTask({ runLifecycle });
  const isProcessing = runLifecycle.status === "running";
  const handleDuplicate = useCanvasNodeDuplicate(id);
  const showNodeToolbar = useCanvasNodeToolbarVisibility(selected);
  const localImage =
    typeof nodeData.localImage === "string" ? nodeData.localImage : null;
  const imageConnections = useCanvasNodeActiveEdges(id, {
    direction: "incoming",
    targetHandle: "img-in",
  });
  const imageNodesData = useNodesData(
    imageConnections.map((edge) => edge.source),
  );
  const imageSourcePreflightSnapshot = useCanvasImageSourcePreflightSnapshot(
    id,
    !Boolean(localImage),
  );
  const cropDropdown = useCanvasFloatingDropdown({
    placement: "top-start",
    offset: 8,
  });
  const maxSideDropdown = useCanvasFloatingDropdown({
    placement: "top-start",
    offset: 8,
  });
  const formatDropdown = useCanvasFloatingDropdown({
    placement: "top-start",
    offset: 8,
  });
  const [sourceSize, setSourceSize] = useState<ImageToolsDimensions | null>(
    null,
  );
  const [stageSize, setStageSize] = useState<ImageToolsDimensions>({
    width: 0,
    height: 0,
  });
  const [showSuccessPulse, setShowSuccessPulse] = useState(false);
  const [successPulseToken, setSuccessPulseToken] = useState(0);
  const [cropDragState, setCropDragState] =
    useState<ImageToolsCropDragState | null>(null);
  const [draftCropRect, setDraftCropRect] =
    useState<ImageToolsNormalizedRect | null>(null);

  const displayId = id.split("-").pop()?.substring(0, 4) || "1";
  const fallbackTitle = `Image Tools #${displayId}`;
  const titleState = useCanvasNodeTitle({
    id,
    label: nodeData.label,
    fallbackTitle,
    updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch),
  });
  const title = titleState.title;
  const nodeStatus = buildNodeStatus({
    runStatus: runLifecycle.status,
    errorMessage: runLifecycle.errorMessage ?? nodeData.errorMessage,
  });
  const outputImage =
    typeof nodeData.image === "string"
      ? nodeData.image
      : typeof nodeData.preview === "string"
        ? nodeData.preview
        : typeof nodeData.imageSrc === "string"
          ? nodeData.imageSrc
          : null;
  const upstreamImage = useMemo(() => {
    for (const node of imageNodesData) {
      const image = getCanvasImageOutput(node as any);
      if (image) {
        return image;
      }
    }

    return null;
  }, [imageNodesData]);
  const activeSourceImage = upstreamImage ?? localImage;
  const previousUpstreamImageRef = useRef<string | null>(upstreamImage);
  useEffect(() => {
    const prevUpstream = previousUpstreamImageRef.current;
    previousUpstreamImageRef.current = upstreamImage;

    if (
      prevUpstream !== upstreamImage &&
      outputImage &&
      nodeData.isOutputStale !== true
    ) {
      updateNodeData(id, {
        isOutputStale: true,
        errorMessage: null,
      });
    }
  }, [id, nodeData.isOutputStale, outputImage, updateNodeData, upstreamImage]);
  const isUsingConnectedInput = Boolean(upstreamImage);
  const canManageLocalSourceImage =
    Boolean(localImage) && !isUsingConnectedInput;
  const isFrozen = nodeData.isFrozen === true;
  const canFreeze = canFreezeCanvasNode({
    id,
    type: "imageTools",
    data: getNodeDataRecord(nodeData),
  });
  const hasFreshOutput = Boolean(
    outputImage && nodeData.isOutputStale !== true,
  );
  const maxSideControlValue = getMaxSideControlValue(settings.maxSide);
  const imageSourceReadiness = useMemo(
    () =>
      resolveImageToolsSourceReadiness({
        nodeId: id,
        localImage,
        nodes: imageSourcePreflightSnapshot.nodes,
        edges: imageSourcePreflightSnapshot.edges,
        models: runtime.models,
        aiModels: runtime.aiModels,
      }),
    [
      id,
      imageSourcePreflightSnapshot.edges,
      imageSourcePreflightSnapshot.nodes,
      localImage,
      runtime.aiModels,
      runtime.models,
    ],
  );
  const hasRunnableImageSource = imageSourceReadiness.hasRunnableImageSource;
  const runDisabledReason = imageSourceReadiness.disabledReason;
  const isQualityEnabled =
    settings.outputFormat === "jpeg" || settings.outputFormat === "webp";
  const editablePreviewImage = activeSourceImage;
  const displayPreviewImage = hasFreshOutput
    ? outputImage
    : editablePreviewImage;
  const previewModalImage = displayPreviewImage;
  const hasPreviewTransform =
    settings.rotation !== 0 || settings.flipX || settings.flipY;
  const metadataLabel = hasFreshOutput
    ? "Output"
    : isUsingConnectedInput
      ? "Connected"
      : hasPreviewTransform
        ? "Preview"
        : activeSourceImage
          ? "Source"
          : null;

  const transformedImageSize = useMemo(() => {
    if (!sourceSize) {
      return null;
    }

    return getImageToolsTransformedDimensions(
      sourceSize.width,
      sourceSize.height,
      settings.rotation,
    );
  }, [settings.rotation, sourceSize]);

  const committedCropRect = useMemo(() => {
    if (settings.cropAspect === "none" || !transformedImageSize) {
      return null;
    }

    return resolveImageToolsCropRect({
      imageWidth: transformedImageSize.width,
      imageHeight: transformedImageSize.height,
      settings,
    });
  }, [settings, transformedImageSize]);
  const resolvedCropRect = draftCropRect ?? committedCropRect;

  const displayBox = useMemo<ImageToolsDisplayBox | null>(() => {
    if (
      !transformedImageSize ||
      stageSize.width <= 0 ||
      stageSize.height <= 0
    ) {
      return null;
    }

    const scale = Math.min(
      stageSize.width / transformedImageSize.width,
      stageSize.height / transformedImageSize.height,
    );
    const width = transformedImageSize.width * scale;
    const height = transformedImageSize.height * scale;

    return {
      left: (stageSize.width - width) / 2,
      top: (stageSize.height - height) / 2,
      width,
      height,
    };
  }, [stageSize, transformedImageSize]);

  const cropFrameBox = useMemo(() => {
    if (!displayBox || !resolvedCropRect) {
      return null;
    }

    return {
      left: displayBox.left + resolvedCropRect.x * displayBox.width,
      top: displayBox.top + resolvedCropRect.y * displayBox.height,
      width: resolvedCropRect.width * displayBox.width,
      height: resolvedCropRect.height * displayBox.height,
    };
  }, [displayBox, resolvedCropRect]);

  const imageToolsProcessingLimitHint = useMemo(() => {
    if (!sourceSize || !transformedImageSize || !activeSourceImage) {
      return null;
    }

    const cropSourceSize = resolvedCropRect
      ? {
          width: transformedImageSize.width * resolvedCropRect.width,
          height: transformedImageSize.height * resolvedCropRect.height,
        }
      : transformedImageSize;
    const outputSize = calculateImageToolsOutputSize({
      width: cropSourceSize.width,
      height: cropSourceSize.height,
      maxSide: settings.maxSide,
    });

    return buildImageToolsProcessingLimitHint({
      sourceWidth: sourceSize.width,
      sourceHeight: sourceSize.height,
      outputWidth: outputSize.width,
      outputHeight: outputSize.height,
    });
  }, [
    activeSourceImage,
    resolvedCropRect,
    settings.maxSide,
    sourceSize,
    transformedImageSize,
  ]);

  const imageToolsMetadataSegments = useMemo(() => {
    if (!metadataLabel) {
      return [];
    }

    const activeDimensions = hasFreshOutput
      ? nodeData.outputWidth && nodeData.outputHeight
        ? {
            width: nodeData.outputWidth,
            height: nodeData.outputHeight,
          }
        : null
      : (transformedImageSize ?? sourceSize);
    const activeMimeType = hasFreshOutput
      ? (nodeData.outputMimeType ?? readImageMimeType(outputImage))
      : (nodeData.localImageMimeType ?? readImageMimeType(activeSourceImage));
    const activeBytes = hasFreshOutput
      ? (nodeData.outputBytes ?? estimateDataUrlBytes(outputImage))
      : (nodeData.localImageBytes ?? estimateDataUrlBytes(activeSourceImage));

    return [
      metadataLabel,
      formatImageDimensionLabel(activeDimensions),
      formatImageFormatLabel(activeMimeType),
      formatBytesLabel(activeBytes),
    ].filter((segment): segment is string => Boolean(segment));
  }, [
    activeSourceImage,
    hasFreshOutput,
    metadataLabel,
    nodeData.localImageBytes,
    nodeData.localImageMimeType,
    nodeData.outputBytes,
    nodeData.outputHeight,
    nodeData.outputMimeType,
    nodeData.outputWidth,
    outputImage,
    sourceSize,
    transformedImageSize,
  ]);

  const closeAllDropdowns = useCallback(() => {
    cropDropdown.close();
    maxSideDropdown.close();
    formatDropdown.close();
  }, [cropDropdown, formatDropdown, maxSideDropdown]);

  const handleRemoveSourceImage = useCallback(() => {
    closeAllDropdowns();
    updateNodeData(id, {
      ...buildImageToolsResetPatch(),
      localImage: null,
      localImageMimeType: null,
      localImageBytes: null,
      image: null,
      preview: null,
      imageSrc: null,
      outputWidth: null,
      outputHeight: null,
      outputBytes: null,
      outputMimeType: null,
      originalWidth: null,
      originalHeight: null,
    });
    toast.success("Image Tools source image removed.");
  }, [closeAllDropdowns, id, updateNodeData]);

  const triggerSuccessPulse = useCallback(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (successPulseTimeoutRef.current !== null) {
      window.clearTimeout(successPulseTimeoutRef.current);
    }

    setShowSuccessPulse(true);
    setSuccessPulseToken((value) => value + 1);
    successPulseTimeoutRef.current = window.setTimeout(() => {
      setShowSuccessPulse(false);
      successPulseTimeoutRef.current = null;
    }, SUCCESS_PULSE_DURATION_MS + 120);
  }, []);

  const revokeTrackedImageToolsObjectUrl = useCallback((objectUrl: string) => {
    const timeout = outputObjectUrlRevokeTimeoutsRef.current.get(objectUrl);
    if (timeout !== undefined && typeof window !== "undefined") {
      window.clearTimeout(timeout);
    }

    outputObjectUrlRevokeTimeoutsRef.current.delete(objectUrl);
    outputObjectUrlsRef.current.delete(objectUrl);
    revokeImageToolsObjectUrl(objectUrl);
  }, []);

  const revokeAllTrackedImageToolsObjectUrls = useCallback(() => {
    for (const objectUrl of Array.from(outputObjectUrlsRef.current)) {
      revokeTrackedImageToolsObjectUrl(objectUrl);
    }
  }, [revokeTrackedImageToolsObjectUrl]);

  const scheduleImageToolsObjectUrlRevoke = useCallback(
    (objectUrl: string) => {
      if (typeof window === "undefined") {
        return;
      }

      if (outputObjectUrlRevokeTimeoutsRef.current.has(objectUrl)) {
        return;
      }

      const timeout = window.setTimeout(() => {
        revokeTrackedImageToolsObjectUrl(objectUrl);
      }, IMAGE_TOOLS_OBJECT_URL_REVOKE_DELAY_MS);
      outputObjectUrlRevokeTimeoutsRef.current.set(objectUrl, timeout);
    },
    [revokeTrackedImageToolsObjectUrl],
  );

  const buildCenteredCropRectForAspect = useCallback(
    (
      aspect: ImageToolsCropAspect,
      customCropRatio: number | null = settings.customCropRatio,
      rotation: ImageToolsRotation = settings.rotation,
    ) => {
      if (!sourceSize || aspect === "none") {
        return null;
      }

      const nextSize = getImageToolsTransformedDimensions(
        sourceSize.width,
        sourceSize.height,
        rotation,
      );

      return createCenteredImageToolsCropRect({
        imageWidth: nextSize.width,
        imageHeight: nextSize.height,
        aspect,
        customCropRatio,
      });
    },
    [settings.customCropRatio, settings.rotation, sourceSize],
  );

  const updateSettings = useCallback(
    (patch: Partial<ImageToolsSettings>) => {
      updateNodeData(id, {
        ...patch,
        isOutputStale: true,
        errorMessage: null,
      });
    },
    [id, updateNodeData],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (
        successPulseTimeoutRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.clearTimeout(successPulseTimeoutRef.current);
      }

      revokeAllTrackedImageToolsObjectUrls();
    };
  }, [revokeAllTrackedImageToolsObjectUrls]);

  const handleDelete = useCanvasNodeDelete(id, {
    onBeforeDelete: runLifecycle.cancelActiveRun,
  });

  const handleToggleFreeze = () => {
    if (isFrozen) {
      updateNodeData(id, buildCanvasUnfreezePatch());
      return;
    }

    if (!canFreeze) {
      toast.info("Run or add content before freezing this node.");
      return;
    }

    updateNodeData(
      id,
      buildCanvasFreezePatch({
        id,
        type: "imageTools",
        data: getNodeDataRecord(nodeData),
      }),
    );
  };

  const applyTransformPatch = useCallback(
    (
      patch: Partial<Pick<ImageToolsSettings, "rotation" | "flipX" | "flipY">>,
    ) => {
      const nextRotation = (patch.rotation ??
        settings.rotation) as ImageToolsRotation;
      const nextFlipX = patch.flipX ?? settings.flipX;
      const nextFlipY = patch.flipY ?? settings.flipY;
      const centeredRect =
        settings.cropAspect === "none"
          ? null
          : buildCenteredCropRectForAspect(
              settings.cropAspect,
              settings.customCropRatio,
              nextRotation,
            );

      updateNodeData(id, {
        rotation: nextRotation,
        flipX: nextFlipX,
        flipY: nextFlipY,
        cropRect: settings.cropAspect === "none" ? null : centeredRect,
        cropOffsetX: 0,
        cropOffsetY: 0,
        isOutputStale: true,
        errorMessage: null,
      });
    },
    [
      buildCenteredCropRectForAspect,
      id,
      settings.cropAspect,
      settings.customCropRatio,
      settings.flipX,
      settings.flipY,
      settings.rotation,
      updateNodeData,
    ],
  );

  const selectCropAspect = useCallback(
    (aspect: ImageToolsCropAspect) => {
      closeAllDropdowns();

      if (aspect === "none") {
        updateNodeData(id, buildImageToolsResetCropPatch());
        return;
      }

      if (aspect === "custom" && !settings.customCropRatio) {
        return;
      }

      updateNodeData(id, {
        cropAspect: aspect,
        cropRect: buildCenteredCropRectForAspect(aspect),
        customCropRatio: settings.customCropRatio,
        cropOffsetX: 0,
        cropOffsetY: 0,
        isOutputStale: true,
        errorMessage: null,
      });
    },
    [
      buildCenteredCropRectForAspect,
      closeAllDropdowns,
      id,
      settings.customCropRatio,
      updateNodeData,
    ],
  );

  const updatePointerPosition = useCallback(
    (clientX: number, clientY: number): ImageToolsPointerPosition | null => {
      if (!displayBox || !transformedImageSize || !stageRef.current) {
        return null;
      }

      const stageRect = stageRef.current.getBoundingClientRect();
      const scaleX =
        stageSize.width > 0 ? stageRect.width / stageSize.width : 1;
      const scaleY =
        stageSize.height > 0 ? stageRect.height / stageSize.height : 1;
      const left = stageRect.left + displayBox.left * scaleX;
      const top = stageRect.top + displayBox.top * scaleY;
      const width = displayBox.width * scaleX;
      const height = displayBox.height * scaleY;
      const normalizedX = clamp((clientX - left) / width, 0, 1);
      const normalizedY = clamp((clientY - top) / height, 0, 1);

      return {
        normalizedX,
        normalizedY,
        pixelX: normalizedX * transformedImageSize.width,
        pixelY: normalizedY * transformedImageSize.height,
      };
    },
    [displayBox, stageSize.height, stageSize.width, transformedImageSize],
  );

  const commitDraftCropRect = useCallback(() => {
    const nextRect = draftCropRect;
    const dragState = cropDragState;

    setCropDragState(null);
    setDraftCropRect(null);

    if (!nextRect || !dragState) {
      return;
    }

    if (dragState.kind === "resize" && transformedImageSize) {
      updateNodeData(
        id,
        buildImageToolsCropRectPatch({
          rect: nextRect,
          customCropRatio: calculateImageToolsCropRectRatio({
            rect: nextRect,
            imageWidth: transformedImageSize.width,
            imageHeight: transformedImageSize.height,
          }),
        }),
      );
      return;
    }

    updateNodeData(id, {
      cropRect: nextRect,
      isOutputStale: true,
      errorMessage: null,
    });
  }, [cropDragState, draftCropRect, id, transformedImageSize, updateNodeData]);

  const startMoveDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!resolvedCropRect) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      const pointer = updatePointerPosition(event.clientX, event.clientY);

      if (!pointer) {
        return;
      }

      setCropDragState({
        kind: "move",
        startRect: resolvedCropRect,
        startPointer: {
          x: pointer.normalizedX,
          y: pointer.normalizedY,
        },
      });
      setDraftCropRect(null);
    },
    [resolvedCropRect, updatePointerPosition],
  );

  const startResizeDrag = useCallback(
    (handle: ImageToolsCropHandle) =>
      (event: React.PointerEvent<HTMLButtonElement>) => {
        if (!resolvedCropRect || !transformedImageSize || !cropFrameBox) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();

        const handleX =
          handle === "top-left" ||
          handle === "left-center" ||
          handle === "bottom-left"
            ? cropFrameBox.left
            : handle === "top-center" || handle === "bottom-center"
              ? cropFrameBox.left + cropFrameBox.width / 2
              : cropFrameBox.left + cropFrameBox.width;
        const handleY =
          handle === "top-left" ||
          handle === "top-center" ||
          handle === "top-right"
            ? cropFrameBox.top
            : handle === "left-center" || handle === "right-center"
              ? cropFrameBox.top + cropFrameBox.height / 2
              : cropFrameBox.top + cropFrameBox.height;

        const stageRect = stageRef.current?.getBoundingClientRect();
        const scaleX =
          stageRect && stageSize.width > 0
            ? stageRect.width / stageSize.width
            : 1;
        const scaleY =
          stageRect && stageSize.height > 0
            ? stageRect.height / stageSize.height
            : 1;
        const offsetXPx =
          stageRect && displayBox
            ? (event.clientX - stageRect.left - handleX * scaleX) *
              (transformedImageSize.width / (displayBox.width * scaleX))
            : 0;
        const offsetYPx =
          stageRect && displayBox
            ? (event.clientY - stageRect.top - handleY * scaleY) *
              (transformedImageSize.height / (displayBox.height * scaleY))
            : 0;

        setCropDragState({
          kind: "resize",
          handle,
          startRect: resolvedCropRect,
          pointerOffset: {
            x: offsetXPx,
            y: offsetYPx,
          },
        });
        setDraftCropRect(null);
      },
    [
      cropFrameBox,
      displayBox,
      resolvedCropRect,
      stageSize.height,
      stageSize.width,
      transformedImageSize,
    ],
  );

  const { fileInputProps, handleDrop, openFilePicker } =
    useCanvasLocalImageSource({
      onResolved: async ({ dataUrl, file }) => {
        updateNodeData(
          id,
          buildImageToolsLocalImagePatch({
            dataUrl,
            mimeType: file.type,
            bytes: file.size,
          }),
        );
        toast.success("Image Tools source image updated.");
      },
    });

  const runImageToolsWithSource = useCallback(
    async ({
      source,
      sourceMimeType,
    }: {
      source: string | null;
      sourceMimeType?: string | null;
    }) => {
      if (!source) {
        toast.error(MISSING_SOURCE_MESSAGE);
        return null;
      }

      updateNodeData(id, { errorMessage: null });
      let outputObjectUrl: string | null = null;

      const result = await runTask(
        async (run) =>
          await processImageToolsSource({
            source,
            sourceMimeType,
            settings: getNodeDataRecord(nodeData),
            signal: run.signal,
          }),
        {
          errorMessage: (error) =>
            error instanceof Error
              ? error.message
              : "Failed to export the processed image.",
          onSuccess: (result) => {
            revokeAllTrackedImageToolsObjectUrls();
            outputObjectUrl = createImageToolsObjectUrl(result.blob);
            outputObjectUrlsRef.current.add(outputObjectUrl);

            updateNodeData(
              id,
              buildImageToolsOutputPatch({
                imageUrl: outputObjectUrl,
                imageAsset: null,
                isFrozen,
                originalWidth: result.originalWidth,
                originalHeight: result.originalHeight,
                outputWidth: result.width,
                outputHeight: result.height,
                outputBytes: result.bytes,
                outputMimeType: result.mimeType,
                isPendingPersistentImageSrc: true,
              }),
            );
            triggerSuccessPulse();

            const archiveRunSeq = ++archiveRunSeqRef.current;
            const localObjectUrl = outputObjectUrl;
            const archiveFileName = `${nodeData.label ?? "Image Tools Output"}.${getImageToolsFileExtension(result.mimeType)}`;

            void (async () => {
              try {
                const archived = await archiveCanvasImageBlob({
                  blob: result.blob,
                  fileName: archiveFileName,
                  source: "tool_output",
                });
                if (
                  !isMountedRef.current ||
                  archiveRunSeqRef.current !== archiveRunSeq
                ) {
                  scheduleImageToolsObjectUrlRevoke(localObjectUrl);
                  return;
                }
                updateNodeData(
                  id,
                  buildImageToolsOutputPatch({
                    imageUrl: archived.imageUrl,
                    imageAsset: archived.imageAsset,
                    isFrozen,
                    originalWidth: result.originalWidth,
                    originalHeight: result.originalHeight,
                    outputWidth: result.width,
                    outputHeight: result.height,
                    outputBytes: result.bytes,
                    outputMimeType: result.mimeType,
                    isPendingPersistentImageSrc: false,
                  }),
                );
                scheduleImageToolsObjectUrlRevoke(localObjectUrl);
              } catch {
                if (
                  !isMountedRef.current ||
                  archiveRunSeqRef.current !== archiveRunSeq
                ) {
                  scheduleImageToolsObjectUrlRevoke(localObjectUrl);
                  return;
                }
                const fallbackDataUrl = await readImageToolsBlobAsDataUrl(
                  result.blob,
                );
                if (
                  !isMountedRef.current ||
                  archiveRunSeqRef.current !== archiveRunSeq
                ) {
                  scheduleImageToolsObjectUrlRevoke(localObjectUrl);
                  return;
                }
                updateNodeData(
                  id,
                  buildImageToolsOutputPatch({
                    imageUrl: fallbackDataUrl,
                    imageAsset: null,
                    isFrozen,
                    originalWidth: result.originalWidth,
                    originalHeight: result.originalHeight,
                    outputWidth: result.width,
                    outputHeight: result.height,
                    outputBytes: result.bytes,
                    outputMimeType: result.mimeType,
                    isPendingPersistentImageSrc: false,
                  }),
                );
                scheduleImageToolsObjectUrlRevoke(localObjectUrl);
              }
            })();
          },
          onError: (message) => {
            updateNodeData(id, { errorMessage: message });
            toast.error(message);
          },
          throwOnError: false,
        },
      );

      return outputObjectUrl ?? null;
    },
    [
      id,
      isFrozen,
      nodeData,
      revokeAllTrackedImageToolsObjectUrls,
      runTask,
      scheduleImageToolsObjectUrlRevoke,
      triggerSuccessPulse,
      updateNodeData,
    ],
  );

  const handleRunCurrentNode = useCallback(async () => {
    const existingInputs = collectExistingConnectedInputs({
      targetNodeId: id,
      nodes: getNodes(),
      edges: getEdges(),
    });
    const source = existingInputs.imageInput ?? localImage;

    return await runImageToolsWithSource({
      source,
      sourceMimeType: existingInputs.imageInput
        ? null
        : nodeData.localImageMimeType,
    });
  }, [
    getEdges,
    getNodes,
    id,
    localImage,
    nodeData.localImageMimeType,
    runImageToolsWithSource,
  ]);

  const handleRunToHere = useCallback(async (
    context: CanvasNodeRunContext = createCanvasNodeRunContext(id, "to-node"),
  ) => {
    const sourceEdges = getActiveCanvasEdges(getEdges()).filter(
      (edge) => edge.target === id && edge.targetHandle === "img-in",
    );
    let source: string | null = null;
    let sourceMimeType: string | null | undefined = null;

    if (sourceEdges.length > 0) {
      setEdges((edges) =>
        edges.map((edge) =>
          sourceEdges.some((sourceEdge) => sourceEdge.id === edge.id)
            ? { ...edge, data: { ...edge.data, isRunning: true } }
            : edge,
        ),
      );

      try {
        const nodesById = new Map(getNodes().map((node) => [node.id, node]));
        for (const edge of sourceEdges) {
          const sourceNode = nodesById.get(edge.source);
          const frozenOutput = getFrozenCanvasNodeOutput(
            sourceNode,
            edge.targetHandle,
          );
          const result =
            frozenOutput ?? (await runCanvasNode(edge.source, context));

          if (result) {
            source = result;
            break;
          }
        }
      } finally {
        setEdges((edges) =>
          edges.map((edge) =>
            sourceEdges.some((sourceEdge) => sourceEdge.id === edge.id)
              ? { ...edge, data: { ...edge.data, isRunning: false } }
              : edge,
          ),
        );
      }
    }

    if (!source) {
      source = localImage;
      sourceMimeType = nodeData.localImageMimeType;
    }

    return await runImageToolsWithSource({ source, sourceMimeType });
  }, [
    getEdges,
    getNodes,
    id,
    localImage,
    nodeData.localImageMimeType,
    runImageToolsWithSource,
    setEdges,
  ]);

  useEffect(() => {
    return registerCanvasNodeRunner(id, async (context) => {
      if (context.mode === "current") {
        return await handleRunCurrentNode();
      }

      const frozenOutput = getFrozenCanvasNodeOutput(
        { id, type: "imageTools", data: getNodeDataRecord(nodeData) },
        "img-in",
      );
      if (frozenOutput) {
        return frozenOutput;
      }

      return await handleRunToHere(context);
    });
  }, [handleRunCurrentNode, handleRunToHere, id, nodeData]);

  useEffect(() => {
    if (!activeSourceImage) {
      setSourceSize(null);
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const image = await loadImageElement(activeSourceImage);

        if (cancelled) {
          return;
        }

        setSourceSize({
          width: image.naturalWidth || image.width,
          height: image.naturalHeight || image.height,
        });
      } catch {
        if (!cancelled) {
          setSourceSize(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeSourceImage]);

  useEffect(() => {
    const element = stageRef.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }

    const measure = (entry?: ResizeObserverEntry) => {
      const width = entry?.contentRect.width ?? element.clientWidth;
      const height = entry?.contentRect.height ?? element.clientHeight;
      setStageSize({
        width,
        height,
      });
    };

    measure();
    const observer = new ResizeObserver((entries) => {
      measure(entries[0]);
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!cropDragState || !transformedImageSize) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const pointer = updatePointerPosition(event.clientX, event.clientY);

      if (!pointer) {
        return;
      }

      if (cropDragState.kind === "move") {
        const nextRect = moveImageToolsCropRect({
          rect: cropDragState.startRect,
          deltaX: pointer.normalizedX - cropDragState.startPointer.x,
          deltaY: pointer.normalizedY - cropDragState.startPointer.y,
        });

        setDraftCropRect(nextRect);
        return;
      }

      const nextRect = resizeImageToolsCropRect({
        rect: cropDragState.startRect,
        handle: cropDragState.handle,
        imageWidth: transformedImageSize.width,
        imageHeight: transformedImageSize.height,
        pointerX: pointer.pixelX,
        pointerY: pointer.pixelY,
        pointerOffsetX: cropDragState.pointerOffset.x,
        pointerOffsetY: cropDragState.pointerOffset.y,
      });

      setDraftCropRect(nextRect);
    };

    const handlePointerUp = () => {
      commitDraftCropRect();
    };

    const handlePointerCancel = () => {
      setCropDragState(null);
      setDraftCropRect(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [
    commitDraftCropRect,
    cropDragState,
    transformedImageSize,
    updatePointerPosition,
  ]);

  useCanvasNodeShortcuts({
    enabled: showNodeToolbar,
    shortcuts: [
      {
        matcher: CANVAS_ACTION_SHORTCUTS.runCurrent.matcher,
        action: () => {
          void handleRunCurrentNode();
        },
        disabled: isProcessing,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.upload.matcher,
        action: openFilePicker,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.view.matcher,
        action: () => openPreview(),
        disabled: !previewModalImage,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.freeze.matcher,
        action: handleToggleFreeze,
        disabled: !isFrozen && !canFreeze,
      },
      {
        matcher: CANVAS_ACTION_SHORTCUTS.delete.matcher,
        action: handleDelete,
      },
    ],
  });

  const cropControlLabel =
    settings.cropAspect === "none"
      ? "Crop"
      : getCropOptionLabel(settings.cropAspect);

  const imageToolsPreviewSlot = (
    <NodeMediaPreviewFrame
      className="relative h-full rounded-[22px] bg-[#171717]"
      data-canvas-node-image-tools-preview=""
    >
      <div
        ref={stageRef}
        data-canvas-node-image-tools-crop-stage=""
        className="absolute inset-3"
      >
        {displayPreviewImage ? (
          <>
            {hasFreshOutput ? (
              <div
                className="absolute inset-0"
                data-canvas-node-image-input-actions=""
              >
                <OptimizedImage
                  alt=""
                  draggable={false}
                  src={displayPreviewImage}
                  className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain"
                />
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    updateNodeData(id, {
                      isOutputStale: true,
                      ...(settings.cropAspect === "none" &&
                      transformedImageSize
                        ? {
                            cropAspect: "custom" as const,
                            cropRect: {
                              x: 0.1,
                              y: 0.1,
                              width: 0.8,
                              height: 0.8,
                            },
                            customCropRatio: null,
                          }
                        : {}),
                    });
                  }}
                  className="nodrag nopan absolute bottom-2 left-2 z-20 rounded-md border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md transition-colors hover:bg-black/85 hover:text-white"
                >
                  重新调整裁剪
                </button>
                <CanvasImageNodeInputActions
                  hasImage={Boolean(displayPreviewImage)}
                  canReplace={!isUsingConnectedInput}
                  canRemove={canManageLocalSourceImage}
                  disabled={isProcessing}
                  onUpload={openFilePicker}
                  onReplace={openFilePicker}
                  onRemove={handleRemoveSourceImage}
                  removeAriaLabel="移除原图"
                  className="absolute right-2 top-2"
                />
              </div>
            ) : displayBox && editablePreviewImage ? (
              <div
                className="absolute inset-0"
                data-canvas-node-image-input-actions=""
              >
                <OptimizedImage
                  alt=""
                  draggable={false}
                  src={editablePreviewImage}
                  className="pointer-events-none absolute select-none"
                  style={getImageToolsPreviewImageStyle({
                    displayBox,
                    rotation: settings.rotation,
                    flipX: settings.flipX,
                    flipY: settings.flipY,
                  })}
                />
                <CanvasImageNodeInputActions
                  hasImage={Boolean(editablePreviewImage)}
                  canReplace={!isUsingConnectedInput}
                  canRemove={canManageLocalSourceImage}
                  disabled={isProcessing}
                  onUpload={openFilePicker}
                  onReplace={openFilePicker}
                  onRemove={handleRemoveSourceImage}
                  removeAriaLabel="Remove source image"
                  className="absolute right-2 top-2"
                />
              </div>
            ) : null}

            {!hasFreshOutput && cropFrameBox && resolvedCropRect ? (
              <div
                data-canvas-node-image-tools-crop-overlay=""
                className="pointer-events-none absolute inset-0"
              >
                <div
                  className="absolute bg-black/50"
                  style={{
                    left: displayBox?.left ?? 0,
                    top: displayBox?.top ?? 0,
                    width: displayBox?.width ?? 0,
                    height: Math.max(
                      0,
                      cropFrameBox.top - (displayBox?.top ?? 0),
                    ),
                  }}
                />
                <div
                  className="absolute bg-black/50"
                  style={{
                    left: displayBox?.left ?? 0,
                    top: cropFrameBox.top,
                    width: Math.max(
                      0,
                      cropFrameBox.left - (displayBox?.left ?? 0),
                    ),
                    height: cropFrameBox.height,
                  }}
                />
                <div
                  className="absolute bg-black/50"
                  style={{
                    left: cropFrameBox.left + cropFrameBox.width,
                    top: cropFrameBox.top,
                    width: Math.max(
                      0,
                      (displayBox?.left ?? 0) +
                        (displayBox?.width ?? 0) -
                        (cropFrameBox.left + cropFrameBox.width),
                    ),
                    height: cropFrameBox.height,
                  }}
                />
                <div
                  className="absolute bg-black/50"
                  style={{
                    left: displayBox?.left ?? 0,
                    top: cropFrameBox.top + cropFrameBox.height,
                    width: displayBox?.width ?? 0,
                    height: Math.max(
                      0,
                      (displayBox?.top ?? 0) +
                        (displayBox?.height ?? 0) -
                        (cropFrameBox.top + cropFrameBox.height),
                    ),
                  }}
                />
                <div
                  className="absolute overflow-visible rounded-[10px] border-[2px] border-zinc-100/95 bg-transparent"
                  style={{
                    left: cropFrameBox.left,
                    top: cropFrameBox.top,
                    width: cropFrameBox.width,
                    height: cropFrameBox.height,
                  }}
                >
                  <div
                    className="pointer-events-auto absolute inset-0 cursor-move"
                    onPointerDown={startMoveDrag}
                  />

                  {CROP_HANDLES.map(
                    ({ handle, className, cursorClassName }) => (
                      <button
                        key={handle}
                        type="button"
                        aria-label={handle}
                        data-canvas-node-image-tools-crop-handle=""
                        className={cn(
                          "pointer-events-auto absolute h-3 w-3 rounded-full border border-[#0f0f0f] bg-white",
                          className,
                          cursorClassName,
                        )}
                        onPointerDown={startResizeDrag(handle)}
                      />
                    ),
                  )}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            data-canvas-node-image-tools-empty-state=""
            className="h-full w-full overflow-hidden rounded-[22px] transition-opacity hover:opacity-90"
            onClick={openFilePicker}
          >
            <CanvasImageNodeEmptyState label="Upload, drop, paste, or connect an image" />
          </button>
        )}

        {isProcessing ? (
          <NodeLoadingState
            label={
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
                <Loader size={16} className="animate-spin text-indigo-300" />
                <span>Processing image</span>
              </div>
            }
          />
        ) : null}
      </div>
    </NodeMediaPreviewFrame>
  );

  const imageToolsPrimaryControlsSlot = (
    <div
      data-canvas-node-image-tools-primary-controls=""
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_36px_100px] items-center gap-2.5 overflow-hidden"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <NodePillControlGroup className="shrink-0">
          <div className="relative min-w-0" ref={cropDropdown.triggerRef}>
            <NodePillSelect
              label={cropControlLabel}
              ariaLabel={cropControlLabel}
              onClick={() => {
                cropDropdown.toggle();
                maxSideDropdown.close();
                formatDropdown.close();
              }}
              active={cropDropdown.isOpen}
              className="w-[108px]"
            />

            <ImageToolsDropdownMenu
              isOpen={cropDropdown.isOpen}
              position={cropDropdown.position}
              menuRef={cropDropdown.menuRef}
              widthClassName="w-[132px]"
              options={CROP_OPTIONS.map((aspect) => ({
                key: aspect,
                label: getCropOptionLabel(aspect),
                active: settings.cropAspect === aspect,
                disabled: aspect === "custom" && !settings.customCropRatio,
                onSelect: () => selectCropAspect(aspect),
              }))}
            />
          </div>
        </NodePillControlGroup>

        <NodePillControlGroup className="h-9 shrink-0 gap-0 overflow-hidden rounded-full bg-[#242424]">
          <NodePillIconButton
            icon={RotateCcw}
            ariaLabel="Rotate left"
            title="Rotate left"
            className="bg-transparent hover:bg-[#2e2e2e]"
            onClick={() =>
              applyTransformPatch({
                rotation: normalizeImageToolsRotation(settings.rotation - 90),
              })
            }
          />
          <NodePillIconButton
            icon={RotateCw}
            ariaLabel="Rotate right"
            title="Rotate right"
            className="bg-transparent hover:bg-[#2e2e2e]"
            onClick={() =>
              applyTransformPatch({
                rotation: normalizeImageToolsRotation(settings.rotation + 90),
              })
            }
          />
        </NodePillControlGroup>

        <NodePillControlGroup className="h-9 shrink-0 gap-0 overflow-hidden rounded-full bg-[#242424]">
          <NodePillIconButton
            icon={FlipHorizontal}
            ariaLabel="Flip horizontal"
            title="Flip horizontal"
            active={settings.flipX}
            className="bg-transparent hover:bg-[#2e2e2e]"
            onClick={() => applyTransformPatch({ flipX: !settings.flipX })}
          />
          <NodePillIconButton
            icon={FlipVertical}
            ariaLabel="Flip vertical"
            title="Flip vertical"
            active={settings.flipY}
            className="bg-transparent hover:bg-[#2e2e2e]"
            onClick={() => applyTransformPatch({ flipY: !settings.flipY })}
          />
        </NodePillControlGroup>
      </div>

      <div aria-hidden="true" className="h-9 w-9" />
      <div aria-hidden="true" className="h-9 w-[100px]" />
    </div>
  );

  const imageToolsSecondaryControlsSlot = (
    <div
      data-canvas-node-image-tools-secondary-controls=""
      className="grid min-w-0 grid-cols-[108px_92px_minmax(150px,1fr)_36px_100px] items-center gap-2.5"
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="relative min-w-0 flex-1"
            ref={maxSideDropdown.triggerRef}
          >
            <NodePillSelect
              label={
                maxSideControlValue === "original"
                  ? "Original"
                  : maxSideControlValue === "custom"
                    ? "Custom"
                    : `${maxSideControlValue}px`
              }
              ariaLabel="Max side"
              onClick={() => {
                maxSideDropdown.toggle();
                cropDropdown.close();
                formatDropdown.close();
              }}
              active={maxSideDropdown.isOpen}
              className="w-full"
            />

            <ImageToolsDropdownMenu
              isOpen={maxSideDropdown.isOpen}
              position={maxSideDropdown.position}
              menuRef={maxSideDropdown.menuRef}
              widthClassName="w-[148px]"
              options={[
                ...MAX_SIDE_PRESETS.map((value) => ({
                  key: String(value),
                  label: `${value}px`,
                  active: settings.maxSide === value,
                  onSelect: () => {
                    closeAllDropdowns();
                    updateSettings({ maxSide: value });
                  },
                })),
                {
                  key: "original",
                  label: "Original",
                  active: settings.maxSide === "original",
                  onSelect: () => {
                    closeAllDropdowns();
                    updateSettings({ maxSide: "original" });
                  },
                },
                {
                  key: "custom",
                  label: "Custom",
                  active: maxSideControlValue === "custom",
                  onSelect: () => {
                    closeAllDropdowns();
                    updateSettings({
                      maxSide:
                        settings.maxSide === "original"
                          ? IMAGE_TOOLS_DEFAULTS.maxSide
                          : settings.maxSide,
                    });
                  },
                },
              ]}
            />
          </div>

          {maxSideControlValue === "custom" ? (
            <NodePillInput
              aria-label="Custom max side"
              className="w-[92px] px-0 text-center text-[14px]"
              inputMode="numeric"
              min={64}
              max={4096}
              step={1}
              type="number"
              value={settings.maxSide === "original" ? 2048 : settings.maxSide}
              onChange={(event) =>
                updateSettings({ maxSide: Number(event.target.value) })
              }
            />
          ) : null}
        </div>
      </div>

      <div className="min-w-0">
        <div className="relative min-w-0" ref={formatDropdown.triggerRef}>
          <NodePillSelect
            label={
              settings.outputFormat === "auto"
                ? "Auto"
                : settings.outputFormat.toUpperCase()
            }
            ariaLabel="Format"
            onClick={() => {
              formatDropdown.toggle();
              cropDropdown.close();
              maxSideDropdown.close();
            }}
            active={formatDropdown.isOpen}
            className="w-full"
          />

          <ImageToolsDropdownMenu
            isOpen={formatDropdown.isOpen}
            position={formatDropdown.position}
            menuRef={formatDropdown.menuRef}
            widthClassName="w-[118px]"
            options={FORMAT_OPTIONS.map((format) => ({
              key: format,
              label: format === "auto" ? "Auto" : format.toUpperCase(),
              active: settings.outputFormat === format,
              onSelect: () => {
                closeAllDropdowns();
                updateSettings({ outputFormat: format });
              },
            }))}
          />
        </div>
      </div>

      <div className="min-w-0">
        <NodePillRange
          aria-label="Quality"
          aria-disabled={!isQualityEnabled}
          disabled={!isQualityEnabled}
          title={
            isQualityEnabled
              ? `Quality ${settings.quality}`
              : "Quality is available for JPEG and WEBP exports."
          }
          label={isQualityEnabled ? `Quality ${settings.quality}` : "Quality"}
          min={60}
          max={100}
          value={settings.quality}
          onChange={(event) =>
            updateSettings({ quality: Number(event.target.value) })
          }
          inputClassName="canvas-node-pill-range-track"
          className={cn(
            "w-full",
            !isQualityEnabled &&
              "pointer-events-none bg-[#232323] text-zinc-600 hover:bg-[#232323] focus-within:bg-[#232323] focus-within:ring-0",
          )}
        />
      </div>

      <div data-canvas-node-image-tools-reset-actions="" className="shrink-0">
        <NodePillIconButton
          icon={Undo2}
          ariaLabel="Reset all"
          title="Reset all"
          onClick={() => {
            closeAllDropdowns();
            updateNodeData(id, buildImageToolsResetPatch());
          }}
        />
      </div>

      <NodePillRunButton
        isRunning={isProcessing}
        canRun={hasRunnableImageSource}
        disabledReason={runDisabledReason}
        onRun={() => {
          void handleRunToHere();
        }}
        onCancel={runLifecycle.cancelActiveRun}
        runningLabel="Running"
        title={CANVAS_ACTION_SHORTCUTS.runToHere.description}
        className="w-[100px]"
      />
    </div>
  );

  return (
    <div
      className="pointer-events-auto relative group/node"
      data-testid="canvas-node-image-tools"
    >
      <NodeFloatingToolbar
        isVisible={showNodeToolbar}
        offset={36}
        contentClassName="bg-zinc-900/90"
      >
        <NodePrimaryToolbarActions
          onRunCurrent={() => {
            void handleRunCurrentNode();
          }}
          isRunning={isProcessing}
          onCancelRun={runLifecycle.cancelActiveRun}
          runDisabled={isProcessing}
          isFrozen={isFrozen}
          canFreeze={canFreeze}
          onToggleFreeze={handleToggleFreeze}
          extraActions={
            <>
              <NodeToolbarAction
                icon={Upload}
                label={CANVAS_ACTION_SHORTCUTS.upload.label}
                shortcut={CANVAS_ACTION_SHORTCUTS.upload.key}
                onClick={openFilePicker}
              />
              <NodeToolbarAction
                icon={Maximize2}
                label={CANVAS_ACTION_SHORTCUTS.view.label}
                shortcut={CANVAS_ACTION_SHORTCUTS.view.key}
                onClick={() => openPreview()}
                disabled={!previewModalImage}
              />
            </>
          }
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      </NodeFloatingToolbar>

      <input {...fileInputProps} />

      <MediaToolNodeTemplate
        title={title}
        icon={SlidersHorizontal}
        tone="utility"
        selected={selected}
        titlePlacement="outside"
        hideHeader
        borderless
        titleOverlay={
          <NodeOutsideTitle
            titleState={titleState}
            icon={SlidersHorizontal}
            data-canvas-node-image-tools-title=""
          />
        }
        className="overflow-visible !border-0 !bg-transparent outline-none"
        bodyClassName="overflow-visible"
        bodyProps={{
          onDragOver: (event) => {
            event.preventDefault();
          },
          onDrop: handleDrop,
        }}
        bodyTestId="canvas-node-image-tools-body"
        handles={
          <>
            <CanvasPortHandle
              role="target"
              id="img-in"
              position={Position.Left}
              kind="image"
            />
            <CanvasPortHandle
              role="source"
              id="img-out"
              position={Position.Right}
              kind="image"
            />
          </>
        }
        status={nodeStatus}
      >
        <div className="relative">
          <div
            data-canvas-node-image-tools-card=""
            className={cn(
              "relative grid h-[600px] w-[600px] grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-[28px] border-[2px] bg-[#181818] transition-[border-color] duration-500",
              selected ? "border-[var(--canvas-accent)]" : "border-[#2a2a2a]",
            )}
          >
            <div
              data-canvas-node-image-tools-preview-rail=""
              className="relative min-h-0 px-5 pt-5"
            >
              {imageToolsPreviewSlot}
            </div>

            <div className="shrink-0 space-y-2.5 px-5 pb-4 pt-2.5">
              {imageToolsMetadataSegments.length > 0 ? (
                <div
                  data-canvas-node-image-tools-metadata=""
                  className="flex min-h-5 min-w-0 max-w-full items-center gap-x-2 overflow-hidden px-1 text-[10px] font-medium text-zinc-500"
                >
                  {imageToolsMetadataSegments.map((segment, index) => (
                    <React.Fragment key={`${segment}-${index}`}>
                      {index > 0 ? (
                        <span
                          className="shrink-0 text-zinc-600/80"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "truncate whitespace-nowrap",
                          index === 0 &&
                            "text-[9px] uppercase tracking-[0.08em] text-zinc-400",
                        )}
                      >
                        {segment}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              ) : null}

              {imageToolsProcessingLimitHint ? (
                <div
                  data-canvas-node-image-tools-limit-hint=""
                  title={imageToolsProcessingLimitHint.summary}
                  className="min-h-4 min-w-0 truncate px-1 text-[10px] font-medium text-zinc-500"
                >
                  {imageToolsProcessingLimitHint.summary}
                </div>
              ) : null}

              <div
                data-canvas-node-image-tools-controls=""
                className="pointer-events-auto min-w-0"
              >
                {imageToolsPrimaryControlsSlot}
              </div>

              {imageToolsSecondaryControlsSlot}
            </div>
          </div>

          {showSuccessPulse ? (
            <div
              key={successPulseToken}
              aria-hidden="true"
              data-canvas-node-success-pulse=""
              style={
                {
                  "--canvas-success-pulse-duration": `${SUCCESS_PULSE_DURATION_MS}ms`,
                  "--canvas-success-pulse-radius": "28px",
                } as React.CSSProperties
              }
              className="pointer-events-none absolute inset-0 z-10 rounded-[28px]"
            >
              <div
                data-canvas-node-success-pulse-glow=""
                className="absolute inset-0 rounded-[inherit]"
              />
              <div
                data-canvas-node-success-pulse-beam=""
                className="absolute inset-0 rounded-[inherit]"
              />
            </div>
          ) : null}
        </div>
      </MediaToolNodeTemplate>

      <NodeImagePreviewModal
        isOpen={isPreviewOpen}
        imageSrc={previewModalImage}
        title={title}
        onClose={closePreview}
      />
    </div>
  );
}

export default React.memo(ImageToolsNode);
