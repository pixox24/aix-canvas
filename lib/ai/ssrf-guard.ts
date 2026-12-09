import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import zlib from "node:zlib";

export type HostResolver = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

const SENSITIVE_REDIRECT_HEADERS = [
  "authorization",
  "x-api-key",
  "x-goog-api-key",
  "cookie",
  "proxy-authorization",
] as const;

function isBlockedIpv4Octets(
  first: number,
  second: number,
  third: number,
  fourth: number
): boolean {
  if (
    ![first, second, third, fourth].every(
      (part) => Number.isInteger(part) && part >= 0 && part <= 255
    )
  ) {
    return true;
  }

  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 0 && (third === 0 || third === 2)) ||
    (first === 192 && second === 88 && third === 99) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113) ||
    first >= 224
  );
}

function isFakeIpProxyAddress(ip: string): boolean {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return false;
  const first = Number(parts[0]);
  const second = Number(parts[1]);
  return first === 198 && (second === 18 || second === 19);
}

function buildBlockedResolvedHostError(
  resolved: ReadonlyArray<{ address: string }>
): Error {
  if (resolved.some((entry) => isFakeIpProxyAddress(entry.address))) {
    return new Error(
      "出于安全防护，目标主机解析到了代理虚拟/受限内网地址（198.18.x.x，常见于 Clash/Surge TUN Fake-IP 模式）。若为本机个人使用，可在项目根目录 .env.local 添加 ALLOW_LOCAL_PROVIDER_URLS=true 并重启服务，或在代理中将 DNS 模式切换为 Redir-Host。"
    );
  }
  return new Error("出于安全防护，目标主机解析到了受限的内网地址。");
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length !== 4) {
    return true;
  }
  const nums = parts.map((part) =>
    /^\d{1,3}$/.test(part) ? Number(part) : Number.NaN
  );
  return isBlockedIpv4Octets(nums[0]!, nums[1]!, nums[2]!, nums[3]!);
}

function isBlockedIpv4Words(highWord: number, lowWord: number): boolean {
  return isBlockedIpv4Octets(
    (highWord >>> 8) & 0xff,
    highWord & 0xff,
    (lowWord >>> 8) & 0xff,
    lowWord & 0xff
  );
}

/**
 * Parses any RFC-4291 IPv6 representation (compressed `::1`, uncompressed `0:0:0:0:0:0:0:1`,
 * or dotted IPv4-tail `0:0:0:0:0:ffff:127.0.0.1`) into eight 16-bit unsigned words.
 */
export function parseIpv6Words(rawInput: string): Uint16Array | null {
  let input = rawInput.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!input || input.includes("%")) {
    return null;
  }

  // Handle trailing dotted IPv4 segment (e.g. `::ffff:127.0.0.1` or `0:0:0:0:0:ffff:127.0.0.1`)
  const lastColon = input.lastIndexOf(":");
  if (lastColon !== -1 && input.slice(lastColon + 1).includes(".")) {
    const ipv4Tail = input.slice(lastColon + 1);
    const v4Parts = ipv4Tail.split(".");
    if (v4Parts.length !== 4) {
      return null;
    }
    const octets = v4Parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
    if (octets.some((o) => o < 0 || o > 255)) {
      return null;
    }
    const highHex = ((octets[0]! << 8) | octets[1]!).toString(16);
    const lowHex = ((octets[2]! << 8) | octets[3]!).toString(16);
    const prefix = input.slice(0, lastColon);
    input = prefix.endsWith(":")
      ? `${prefix}${highHex}:${lowHex}`
      : `${prefix}:${highHex}:${lowHex}`;
  }

  const doubleColonParts = input.split("::");
  if (doubleColonParts.length > 2) {
    return null;
  }

  const parseSegmentList = (segmentStr: string): number[] | null => {
    if (!segmentStr) return [];
    const parts = segmentStr.split(":");
    const out: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(part)) {
        return null;
      }
      out.push(Number.parseInt(part, 16));
    }
    return out;
  };

  if (doubleColonParts.length === 2) {
    const head = parseSegmentList(doubleColonParts[0]!);
    const tail = parseSegmentList(doubleColonParts[1]!);
    if (!head || !tail || head.length + tail.length > 7) {
      return null;
    }
    const zeroFillCount = 8 - head.length - tail.length;
    return Uint16Array.from([
      ...head,
      ...new Array<number>(zeroFillCount).fill(0),
      ...tail,
    ]);
  }

  const full = parseSegmentList(input);
  if (!full || full.length !== 8) {
    return null;
  }
  return Uint16Array.from(full);
}

