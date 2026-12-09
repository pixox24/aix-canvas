"use client";

import {
  useCallback,
  useRef,
  type ChangeEvent,
  type DragEvent,
  type RefObject,
} from "react";
import { toast } from "sonner";
import type { CanvasImageAssetRef } from "@/lib/canvas-space/image-assets";
import {
  findFirstImageFile,
  validateCanvasImageImportFile,
} from "@/lib/canvas-space/image-import";
import { archiveCanvasImageBlob } from "@/lib/canvas-space/archive-image.client";
import { getInputUploadAccept } from "@/lib/upload-validation";

export const CANVAS_IMAGE_UPLOAD_ACCEPT = getInputUploadAccept("image");

export function readCanvasImageFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Failed to read image file."));
    };
    reader.readAsDataURL(file);
  });
}

export function useCanvasLocalImageSource({
  fileInputRef,
  onResolved,
  onError,
}: {
  fileInputRef?: RefObject<HTMLInputElement>;
  onResolved: (resolved: {
    dataUrl: string;
    file: File;
    imageAsset?: CanvasImageAssetRef | null;
  }) => void | Promise<void>;
  onError?: (message: string, error: unknown) => void;
}) {
  const ownedFileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = fileInputRef ?? ownedFileInputRef;

  const openFilePicker = useCallback(() => {
    inputRef.current?.click();
  }, [inputRef]);

  const applyLocalImageFile = useCallback(
    async (file: File) => {
      try {
        const validation = validateCanvasImageImportFile(file);
        if (!validation.ok) {
          toast.error(validation.message);
          onError?.(validation.message, new Error(validation.message));
          return null;
        }

        let resolvedUrl: string;
        let resolvedAsset: CanvasImageAssetRef | null = null;
        try {
          const archived = await archiveCanvasImageBlob({
            blob: file,
            fileName: file.name,
            source: "upload",
          });
          resolvedUrl = archived.imageUrl;
          resolvedAsset = archived.imageAsset;
        } catch {
          resolvedUrl = await readCanvasImageFileAsDataUrl(file);
        }

        await onResolved({
          dataUrl: resolvedUrl,
          file,
          imageAsset: resolvedAsset,
        });
        return resolvedUrl;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to read image file.";
        toast.error(message);
        onError?.(message, error);
        return null;
      } finally {
        if (inputRef.current) {
          inputRef.current.value = "";
        }
      }
    },
    [inputRef, onError, onResolved]
  );

  const handleFileUpload = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        void applyLocalImageFile(file);
      }
    },
    [applyLocalImageFile]
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const file = findFirstImageFile(event.dataTransfer.files);
      if (file) {
        void applyLocalImageFile(file);
      }
    },
    [applyLocalImageFile]
  );

  return {
    fileInputRef: inputRef,
    openFilePicker,
    applyLocalImageFile,
    handleFileUpload,
    handleDrop,
    fileInputProps: {
      ref: inputRef,
      accept: CANVAS_IMAGE_UPLOAD_ACCEPT,
      className: "hidden",
      type: "file",
      onChange: handleFileUpload,
    },
  };
}
