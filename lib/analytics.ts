import type { GrowthEventType } from "@/lib/funnel-events";
import {
  buildAnalyticsEventParams,
  getClarityTrafficType,
  getAnalyticsContextFromCookieHeader,
  type AnalyticsContext,
} from "@/lib/analytics-context";
import { getPrivacySafePageLocation, sanitizeAnalyticsParams } from "@/lib/analytics-privacy";

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "G-4QJ105MCSE";
export const CLARITY_PROJECT_ID = "xeh07r3ewa";

type AnalyticsValue = string | number | boolean | undefined | Array<Record<string, AnalyticsValue>>;
type AnalyticsParams = Record<string, AnalyticsValue>;
type GtagArguments = ["js", Date] | ["config" | "event" | "set", string | AnalyticsParams, AnalyticsParams?];
type ClarityArguments = [string, ...AnalyticsValue[]];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: GtagArguments) => void;
    clarity?: {
      (...args: ClarityArguments): void;
      q?: ClarityArguments[];
    };
    __kevixoGoogleAnalyticsInitialized?: boolean;
  }
}

function isAnalyticsEnabled() {
  return process.env.NODE_ENV === "production" && Boolean(GA_MEASUREMENT_ID);
}

export function isProductionAnalyticsEnabled() {
  return process.env.NODE_ENV === "production";
}

export function createGoogleTagQueue(dataLayer: unknown[]) {
  const gtag = function () {
    // Google Tag requires the function's Arguments object, not a rest-parameter Array.
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };

  return gtag as (...args: GtagArguments) => void;
}

export function initializeGoogleAnalytics(context = getBrowserAnalyticsContext()) {
  if (!isAnalyticsEnabled() || typeof window === "undefined") {
    return;
  }

  window.dataLayer = window.dataLayer ?? [];
  window.gtag = window.gtag ?? createGoogleTagQueue(window.dataLayer);

  if (window.__kevixoGoogleAnalyticsInitialized) {
    return;
  }

  window.__kevixoGoogleAnalyticsInitialized = true;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);
  window.gtag("js", new Date());
  if (context.internalTraffic) {
    window.gtag("set", { traffic_type: "internal" });
  }
  window.gtag("config", GA_MEASUREMENT_ID, {
    send_page_view: false,
    ...(context.internalTraffic ? { traffic_type: "internal" } : {}),
  });
}

export function initializeClarity(context = getBrowserAnalyticsContext()) {
  if (!isProductionAnalyticsEnabled() || typeof window === "undefined") {
    return;
  }

  if (!window.clarity) {
    window.clarity = function clarity(...args: ClarityArguments) {
      window.clarity!.q = window.clarity!.q ?? [];
      window.clarity!.q!.push(args);
    };

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
    document.head.appendChild(script);
  }

  window.clarity("set", "traffic_type", getClarityTrafficType(context));
}

export function trackPageView() {
  if (!isAnalyticsEnabled()) {
    return;
  }

  const safeLocation = getPrivacySafePageLocation(window.location.href);
  const safeUrl = new URL(safeLocation);
  const safeReferrer = document.referrer
    ? getPrivacySafePageLocation(document.referrer)
    : undefined;
  window.gtag?.("event", "page_view", buildAnalyticsEventParams(getBrowserAnalyticsContext(), {
    page_location: safeLocation,
    page_path: `${safeUrl.pathname}${safeUrl.search}`,
    page_referrer: safeReferrer,
  }));
}

function trackEvent(eventName: string, params: AnalyticsParams = {}) {
  if (!isAnalyticsEnabled()) {
    return;
  }

  window.gtag?.(
    "event",
    eventName,
    buildAnalyticsEventParams(
      getBrowserAnalyticsContext(),
      sanitizeAnalyticsParams(params) as AnalyticsParams,
    ),
  );
}

export function trackFunnelEvent(eventName: GrowthEventType, params: AnalyticsParams = {}) {
  trackEvent(eventName, params);
}

export function trackAnalyze(analysisSource?: "demo" | "user_hand" | "cta") {
  trackEvent("analyze_button_clicked", { analysis_source: analysisSource });
}

export function trackLocalAnalysis(status: "started" | "completed" | "failed", reason?: string) {
  trackEvent(`local_analysis_${status}`, reason ? { failure_reason: reason } : {});
}

export function trackReviewCompleted(report?: {
  reviewId?: string;
  grade?: string;
  confidence?: number;
  difficulty?: number;
}, analysisSource?: "demo" | "user_hand") {
  trackEvent("review_completed", buildReviewCompletedEventParams(report, analysisSource));
}

export function buildReviewCompletedEventParams(report?: {
  reviewId?: string;
  grade?: string;
  confidence?: number;
  difficulty?: number;
}, analysisSource?: "demo" | "user_hand") {
  return {
    analysis_source: analysisSource,
    grade: report?.grade,
    confidence: report?.confidence,
    difficulty: report?.difficulty,
  };
}

export function trackSignUp() {
  trackEvent("sign_up", { method: "email" });
}

export function trackBeginCheckout() {
  trackEvent("begin_checkout", {
    currency: "USD",
    value: 9.99,
    items: [{ item_id: "kevixo_coach_monthly", item_name: "Kevixo Coach", price: 9.99, quantity: 1 }],
  });
}

export function trackFeedback(feedback?: {
  usefulPart?: string;
  hasImprovementText?: boolean;
}) {
  trackEvent("feedback_sent", {
    useful_part: feedback?.usefulPart,
    has_improvement_text: feedback?.hasImprovementText,
  });
}

export function trackDemoSelected(demoId?: string) {
  trackEvent("demo_selected", {
    demo_id: demoId,
  });
}

export function trackQuestion() {
  trackEvent("followup_question_sent");
}

export function trackShareClicked() {
  trackEvent("share_clicked");
}

export function trackCopyLinkClicked() {
  trackEvent("copy_link_clicked");
}

export function trackImageDownloaded() {
  trackEvent("image_downloaded");
}

export function trackShareDialogOpened(sourceType: "review" | "demo" | "free_tool", toolName?: string) {
  trackEvent("share_dialog_opened", { source_type: sourceType, tool_name: toolName });
}

export function trackSharePlatformClicked(platform: string, sourceType: "review" | "demo" | "free_tool", toolName?: string) {
  trackEvent("share_platform_clicked", { platform, source_type: sourceType, tool_name: toolName });
}

export function trackProductHuntBadgeClick() {
  trackEvent("product_hunt_badge_click", {
    placement: "site_footer",
  });
}

export function trackFreeToolCalculated(tool: string, method?: string) {
  trackEvent("free_tool_calculated", { tool, calculation_method: method });
}

export function trackFreeToolReviewClicked(tool: string) {
  trackEvent("free_tool_review_clicked", { tool, destination: "/review" });
}

function getBrowserAnalyticsContext(): AnalyticsContext {
  return getAnalyticsContextFromCookieHeader(
    typeof document === "undefined" ? "" : document.cookie,
  );
}
