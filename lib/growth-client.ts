"use client";

import type { GrowthEventType } from "@/lib/growth-events";
import { getAuthHeaders, getCurrentUserId } from "@/lib/auth-client";
import { redactSensitiveLogText } from "@/lib/log-privacy";

const visitorKey = "kevixo.visitorId.v1";

export function getKevixoVisitorId() {
  const existingId = window.localStorage.getItem(visitorKey);

  if (existingId) {
    return existingId;
  }

  const visitorId = crypto.randomUUID();
  window.localStorage.setItem(visitorKey, visitorId);
  return visitorId;
}

export function hasReturningVisitorSignal() {
  return Boolean(window.localStorage.getItem(visitorKey));
}

export async function saveGrowthEvent(eventType: GrowthEventType, reviewId?: string) {
  try {
    await fetch("/api/growth/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
      body: JSON.stringify({
        eventType,
        reviewId,
        visitorId: getKevixoVisitorId(),
        userId: await getCurrentUserId(),
        sourcePage: window.location.pathname,
      }),
    });
  } catch (error) {
    console.info(
      "Kevixo growth event was not saved",
      redactSensitiveLogText(error instanceof Error ? error.message : String(error)),
    );
  }
}

export async function saveReviewEmail(email: string, reviewId?: string) {
  const response = await fetch("/api/growth/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
    body: JSON.stringify({
      email,
      reviewId,
      visitorId: getKevixoVisitorId(),
      userId: await getCurrentUserId(),
      sourcePage: window.location.pathname,
    }),
  });
  const payload = (await response.json()) as { ok: boolean; error?: string };

  if (!response.ok || !payload.ok) {
    throw new Error(payload.error ?? "Email could not be saved.");
  }

  return payload;
}
