const ZIP_LOCAL_FILE_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIR_SIG = 0x06054b50;
const ZIP_UTF8_FLAG = 0x0800;

export const MAX_ZIP_ENTRIES = 2_000;
export const MAX_ZIP_SINGLE_ENTRY_BYTES = 64 * 1024 * 1024; // 64MB per entry
export const MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024; // 1GB total

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let crc = i;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

export function updateCrc32(crc: number, chunk: Uint8Array): number {
  let current = crc >>> 0;
  for (let i = 0; i < chunk.byteLength; i += 1) {
    current = CRC32_TABLE[(current ^ chunk[i]!) & 0xff]! ^ (current >>> 8);
  }
  return current >>> 0;
}

export function computeBytesCrc32(bytes: Uint8Array): number {
  return (updateCrc32(0xffffffff, bytes) ^ 0xffffffff) >>> 0;
}

export async function computeBlobCrc32(blob: Blob): Promise<number> {
  if (typeof blob.stream === "function") {
    const reader = blob.stream().getReader();
    let crc = 0xffffffff;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          crc = updateCrc32(crc, value);
        }
      }
    } finally {
      reader.releaseLock();
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  const buffer = await blob.arrayBuffer();
  return computeBytesCrc32(new Uint8Array(buffer));
}

export function assertSafeZipEntryPath(rawPath: string): string {
  const normalized = rawPath.trim().replace(/\\/g, "/");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized.includes("\0") ||
    /[\u0000-\u001F\u007F]/.test(normalized)
  ) {
    throw new Error(`压缩包包含非法路径项：${rawPath}`);
  }

  const segments = normalized.split("/");
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") {
      throw new Error(`压缩包包含受限的相对路径跳转：${rawPath}`);
    }
  }

  return normalized;
}

export type ZipArchiveWriteEntry = {
  path: string;
  data: Uint8Array | Blob;
};

function encodeDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = Math.floor(date.getUTCSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Builds a standard PKZIP 2.0 archive `Blob` using Store (`method = 0`) mode so
 * existing IndexedDB raster `Blob` handles are referenced directly in `new Blob(parts)`
 * without Base64 expansion or copying all image buffers into V8 heap at once.
 */
export async function createZipArchiveBlob(
  entries: readonly ZipArchiveWriteEntry[],
  createdAt = new Date()
): Promise<Blob> {
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`导出项目包含过多文件项（超过 ${MAX_ZIP_ENTRIES} 项上限）。`);
  }

  const encoder = new TextEncoder();
  const { dosTime, dosDate } = encodeDosDateTime(createdAt);
  const blobParts: BlobPart[] = [];
  const centralDirParts: Uint8Array[] = [];
  const seenPaths = new Set<string>();

  let currentOffset = 0;
  let centralDirByteLength = 0;

  for (const entry of entries) {
    const safePath = assertSafeZipEntryPath(entry.path);
    if (seenPaths.has(safePath)) {
      throw new Error(`压缩包存在重复路径：${safePath}`);
    }
    seenPaths.add(safePath);

    const nameBytes = encoder.encode(safePath);
    const rawData = entry.data;
    const byteLength =
      rawData instanceof Uint8Array ? rawData.byteLength : rawData.size;

    if (byteLength > 0xffffffff) {
      throw new Error(`单个资源超过 ZIP 4GB 上限：${safePath}`);
    }

    const crc32 =
      rawData instanceof Uint8Array
        ? computeBytesCrc32(rawData)
        : await computeBlobCrc32(rawData);

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, ZIP_LOCAL_FILE_HEADER_SIG, true);
    localView.setUint16(4, 20, true); // version needed to extract (2.0)
    localView.setUint16(6, ZIP_UTF8_FLAG, true); // general purpose bit flag (UTF-8)
    localView.setUint16(8, 0, true); // compression method: 0 (Store)
    localView.setUint16(10, dosTime, true);
    localView.setUint16(12, dosDate, true);
    localView.setUint32(14, crc32, true);
    localView.setUint32(18, byteLength, true); // compressed size
    localView.setUint32(22, byteLength, true); // uncompressed size
    localView.setUint16(26, nameBytes.byteLength, true);
    localView.setUint16(28, 0, true); // extra field length
    localHeader.set(nameBytes, 30);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, ZIP_CENTRAL_DIR_HEADER_SIG, true);
    centralView.setUint16(4, 20, true); // version made by
    centralView.setUint16(6, 20, true); // version needed
    centralView.setUint16(8, ZIP_UTF8_FLAG, true);
    centralView.setUint16(10, 0, true); // Store
    centralView.setUint16(12, dosTime, true);
    centralView.setUint16(14, dosDate, true);
    centralView.setUint32(16, crc32, true);
    centralView.setUint32(20, byteLength, true);
    centralView.setUint32(24, byteLength, true);
    centralView.setUint16(28, nameBytes.byteLength, true);
    centralView.setUint16(30, 0, true); // extra length
    centralView.setUint16(32, 0, true); // comment length
    centralView.setUint16(34, 0, true); // disk number start
    centralView.setUint16(36, 0, true); // internal file attrs
    centralView.setUint32(38, 0, true); // external file attrs
    centralView.setUint32(42, currentOffset, true); // local header offset
    centralHeader.set(nameBytes, 46);

    blobParts.push(localHeader as BlobPart);
    blobParts.push(
      rawData instanceof Uint8Array
        ? (new Uint8Array(rawData) as BlobPart)
        : rawData
    );
    centralDirParts.push(centralHeader);

    currentOffset += localHeader.byteLength + byteLength;
    centralDirByteLength += centralHeader.byteLength;
  }

  for (const part of centralDirParts) {
    blobParts.push(part as BlobPart);
  }

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, ZIP_END_OF_CENTRAL_DIR_SIG, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralDirByteLength, true);
  eocdView.setUint32(16, currentOffset, true);
  eocdView.setUint16(20, 0, true);
  blobParts.push(eocd);

  return new Blob(blobParts, { type: "application/zip" });
}

