import {
  assertSafeRemoteImageUrl,
  createSafeOutboundFetch,
} from "@/lib/ai/ssrf-guard";

const MAX_INPUT_IMAGE_BYTES = 12 * 1024 * 1024; // 12MB
const REMOTE_FETCH_TIMEOUT_MS = 15_000;

const ALLOWED_SERVER_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
]);

export type DecodedImageInput = {
  bytes: Uint8Array;
  mediaType: string;
};

function normalizeAndAssertRasterMimeType(rawMime: string): string {
  const normalized = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalized === "image/jpg") {
    return "image/jpeg";
  }
  if (!ALLOWED_SERVER_IMAGE_MIME_TYPES.has(normalized)) {
    throw new Error(
      `不支持或受限的输入图片类型（${normalized || "unknown"}），请使用 PNG / JPG / WEBP / GIF 位图。`
    );
  }
  return normalized;
}

export function decodeDataUrlImage(
  dataUrl: string,
  maxBytes = MAX_INPUT_IMAGE_BYTES
): DecodedImageInput {
  const trimmed = dataUrl.trim();
  const commaIndex = trimmed.indexOf(",");
  if (commaIndex === -1 || !trimmed.slice(0, 5).toLowerCase().startsWith("data:")) {
    throw new Error("无效的图片 Data URL 格式。");
  }

  const header = trimmed.slice(5, commaIndex);
  const parts = header.split(";").map((part) => part.trim()).filter(Boolean);
  const isBase64 = parts.some((part) => part.toLowerCase() === "base64");
  if (!isBase64 || !parts[0]) {
    throw new Error("无效的图片 Data URL 格式。");
  }

  const mediaType = normalizeAndAssertRasterMimeType(parts[0]);
  const base64 = trimmed.slice(commaIndex + 1).replace(/\s+/g, "");
  if (!base64 || !/^[a-zA-Z0-9+/=]+$/.test(base64)) {
    throw new Error("无效的图片 Data URL 格式。");
  }

  const maxBase64Chars = Math.ceil((maxBytes * 4) / 3) + 8;
  if (base64.length > maxBase64Chars) {
    throw new Error(
      `输入图片过大（上限 ${Math.round(maxBytes / (1024 * 1024))}MB）。`
    );
  }

  const buffer = Buffer.from(base64, "base64");
  if (buffer.byteLength === 0) {
    throw new Error("输入图片为空。");
  }
  if (buffer.byteLength > maxBytes) {
    throw new Error(
      `输入图片过大（上限 ${Math.round(maxBytes / (1024 * 1024))}MB）。`
    );
  }

  return {
    bytes: new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength),
    mediaType,
  };
}

export async function readBoundedResponseBytes(
  response: Response,
  maxBytes = MAX_INPUT_IMAGE_BYTES
): Promise<Uint8Array> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await response.body?.cancel().catch(() => {});
      throw new Error(
        `远程输入图片过大（上限 ${Math.round(maxBytes / (1024 * 1024))}MB）。`
      );
    }
  }

  if (!response.body) {
    throw new Error("远程输入图片为空。");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(
          `远程输入图片过大（上限 ${Math.round(maxBytes / (1024 * 1024))}MB）。`
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new Error("远程输入图片为空。");
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function resolveServerImageInput(
  source: string,
  signal?: AbortSignal,
  options?: {
    maxBytes?: number;
    fetchImpl?: typeof globalThis.fetch;
    skipDnsLookup?: boolean;
  }
): Promise<DecodedImageInput> {
  const maxBytes = options?.maxBytes ?? MAX_INPUT_IMAGE_BYTES;
  const trimmed = source.trim();
  if (!trimmed) {
    throw new Error("缺少输入图片。");
  }

  if (trimmed.toLowerCase().startsWith("data:")) {
    return decodeDataUrlImage(trimmed, maxBytes);
  }

  const safeUrl = await assertSafeRemoteImageUrl(trimmed, {
    skipDnsLookup: options?.skipDnsLookup,
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REMOTE_FETCH_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener("abort", onParentAbort, { once: true });

  const safeFetch =
    options?.fetchImpl ??
    createSafeOutboundFetch({
      allowLocalUrls: false,
      requireHttps: true,
    });

  try {
    const response = await safeFetch(safeUrl.toString(), {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`下载远程输入图片失败（HTTP ${response.status}）。`);
    }

    const contentType =
      response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ??
      "image/png";
    const mediaType = normalizeAndAssertRasterMimeType(contentType);
    const bytes = await readBoundedResponseBytes(response, maxBytes);

    return {
      bytes,
      mediaType,
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onParentAbort);
  }
}
