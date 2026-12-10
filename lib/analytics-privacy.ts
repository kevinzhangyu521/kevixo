const sharePathPrefix = "/share/";
const privateAnalyticsKeys = new Set([
  "analysisid",
  "email",
  "handhistory",
  "publicurl",
  "reviewurl",
  "reviewid",
  "shareurl",
  "sharetoken",
  "token",
  "userid",
]);

const shareContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "connect-src 'self'",
  "font-src 'self' data:",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
].join("; ");

export function isSharePath(pathname: string) {
  return pathname === "/share" || pathname.startsWith(sharePathPrefix);
}

export function isThirdPartyAnalyticsAllowed(pathname: string, search = "") {
  // The private account library contains hand titles and links that session replay
  // could otherwise collect even though our explicit analytics events are sanitized.
  if (isSharePath(pathname) || pathname === "/my-reviews" || pathname === "/my-reviews/") return false;
  const params = new URLSearchParams(search);
  if ((pathname === "/review" || pathname === "/review/") && params.has("resumeLocal")) return false;
  return !Array.from(params.keys()).some(isPrivateAnalyticsKey);
}

export function shouldForceDocumentNavigation(
  currentLocation: string,
  destination: string,
  currentOrigin: string,
) {
  const currentUrl = new URL(currentLocation, currentOrigin);
  const url = new URL(destination, currentOrigin);
  if (url.origin !== currentOrigin) return false;
  return isThirdPartyAnalyticsAllowed(currentUrl.pathname, currentUrl.search) !==
    isThirdPartyAnalyticsAllowed(url.pathname, url.search);
}

export function getPrivacySafePageLocation(location: string) {
  return sanitizeAnalyticsUrl(new URL(location)).toString().replace(/\/$/, "");
}

function sanitizeAnalyticsUrl(url: URL, depth = 0) {
  if (isSharePath(url.pathname)) {
    url.pathname = "/share";
    url.search = "";
    url.hash = "";
    return url;
  }

  for (const key of Array.from(url.searchParams.keys())) {
    if (isPrivateAnalyticsKey(key)) {
      url.searchParams.delete(key);
      continue;
    }

    if (depth >= 2) continue;
    const value = url.searchParams.get(key);
    if (!value || (!value.startsWith("http://") && !value.startsWith("https://"))) continue;
    try {
      url.searchParams.set(key, sanitizeAnalyticsUrl(new URL(value), depth + 1).toString().replace(/\/$/, ""));
    } catch {
      // Keep malformed non-sensitive values unchanged.
    }
  }
  return url;
}

export function sanitizeAnalyticsParams<T extends Record<string, unknown>>(params: T) {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([key]) => !isPrivateAnalyticsKey(key))
      .map(([key, value]) => [key, sanitizeAnalyticsValue(value)]),
  );
}

export function getSharePrivacyHeaders() {
  return {
    "Content-Security-Policy": shareContentSecurityPolicy,
    "Referrer-Policy": "no-referrer",
  } as const;
}

function isPrivateAnalyticsKey(key: string) {
  return privateAnalyticsKeys.has(key.replace(/[^a-z0-9]/gi, "").toLowerCase());
}

function sanitizeAnalyticsValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeAnalyticsValue);
  if (value && typeof value === "object") {
    return sanitizeAnalyticsParams(value as Record<string, unknown>);
  }
  if (typeof value === "string") return sanitizeAnalyticsString(value);
  return value;
}

function sanitizeAnalyticsString(value: string) {
  if (!value.startsWith("http://") && !value.startsWith("https://") && !value.startsWith("/")) {
    return value;
  }

  try {
    if (value.startsWith("/")) {
      const safe = new URL(value, "https://privacy.invalid");
      const sanitized = getPrivacySafePageLocation(safe.href);
      const parsed = new URL(sanitized);
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return getPrivacySafePageLocation(value);
  } catch {
    return value;
  }
}
