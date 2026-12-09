import { timingSafeEqual } from "node:crypto";

export type TrustedRequestCheckResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

function safeEquals(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, "utf8");
  const rightBuf = Buffer.from(right, "utf8");
  if (leftBuf.byteLength !== rightBuf.byteLength) {
    return false;
  }
  return timingSafeEqual(leftBuf, rightBuf);
}

function resolveExpectedHost(request: Request): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  if (forwardedHost) {
    return forwardedHost.toLowerCase();
  }

  const hostHeader = request.headers.get("host")?.trim();
  if (hostHeader) {
    return hostHeader.toLowerCase();
  }

  try {
    return new URL(request.url).host.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Protects stateless `/api/ai/*` routes from cross-site CSRF, drive-by simple POSTs,
 * and unauthorized remote callers when `OOXOO_ACCESS_TOKEN` is configured.
 */
export function verifyTrustedCanvasApiRequest(
  request: Request,
  options?: { requireJson?: boolean }
): TrustedRequestCheckResult {
  const requiredToken = process.env.OOXOO_ACCESS_TOKEN?.trim();
  if (requiredToken) {
    const bearerHeader = request.headers.get("authorization")?.trim() ?? "";
    const bearerToken = bearerHeader.toLowerCase().startsWith("bearer ")
      ? bearerHeader.slice(7).trim()
      : "";
    const customToken =
      request.headers.get("x-ooxoo-access-token")?.trim() ?? "";
    const candidate = customToken || bearerToken;

    if (!candidate || !safeEquals(candidate, requiredToken)) {
      return {
        ok: false,
        status: 401,
        error: "未授权的网关请求，请提供有效的访问令牌。",
      };
    }
  }

  const secFetchSite = request.headers
    .get("sec-fetch-site")
    ?.trim()
    .toLowerCase();
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "none"
  ) {
    return {
      ok: false,
      status: 403,
      error: "出于安全策略，已拒绝跨站 API 请求。",
    };
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    let originHost: string;
    try {
      originHost = new URL(originHeader).host.toLowerCase();
    } catch {
      return {
        ok: false,
        status: 403,
        error: "请求 Origin 头格式无效。",
      };
    }

    const expectedHost = resolveExpectedHost(request);
    if (!expectedHost || originHost !== expectedHost) {
      return {
        ok: false,
        status: 403,
        error: "出于安全策略，已拒绝非同源 API 请求。",
      };
    }
  }

  if (options?.requireJson) {
    const contentType =
      request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ??
      "";
    if (contentType !== "application/json") {
      return {
        ok: false,
        status: 415,
        error: "请求必须使用 Content-Type: application/json。",
      };
    }
  }

  return { ok: true };
}
