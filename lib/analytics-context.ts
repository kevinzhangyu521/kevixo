export const INTERNAL_TRAFFIC_COOKIE = "kevixo_internal_traffic";

export type AnalyticsContext = {
  clientId?: string;
  internalTraffic: boolean;
  sessionId?: string;
};

export function getAnalysisSource(selectedDemoId: string): "demo" | "user_hand" {
  return selectedDemoId ? "demo" : "user_hand";
}

export function getClarityTrafficType(context: Pick<AnalyticsContext, "internalTraffic">) {
  return context.internalTraffic ? "internal" : "external";
}

export function getInternalTrafficCookieSettings(enabled: boolean) {
  return {
    httpOnly: false as const,
    maxAge: enabled ? 365 * 24 * 60 * 60 : 0,
    name: INTERNAL_TRAFFIC_COOKIE,
    path: "/",
    sameSite: "lax" as const,
    secure: true,
    value: enabled ? "1" : "",
  };
}

export function parseInternalTrafficToggle(value: unknown) {
  if (!value || typeof value !== "object" || !("enabled" in value)) {
    return null;
  }

  const enabled = (value as { enabled?: unknown }).enabled;
  return typeof enabled === "boolean" ? enabled : null;
}

export function getAnalyticsContextFromCookieHeader(cookieHeader: string): AnalyticsContext {
  const cookies = new Map(
    cookieHeader
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separator = part.indexOf("=");
        return separator === -1
          ? [part, ""]
          : [part.slice(0, separator), decodeURIComponent(part.slice(separator + 1))];
      }),
  );
  const gaCookie = cookies.get("_ga");
  const gaSessionCookie = Array.from(cookies.entries()).find(([name]) => name.startsWith("_ga_"))?.[1];

  return {
    clientId: parseGoogleAnalyticsClientId(gaCookie),
    internalTraffic: cookies.get(INTERNAL_TRAFFIC_COOKIE) === "1",
    sessionId: parseGoogleAnalyticsSessionId(gaSessionCookie),
  };
}

export function buildAnalyticsEventParams<T extends Record<string, unknown>>(
  context: AnalyticsContext,
  params: T,
) {
  return context.internalTraffic ? { ...params, traffic_type: "internal" } : params;
}

export function shouldTrackReviewCompletion(seen: Set<string>, reviewId: string) {
  if (!reviewId || seen.has(reviewId)) {
    return false;
  }

  seen.add(reviewId);
  return true;
}

export function shouldTrackReviewCompletionInStorage(
  storage: Pick<Storage, "getItem" | "setItem">,
  reviewId: string,
) {
  const key = `kevixo.analytics.review-completed.${reviewId}`;
  if (!reviewId || storage.getItem(key) === "1") {
    return false;
  }

  storage.setItem(key, "1");
  return true;
}

function parseGoogleAnalyticsClientId(value?: string) {
  if (!value) {
    return undefined;
  }

  const parts = value.split(".");
  const clientId = parts.slice(-2).join(".");

  return /^\d+\.\d+$/.test(clientId) ? clientId : undefined;
}

function parseGoogleAnalyticsSessionId(value?: string) {
  if (!value) return undefined;
  return value.match(/^GS2\.\d+\.s(\d+)/)?.[1] ?? value.match(/^GS1\.\d+\.(\d+)/)?.[1];
}
