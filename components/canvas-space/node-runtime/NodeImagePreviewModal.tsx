"use client";

import dynamic from "next/dynamic";
import type CanvasImagePreviewModalComponent from "@/components/canvas-space/CanvasImagePreviewModal";
import type { AnnotationExportMetadata } from "@/components/canvas-space/CanvasImagePreviewModal";
import type { CanvasImagePreviewMode } from "@/components/canvas-space/node-runtime/useCanvasImagePreviewState";

type CanvasImagePreviewModalComponentProps = Parameters<
  typeof CanvasImagePreviewModalComponent
>[0];

const CanvasImagePreviewModal =
  dynamic<CanvasImagePreviewModalComponentProps>(
    () => import("@/components/canvas-space/CanvasImagePreviewModal"),
    { ssr: false }
  );

type NodeImagePreviewModalProps = {
  isOpen: boolean;
  imageSrc: string | null;
  title: string;
  initialMode?: CanvasImagePreviewMode;
  onClose: () => void;
  onSaveAnnotatedImage?: (
    imageDataUrl: string,
    metadata: AnnotationExportMetadata,
  ) => void;
  onCreateAnnotatedNode?: (
    imageDataUrl: string,
    metadata: AnnotationExportMetadata,
  ) => void;
};

export function NodeImagePreviewModal({
  isOpen,
  imageSrc,
  title,
  initialMode,
  onClose,
  onSaveAnnotatedImage,
  onCreateAnnotatedNode,
}: NodeImagePreviewModalProps) {
  if (!isOpen || !imageSrc) {
    return null;
  }

  return (
    <CanvasImagePreviewModal
      imageSrc={imageSrc}
      title={title}
      initialMode={initialMode}
      onClose={onClose}
      onSaveAnnotatedImage={onSaveAnnotatedImage}
      onCreateAnnotatedNode={onCreateAnnotatedNode}
    />
  );
}

export type { AnnotationExportMetadata };