function isBlockedIpv6Words(words: Uint16Array): boolean {
  const w0 = words[0]!;
  const w1 = words[1]!;
  const w2 = words[2]!;
  const w3 = words[3]!;
  const w4 = words[4]!;
  const w5 = words[5]!;
  const w6 = words[6]!;
  const w7 = words[7]!;

  // ::/128 (unspecified) or ::1/128 (loopback) or ::/96 (IPv4-compatible IPv6 e.g. [::7f00:1])
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) {
    if (w6 === 0 && (w7 === 0 || w7 === 1)) {
      return true;
    }
    return isBlockedIpv4Words(w6, w7);
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or 0:0:0:0:0:ffff:127.0.0.1)
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0xffff) {
    return isBlockedIpv4Words(w6, w7);
  }

  // ::ffff:0:0:0/96 (SIIT IPv4-translated IPv6 e.g. ::ffff:0:127.0.0.1)
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0xffff && w5 === 0) {
    return isBlockedIpv4Words(w6, w7);
  }

  // 64:ff9b::/96 (Well-Known NAT64) & 64:ff9b:1::/48 (Local-Use NAT64 RFC 8215)
  if (w0 === 0x0064 && w1 === 0xff9b) {
    if (w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) {
      return isBlockedIpv4Words(w6, w7);
    }
    return true;
  }

  // fc00::/7 (Unique Local), fe80::/10 (Link-Local), fec0::/10 (Deprecated Site-Local), ff00::/8 (Multicast)
  if (
    (w0 & 0xfe00) === 0xfc00 ||
    (w0 & 0xffc0) === 0xfe80 ||
    (w0 & 0xffc0) === 0xfec0 ||
    (w0 & 0xff00) === 0xff00
  ) {
    return true;
  }

  // 2001:0000::/32 (Teredo), 2001:db8::/32 (Documentation), 2001:2::/48 (Benchmarking), 100::/64 (Discard)
  if (w0 === 0x2001 && (w1 === 0x0000 || w1 === 0x0db8 || (w1 === 0x0002 && w2 === 0))) {
    return true;
  }
  if (w0 === 0x0100 && w1 === 0 && w2 === 0 && w3 === 0) {
    return true;
  }

  // 2002::/16 (6to4 embeds IPv4 in w1:w2)
  if (w0 === 0x2002) {
    return isBlockedIpv4Words(w1, w2);
  }

  return false;
}

export function isBlockedPrivateHostname(hostname: string): boolean {
  const trimmed = hostname.trim();
  if (!trimmed || trimmed.includes("%")) {
    return true;
  }

  const normalized = trimmed
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");

  if (
    !normalized ||
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".internal") ||
    normalized.endsWith(".arpa") ||
    // Block raw integer / hex / octal single-label IPv4 notations (e.g. `2130706433`, `0x7f000001`, `0177.0.0.1`)
    /^(?:0x[0-9a-f]+|\d+)$/i.test(normalized) ||
    /^(?:0\d+\.|[0-9.]*\.0\d+)/.test(normalized)
  ) {
    return true;
  }

  if (isIP(normalized) === 4) {
    return isBlockedIpv4(normalized);
  }

  const ipv6Words = parseIpv6Words(normalized);
  if (ipv6Words) {
    return isBlockedIpv6Words(ipv6Words);
  }

  if (isIP(normalized) === 6) {
    return true;
  }

  return false;
}

export function isLocalProviderUrlsAllowed(): boolean {
  return process.env.ALLOW_LOCAL_PROVIDER_URLS?.trim().toLowerCase() === "true";
}