export async function isZipArchiveBlob(blob: Blob): Promise<boolean> {
  if (blob.size < 22) {
    return false;
  }
  const magicBuf = await blob.slice(0, 4).arrayBuffer();
  if (magicBuf.byteLength < 4) {
    return false;
  }
  const sig = new DataView(magicBuf).getUint32(0, true);
  return (
    sig === ZIP_LOCAL_FILE_HEADER_SIG || sig === ZIP_END_OF_CENTRAL_DIR_SIG
  );
}

async function inflateRawBounded(
  compressedBlob: Blob,
  expectedUncompressedBytes: number,
  maxBytes: number
): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前运行环境不支持 Deflate 压缩流解压。");
  }

  const stream = compressedBlob
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(
          `压缩包内单个文件解压后体积超过安全上限（${Math.round(
            maxBytes / (1024 * 1024)
          )}MB）。`
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (expectedUncompressedBytes > 0 && total !== expectedUncompressedBytes) {
    throw new Error("压缩包条目解压后长度与头部声明不一致，文件可能已损坏。");
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export type ZipArchiveReadEntry = {
  path: string;
  uncompressedSize: number;
  crc32: number;
  readBlob: (mimeType?: string, maxBytes?: number) => Promise<Blob>;
  readText: (maxBytes?: number) => Promise<string>;
};

/**
 * Parses the PKZIP Central Directory from the tail of `zipBlob` without loading
 * the entire archive into memory, returning lazy `Blob` slice readers per entry.
 */
export async function readZipArchiveEntries(
  zipBlob: Blob
): Promise<Map<string, ZipArchiveReadEntry>> {
  if (!(await isZipArchiveBlob(zipBlob))) {
    throw new Error("无效的 ZIP 压缩包文件头。");
  }

  const tailLength = Math.min(zipBlob.size, 65_557);
  const tailOffset = zipBlob.size - tailLength;
  const tailBytes = new Uint8Array(
    await zipBlob.slice(tailOffset, zipBlob.size).arrayBuffer()
  );
  const tailView = new DataView(
    tailBytes.buffer,
    tailBytes.byteOffset,
    tailBytes.byteLength
  );

  let eocdPos = -1;
  for (let i = tailBytes.byteLength - 22; i >= 0; i -= 1) {
    if (tailView.getUint32(i, true) === ZIP_END_OF_CENTRAL_DIR_SIG) {
      eocdPos = i;
      break;
    }
  }

  if (eocdPos < 0) {
    throw new Error("未找到有效的 ZIP 目录结尾记录（不支持 ZIP64 超大归档）。");
  }

  const totalEntries = tailView.getUint16(eocdPos + 10, true);
  const centralDirSize = tailView.getUint32(eocdPos + 12, true);
  const centralDirOffset = tailView.getUint32(eocdPos + 16, true);

  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`压缩包文件项数量超过安全上限（最多 ${MAX_ZIP_ENTRIES} 项）。`);
  }

  if (
    centralDirOffset + centralDirSize > zipBlob.size ||
    centralDirSize > 32 * 1024 * 1024
  ) {
    throw new Error("压缩包中央目录越界或已损坏。");
  }

  const cdBytes = new Uint8Array(
    await zipBlob
      .slice(centralDirOffset, centralDirOffset + centralDirSize)
      .arrayBuffer()
  );
  const cdView = new DataView(
    cdBytes.buffer,
    cdBytes.byteOffset,
    cdBytes.byteLength
  );
  const decoder = new TextDecoder("utf-8", { fatal: false });
  const entries = new Map<string, ZipArchiveReadEntry>();

  let cursor = 0;
  let totalDeclaredUncompressed = 0;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > cdBytes.byteLength) {
      throw new Error("压缩包中央目录记录不完整。");
    }

    const sig = cdView.getUint32(cursor, true);
    if (sig !== ZIP_CENTRAL_DIR_HEADER_SIG) {
      throw new Error("压缩包中央目录签名校验失败。");
    }

    const flags = cdView.getUint16(cursor + 8, true);
    if ((flags & 0x0001) !== 0) {
      throw new Error("不支持加密的 ZIP 压缩包。");
    }

    const compressionMethod = cdView.getUint16(cursor + 10, true);
    const crc32 = cdView.getUint32(cursor + 16, true);
    const compressedSize = cdView.getUint32(cursor + 20, true);
    const uncompressedSize = cdView.getUint32(cursor + 24, true);
    const nameLen = cdView.getUint16(cursor + 28, true);
    const extraLen = cdView.getUint16(cursor + 30, true);
    const commentLen = cdView.getUint16(cursor + 32, true);
    const localHeaderOffset = cdView.getUint32(cursor + 42, true);

    const headerTotalLen = 46 + nameLen + extraLen + commentLen;
    if (cursor + headerTotalLen > cdBytes.byteLength) {
      throw new Error("压缩包中央目录文件名越界。");
    }

    const rawName = decoder.decode(
      cdBytes.subarray(cursor + 46, cursor + 46 + nameLen)
    );
    cursor += headerTotalLen;

    // Skip directory placeholder entries
    if (rawName.endsWith("/")) {
      continue;
    }

    const safePath = assertSafeZipEntryPath(rawName);
    if (uncompressedSize > MAX_ZIP_SINGLE_ENTRY_BYTES) {
      throw new Error(`压缩包内文件过大（${safePath}），已超过 64MB 安全限制。`);
    }

    totalDeclaredUncompressed += uncompressedSize;
    if (totalDeclaredUncompressed > MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error("压缩包总解压体积超过 1GB 安全上限。");
    }

    if (compressionMethod !== 0 && compressionMethod !== 8) {
      throw new Error(
        `不支持的 ZIP 压缩算法（method=${compressionMethod}，文件：${safePath}）。`
      );
    }

    const resolveDataSlice = async (): Promise<Blob> => {
      if (localHeaderOffset + 30 > zipBlob.size) {
        throw new Error(`压缩包本地文件头越界：${safePath}`);
      }
      const localHeaderBuf = await zipBlob
        .slice(localHeaderOffset, localHeaderOffset + 30)
        .arrayBuffer();
      const localView = new DataView(localHeaderBuf);
      if (localView.getUint32(0, true) !== ZIP_LOCAL_FILE_HEADER_SIG) {
        throw new Error(`压缩包本地文件头签名无效：${safePath}`);
      }
      const localNameLen = localView.getUint16(26, true);
      const localExtraLen = localView.getUint16(28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > zipBlob.size) {
        throw new Error(`压缩包文件数据越界：${safePath}`);
      }
      return zipBlob.slice(dataStart, dataEnd);
    };

    const readBlob = async (
      mimeType = "application/octet-stream",
      maxBytes = MAX_ZIP_SINGLE_ENTRY_BYTES
    ): Promise<Blob> => {
      if (uncompressedSize > maxBytes) {
        throw new Error(`压缩包条目超出允许大小：${safePath}`);
      }

      const rawSlice = await resolveDataSlice();
      if (compressionMethod === 0) {
        const actualCrc = await computeBlobCrc32(rawSlice);
        if (actualCrc !== crc32) {
          throw new Error(`压缩包文件 CRC32 校验失败，数据可能已损坏：${safePath}`);
        }
        return zipBlob.slice(
          // Preserve zero-copy slice with explicit MIME type
          0,
          0
        ).size === 0
          ? new Blob([rawSlice], { type: mimeType })
          : rawSlice;
      }

      const inflated = await inflateRawBounded(
        rawSlice,
        uncompressedSize,
        maxBytes
      );
      const actualCrc = computeBytesCrc32(inflated);
      if (actualCrc !== crc32) {
        throw new Error(`压缩包文件 CRC32 校验失败，数据可能已损坏：${safePath}`);
      }
      return new Blob([inflated.buffer as ArrayBuffer], { type: mimeType });
    };

    const readText = async (
      maxBytes = 32 * 1024 * 1024
    ): Promise<string> => {
      const entryBlob = await readBlob("application/json", maxBytes);
      return entryBlob.text();
    };

    entries.set(safePath, {
      path: safePath,
      uncompressedSize,
      crc32,
      readBlob,
      readText,
    });
  }

  return entries;
}
