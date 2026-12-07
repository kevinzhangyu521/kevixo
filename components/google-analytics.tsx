"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { useSearchParams } from "next/navigation";
import {
  CLARITY_PROJECT_ID,
  GA_MEASUREMENT_ID,
  initializeClarity,
  initializeGoogleAnalytics,
  isProductionAnalyticsEnabled,
  trackPageView,
} from "@/lib/analytics";
import {
  isThirdPartyAnalyticsAllowed,
  shouldForceDocumentNavigation,
} from "@/lib/analytics-privacy";

export function AnalyticsScripts() {
  const isEnabled = isProductionAnalyticsEnabled();
  const hasGoogleAnalytics = isEnabled && Boolean(GA_MEASUREMENT_ID);
  const hasClarity = isEnabled && Boolean(CLARITY_PROJECT_ID);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const analyticsAllowed = isThirdPartyAnalyticsAllowed(pathname, search);

  useLayoutEffect(() => {
    if (
      !analyticsAllowed &&
      (window.__kevixoGoogleAnalyticsInitialized || typeof window.clarity === "function")
    ) {
      window.location.reload();
    }
  }, [analyticsAllowed]);

  useEffect(() => {
    function forcePrivacyBoundaryNavigation(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }

      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.download || (anchor.target && anchor.target !== "_self")) return;

      const destination = new URL(anchor.href, window.location.href);
      if (!shouldForceDocumentNavigation(window.location.href, destination.href, window.location.origin)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      window.location.assign(destination.href);
    }

    document.addEventListener("click", forcePrivacyBoundaryNavigation, true);
    return () => document.removeEventListener("click", forcePrivacyBoundaryNavigation, true);
  }, [pathname, search]);

  useEffect(() => {
    if (!hasGoogleAnalytics || !analyticsAllowed) {
      return;
    }

    initializeGoogleAnalytics();
  }, [analyticsAllowed, hasGoogleAnalytics]);

  useEffect(() => {
    if (!hasClarity || !analyticsAllowed) {
      return;
    }

    initializeClarity();
  }, [analyticsAllowed, hasClarity]);

  useEffect(() => {
    if (!hasGoogleAnalytics || !analyticsAllowed) {
      return;
    }

    trackPageView();
  }, [analyticsAllowed, hasGoogleAnalytics, pathname, search]);

  if (!isEnabled) {
    return null;
  }

  return null;
}