export async function assertSafeProviderBaseUrl(
  rawUrl: string,
  options?: {
    allowLocalUrls?: boolean;
    resolveHost?: HostResolver;
    skipDnsLookup?: boolean;
  }
): Promise<string> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error("无效的 Provider Base URL，请填写完整的 http(s) 地址。");
  }

  const allowLocal = options?.allowLocalUrls ?? isLocalProviderUrlsAllowed();

  if (url.username || url.password) {
    throw new Error("Base URL 不允许包含用户名或密码凭据。");
  }

  if (url.protocol !== "https:" && !(allowLocal && url.protocol === "http:")) {
    throw new Error(
      allowLocal
        ? "Base URL 仅支持 http:// 或 https:// 协议。"
        : "安全策略要求自定义 Base URL 必须使用 https://（如需连接本机 Ollama 等服务，请在 .env 设置 ALLOW_LOCAL_PROVIDER_URLS=true）。"
    );
  }

  if (!allowLocal) {
    if (isBlockedPrivateHostname(url.hostname)) {
      throw new Error(
        "出于安全防护，已拦截内网/回环地址。如需连接本机服务，请在 .env 设置 ALLOW_LOCAL_PROVIDER_URLS=true。"
      );
    }

    const normalizedHost = url.hostname.replace(/^\[|\]$/g, "");
    if (!options?.skipDnsLookup && isIP(normalizedHost) === 0) {
      const resolveHost =
        options?.resolveHost ??
        ((host: string) => lookup(host, { all: true, verbatim: true }));
      let resolved: Array<{ address: string; family: number }>;
      try {
        resolved = await resolveHost(normalizedHost);
      } catch {
        throw new Error(`无法解析 Base URL 主机名：${normalizedHost}`);
      }

      if (
        resolved.length === 0 ||
        resolved.some((entry) => isBlockedPrivateHostname(entry.address))
      ) {
        throw buildBlockedResolvedHostError(resolved);
      }
    }
  }

  return url.toString().replace(/\/+$/, "");
}

export async function assertSafeRemoteImageUrl(
  rawUrl: string,
  options?: {
    resolveHost?: HostResolver;
    skipDnsLookup?: boolean;
  }
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error("图片地址无效，请使用本地图片或 HTTPS 链接。");
  }

  if (url.protocol !== "https:") {
    throw new Error("远程图片地址必须使用 HTTPS 协议。");
  }

  if (url.username || url.password || isBlockedPrivateHostname(url.hostname)) {
    throw new Error("远程图片地址必须是可公开访问的 HTTPS 地址。");
  }

  const normalizedHost = url.hostname.replace(/^\[|\]$/g, "");
  if (!options?.skipDnsLookup && isIP(normalizedHost) === 0) {
    const resolveHost =
      options?.resolveHost ??
      ((host: string) => lookup(host, { all: true, verbatim: true }));
    let resolved: Array<{ address: string; family: number }>;
    try {
      resolved = await resolveHost(normalizedHost);
    } catch {
      throw new Error("无法解析远程图片主机名。");
    }

    if (
      resolved.length === 0 ||
      resolved.some((entry) => isBlockedPrivateHostname(entry.address))
    ) {
      throw new Error("远程图片主机解析到了受限内网地址。");
    }
  }

  return url;
}

async function normalizeRequestBodyBytes(
  body: BodyInit | null | undefined
): Promise<Buffer | null> {
  if (body == null) {
    return null;
  }
  if (typeof body === "string") {
    return Buffer.from(body, "utf8");
  }
  if (body instanceof Uint8Array) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body);
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    return Buffer.from(await body.arrayBuffer());
  }
  if (body instanceof URLSearchParams) {
    return Buffer.from(body.toString(), "utf8");
  }
  if (typeof ReadableStream !== "undefined" && body instanceof ReadableStream) {
    const reader = body.getReader();
    const chunks: Buffer[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }
  return Buffer.from(String(body), "utf8");
}

function createPinnedDnsLookup(
  allowLocalUrls: boolean,
  resolveHost?: HostResolver
): http.ClientRequestArgs["lookup"] {
  const resolver =
    resolveHost ?? ((host: string) => lookup(host, { all: true, verbatim: true }));

  return (hostname, options, callback) => {
    const normalized = hostname.replace(/^\[|\]$/g, "");
    const wantsAll = typeof options === "object" && options !== null && options.all === true;

    if (!allowLocalUrls && isBlockedPrivateHostname(normalized)) {
      const err = new Error("出于安全防护，已拦截内网或回环地址连接。");
      if (wantsAll) {
        (callback as (err: Error | null, addresses?: unknown[]) => void)(err);
      } else {
        (callback as (err: Error | null, address?: string, family?: number) => void)(err);
      }
      return;
    }

    const literalFamily = isIP(normalized);
    if (literalFamily === 4 || literalFamily === 6) {
      if (wantsAll) {
        (
          callback as (
            err: Error | null,
            addresses: Array<{ address: string; family: number }>
          ) => void
        )(null, [{ address: normalized, family: literalFamily }]);
      } else {
        (
          callback as (
            err: Error | null,
            address: string,
            family: number
          ) => void
        )(null, normalized, literalFamily);
      }
      return;
    }

    void resolver(normalized)
      .then((entries) => {
        if (!entries || entries.length === 0) {
          throw new Error(`无法解析目标主机名：${normalized}`);
        }
        if (
          !allowLocalUrls &&
          entries.some((entry) => isBlockedPrivateHostname(entry.address))
        ) {
          throw buildBlockedResolvedHostError(entries);
        }

        if (wantsAll) {
          (
            callback as (
              err: Error | null,
              addresses: Array<{ address: string; family: number }>
            ) => void
          )(null, entries);
        } else {
          const picked = entries[0]!;
          (
            callback as (
              err: Error | null,
              address: string,
              family: number
            ) => void
          )(null, picked.address, picked.family);
        }
      })
      .catch((error: unknown) => {
        const err =
          error instanceof Error ? error : new Error("DNS 解析安全校验失败。");
        if (wantsAll) {
          (callback as (err: Error | null, addresses?: unknown[]) => void)(err);
        } else {
          (callback as (err: Error | null, address?: string, family?: number) => void)(err);
        }
      });
  };
}

