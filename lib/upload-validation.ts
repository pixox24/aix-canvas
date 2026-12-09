const MB_IN_BYTES = 1024 * 1024;

export const ALLOWED_IMAGE_INPUT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const ALLOWED_VIDEO_INPUT_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

export const MAX_IMAGE_INPUT_UPLOAD_BYTES = 10 * MB_IN_BYTES;
export const MAX_VIDEO_INPUT_UPLOAD_BYTES = 30 * MB_IN_BYTES;

export type InputUploadKind = "image" | "video";

type UploadLike = {
  name?: string;
  size: number;
  type: string;
};

export function formatUploadSize(bytes: number) {
  const sizeInMb = bytes / MB_IN_BYTES;
  return Number.isInteger(sizeInMb) ? `${sizeInMb}MB` : `${sizeInMb.toFixed(1)}MB`;
}

export function getAllowedMimeTypesForInputKind(kind: InputUploadKind) {
  return kind === "image"
    ? [...ALLOWED_IMAGE_INPUT_MIME_TYPES]
    : [...ALLOWED_VIDEO_INPUT_MIME_TYPES];
}

export function getInputUploadAccept(kind: InputUploadKind) {
  return getAllowedMimeTypesForInputKind(kind).join(",");
}

export function getMaxUploadBytesForInputKind(kind: InputUploadKind) {
  return kind === "image"
    ? MAX_IMAGE_INPUT_UPLOAD_BYTES
    : MAX_VIDEO_INPUT_UPLOAD_BYTES;
}

export function getInputUploadLimitLabel(kind: InputUploadKind) {
  return formatUploadSize(getMaxUploadBytesForInputKind(kind));
}

export function getAllowedUploadFormatsLabel(kind: InputUploadKind) {
  return kind === "image" ? "JPG, PNG, WEBP, GIF" : "MP4, WEBM, MOV";
}

export function inferInputUploadKind(mimeType: string): InputUploadKind | null {
  if ((ALLOWED_IMAGE_INPUT_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return "image";
  }

  if ((ALLOWED_VIDEO_INPUT_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return "video";
  }

  return null;
}

export function validateInputResourceFile(file: UploadLike) {
  if (file.size <= 0) {
    throw new Error("Uploaded file is empty.");
  }

  const mimeType = file.type.trim().toLowerCase();

  if (!mimeType) {
    throw new Error(
      "Unable to determine file type. Please upload a standard image or video file."
    );
  }

  const kind = inferInputUploadKind(mimeType);

  if (!kind) {
    throw new Error(
      "Unsupported file type. Allowed formats: JPG, PNG, WEBP, GIF, MP4, WEBM, MOV."
    );
  }

  const maxSizeBytes = getMaxUploadBytesForInputKind(kind);

  if (file.size > maxSizeBytes) {
    throw new Error(
      `${kind === "image" ? "Image" : "Video"} files must be ${formatUploadSize(maxSizeBytes)} or smaller.`
    );
  }

  return {
    kind,
    mimeType,
    maxSizeBytes,
  };
}