/**
 * Returns a `fetch`-compatible transport hardened against:
 * 1. DNS Rebinding (TOCTOU): resolves DNS once at socket-connect time and pins the validated IP;
 * 2. Redirect SSRF (`301/302/303/307/308`): validates every redirect hop against private/loopback/HTTP-downgrade rules;
 * 3. Cross-Origin Credential Leakage: strips `Authorization` / `x-api-key` / `x-goog-api-key` when redirects cross origins.
 */
export function createSafeOutboundFetch(options?: {
  allowLocalUrls?: boolean;
  requireHttps?: boolean;
  maxRedirects?: number;
  resolveHost?: HostResolver;
}): typeof globalThis.fetch {
  const maxRedirects = options?.maxRedirects ?? 5;

  return async function safeOutboundFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    const allowLocal = options?.allowLocalUrls ?? isLocalProviderUrlsAllowed();
    const requireHttps = options?.requireHttps ?? !allowLocal;

    const initialUrlString =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    let currentUrl: URL;
    try {
      currentUrl = new URL(initialUrlString);
    } catch {
      throw new Error("无效的请求目标 URL。");
    }

    let currentMethod = (
      init?.method ??
      (typeof Request !== "undefined" && input instanceof Request
        ? input.method
        : "GET")
    ).toUpperCase();

    const mergedHeaders = new Headers(
      typeof Request !== "undefined" && input instanceof Request
        ? input.headers
        : undefined
    );
    if (init?.headers) {
      const extra = new Headers(init.headers);
      extra.forEach((val, key) => mergedHeaders.set(key, val));
    }

    let bodyBuffer = await normalizeRequestBodyBytes(
      init?.body ??
        (typeof Request !== "undefined" && input instanceof Request
          ? input.body
          : null)
    );
    const signal =
      init?.signal ??
      (typeof Request !== "undefined" && input instanceof Request
        ? input.signal
        : undefined);
    const redirectMode = init?.redirect ?? "follow";
    const pinnedLookup = createPinnedDnsLookup(allowLocal, options?.resolveHost);

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      if (signal?.aborted) {
        throw signal.reason instanceof Error
          ? signal.reason
          : new DOMException("The operation was aborted.", "AbortError");
      }

      if (currentUrl.username || currentUrl.password) {
        throw new Error("出于安全防护，目标 URL 不允许包含内联账号凭据。");
      }

      if (requireHttps && currentUrl.protocol !== "https:") {
        throw new Error(
          "出于安全防护，外部请求必须使用 HTTPS 协议。"
        );
      }

      if (
        currentUrl.protocol !== "https:" &&
        currentUrl.protocol !== "http:"
      ) {
        throw new Error("不支持的目标 URL 协议。");
      }

      if (!allowLocal && isBlockedPrivateHostname(currentUrl.hostname)) {
        throw new Error(
          "出于安全防护，已拦截指向内网、回环或元数据服务的请求。"
        );
      }

      const headerRecord: Record<string, string> = {};
      mergedHeaders.forEach((value, key) => {
        headerRecord[key] = value;
      });
      if (!headerRecord["accept-encoding"]) {
        headerRecord["accept-encoding"] = "gzip, deflate, br";
      }
      if (bodyBuffer && !headerRecord["content-length"]) {
        headerRecord["content-length"] = String(bodyBuffer.byteLength);
      }

      const incoming = await new Promise<http.IncomingMessage>(
        (resolve, reject) => {
          const transport = currentUrl.protocol === "https:" ? https : http;
          const req = transport.request(
            currentUrl,
            {
              method: currentMethod,
              headers: headerRecord,
              lookup: pinnedLookup,
              ...(currentUrl.protocol === "https:" &&
              isIP(currentUrl.hostname.replace(/^\[|\]$/g, "")) === 0
                ? { servername: currentUrl.hostname }
                : {}),
              signal: signal ?? undefined,
            },
            (res) => resolve(res)
          );

          req.on("error", (err) => reject(err));
          if (bodyBuffer && bodyBuffer.byteLength > 0) {
            req.write(bodyBuffer);
          }
          req.end();
        }
      );

      const status = incoming.statusCode ?? 500;
      const locationHeader = incoming.headers.location;
      const isRedirect =
        status === 301 ||
        status === 302 ||
        status === 303 ||
        status === 307 ||
        status === 308;

      if (isRedirect && locationHeader) {
        incoming.resume(); // Drain redirect response socket cleanly

        if (redirectMode === "error") {
          throw new Error(`出于安全策略，已拦截 HTTP ${status} 重定向。`);
        }

        if (redirectMode === "manual") {
          const responseHeaders = new Headers();
          for (const [k, v] of Object.entries(incoming.headers)) {
            if (Array.isArray(v)) {
              for (const item of v) responseHeaders.append(k, item);
            } else if (typeof v === "string") {
              responseHeaders.set(k, v);
            }
          }
          return new Response(null, {
            status,
            statusText: incoming.statusMessage ?? "",
            headers: responseHeaders,
          });
        }

        if (hop === maxRedirects) {
          throw new Error("目标服务重定向次数过多，已中止请求。");
        }

        let nextUrl: URL;
        try {
          nextUrl = new URL(locationHeader, currentUrl);
        } catch {
          throw new Error("重定向目标 URL 无效。");
        }

        // Prevent HTTPS -> HTTP protocol downgrade on redirects
        if (currentUrl.protocol === "https:" && nextUrl.protocol !== "https:") {
          throw new Error("出于安全防护，已拦截从 HTTPS 降级到 HTTP 的重定向。");
        }

        // Strip sensitive auth headers when crossing origins
        if (nextUrl.origin !== currentUrl.origin) {
          for (const headerName of SENSITIVE_REDIRECT_HEADERS) {
            mergedHeaders.delete(headerName);
          }
        }

        if (
          status === 303 ||
          ((status === 301 || status === 302) && currentMethod === "POST")
        ) {
          currentMethod = "GET";
          bodyBuffer = null;
          mergedHeaders.delete("content-length");
          mergedHeaders.delete("content-type");
        }

        currentUrl = nextUrl;
        continue;
      }

      const responseHeaders = new Headers();
      for (const [key, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value)) {
          for (const item of value) responseHeaders.append(key, item);
        } else if (typeof value === "string") {
          responseHeaders.set(key, value);
        }
      }

      const encoding = responseHeaders
        .get("content-encoding")
        ?.trim()
        .toLowerCase();
      let bodyStream: Readable = incoming;

      if (
        status !== 204 &&
        status !== 304 &&
        currentMethod !== "HEAD" &&
        encoding
      ) {
        if (encoding === "gzip" || encoding === "x-gzip") {
          bodyStream = incoming.pipe(zlib.createGunzip());
          responseHeaders.delete("content-encoding");
          responseHeaders.delete("content-length");
        } else if (encoding === "deflate") {
          bodyStream = incoming.pipe(zlib.createInflate());
          responseHeaders.delete("content-encoding");
          responseHeaders.delete("content-length");
        } else if (encoding === "br") {
          bodyStream = incoming.pipe(zlib.createBrotliDecompress());
          responseHeaders.delete("content-encoding");
          responseHeaders.delete("content-length");
        }
      }

      const hasNullBody = status === 204 || status === 205 || status === 304;
      if (hasNullBody) {
        incoming.resume();
      }

      return new Response(
        hasNullBody
          ? null
          : (Readable.toWeb(bodyStream) as unknown as ReadableStream),
        {
          status,
          statusText: incoming.statusMessage ?? "",
          headers: responseHeaders,
        }
      );
    }

    throw new Error("请求重定向超过上限。");
  };
}
