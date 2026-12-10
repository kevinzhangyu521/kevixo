import { NextResponse } from "next/server";
import { redactSensitiveLogText } from "@/lib/log-privacy";
import {
  analyzeHandHistory,
  answerFollowUpQuestion,
  type CoachingReport,
} from "@/services/ai";
import { insertHandReview } from "@/lib/supabase-hand-reviews";
import { parseHandHistory } from "@/lib/hand-history/parser";
import { getUserFromRequest } from "@/lib/supabase-auth";
import { insertGrowthEvent } from "@/lib/growth-events";
import { demoHands, legacyDemoHands } from "@/lib/demo-hands";
import { createDemoReport } from "@/lib/demo-reports";
import { classifyDecisionTheme } from "@/lib/leak-tracker";
import {
  beginAnalysisQuota,
  confirmAnalysisQuota,
  createAnalysisInputFingerprint,
  createSupabaseAnalysisQuotaStore,
  isAnalysisQuotaEnabled,
  releaseAnalysisQuota,
  type AnalysisQuotaStore,
} from "@/lib/analysis-quota";
import { isCoachUser } from "@/lib/subscription";
import {
  anonymousAnalysisLimit,
  createAnonymousAnalysisIdentity,
  readAnonymousAnalysisSubject,
} from "@/lib/anonymous-analysis-identity";
import { createSupabaseAnonymousAnalysisQuotaStore } from "@/lib/anonymous-analysis-quota";
import { getAnalyticsContextFromCookieHeader } from "@/lib/analytics-context";
import { getPaidServicePolicy } from "@/lib/paid-service-policy";
import { budgetSubject } from "@/lib/ai-budget";

type AnalysisBody = {
  handHistory?: string;
  question?: string;
  report?: CoachingReport;
  visitorId?: string;
  requestId?: string;
};

async function readAnalysisBody(request: Request): Promise<AnalysisBody | null> {
  const maxBytes = 32_768;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    const parsed = JSON.parse(Buffer.concat(chunks, total).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        ["handHistory", "question", "visitorId", "requestId"].some(
          (field) => parsed[field] !== undefined && typeof parsed[field] !== "string",
        ) ||
        (parsed.report !== undefined && (!parsed.report || typeof parsed.report !== "object" || Array.isArray(parsed.report)))) return null;
    return parsed as AnalysisBody;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const body = await readAnalysisBody(request);
  if (!body) return NextResponse.json({ error: "Invalid or oversized analysis request." }, { status: 400 });
  const handHistory = body.handHistory?.trim();
  const isInternalTraffic = getAnalyticsContextFromCookieHeader(
    request.headers.get("cookie") ?? "",
  ).internalTraffic;

  if (!handHistory) {
    return NextResponse.json(
      { error: "Hand history is required." },
      { status: 400 },
    );
  }

  const parsedHand = parseHandHistory(handHistory);
  const normalizedHandHistory = parsedHand.normalizedText || handHistory;

  const demo = findDemoHand(normalizedHandHistory);
  const isDemo = Boolean(demo);
  const isFollowUp = Boolean(body.question && body.report);
  const quotaEnabled = isAnalysisQuotaEnabled(process.env.ANALYSIS_QUOTA_ENABLED);
  if ((!isDemo || isFollowUp) && (!getPaidServicePolicy().aiAvailable || !quotaEnabled)) {
    return NextResponse.json({
      error: "Poker hand analysis is temporarily unavailable. Please try again later. Your analysis allowance has not been used.",
      code: "analysis_unavailable",
    }, { status: 503 });
  }

  if (body.question && body.report) {
    let subject: string | undefined;
    try {
      const user = await getUserFromRequest(request);
      if (user) {
        subject = budgetSubject("account", user.id);
      } else {
        const guest = readAnonymousAnalysisSubject(
          request.headers.get("cookie"), process.env.ANALYSIS_ANONYMOUS_COOKIE_SECRET,
        );
        if (guest) subject = budgetSubject("guest", guest);
      }
    } catch {
      return NextResponse.json({ error: "Analysis is temporarily unavailable." }, { status: 503 });
    }
    if (!subject) return NextResponse.json({ error: "Sign in or complete a guest analysis before asking a follow-up." }, { status: 401 });
    const followUp = await answerFollowUpQuestion({
      handHistory: normalizedHandHistory,
      report: body.report,
      question: body.question,
      subject,
    });

    if (!followUp.ok) {
      return NextResponse.json(
        { error: followUp.error },
        { status: 400 },
      );
    }

    return NextResponse.json(followUp);
  }

  let userId: string | undefined;
  let reviewPersisted = false;
  let quota: { requestId: string; fingerprint: string; store: AnalysisQuotaStore } | undefined;
  let anonymousSetCookie: string | undefined;
  let reviewSubject: string | undefined;

  if (quotaEnabled) {
    try {
      userId = (await getUserFromRequest(request))?.id;
    } catch (error) {
      console.error("[Kevixo analysis auth lookup failed]", { error: getErrorDetails(error) });
      if (!isDemo) {
        return NextResponse.json({ error: "Analysis is temporarily unavailable." }, { status: 503 });
      }
    }

    if (!isDemo) {
      const requestId = body.requestId?.trim();
      if (!requestId || !isValidRequestId(requestId)) {
        return NextResponse.json({ error: "A valid analysis request ID is required." }, { status: 400 });
      }

      const fingerprint = createAnalysisInputFingerprint(normalizedHandHistory);
      let isCoach = false;
      let quotaSubjectId: string;
      let limit: number | undefined;
      let store: AnalysisQuotaStore;

      if (userId) {
        try {
          isCoach = await isCoachUser(userId);
        } catch (error) {
          console.error("[Kevixo analysis entitlement lookup failed]", { error: getErrorDetails(error) });
          return NextResponse.json({ error: "Analysis is temporarily unavailable." }, { status: 503 });
        }
        quotaSubjectId = userId;
        reviewSubject = budgetSubject("account", userId);
        store = createSupabaseAnalysisQuotaStore();
      } else {
        try {
          const identity = createAnonymousAnalysisIdentity({
            cookieHeader: request.headers.get("cookie"),
            visitorId: body.visitorId,
            secret: process.env.ANALYSIS_ANONYMOUS_COOKIE_SECRET,
          });
          quotaSubjectId = identity.subjectHash;
          reviewSubject = budgetSubject("guest", identity.subjectHash);
          anonymousSetCookie = identity.setCookie;
          limit = anonymousAnalysisLimit;
          store = createSupabaseAnonymousAnalysisQuotaStore();
        } catch (error) {
          console.error("[Kevixo anonymous analysis identity failed]", { error: getErrorDetails(error) });
          return NextResponse.json({ error: "Analysis is temporarily unavailable." }, { status: 503 });
        }
      }

      let reservation;
      try {
        reservation = await beginAnalysisQuota({
          quotaSubjectId,
          requestId,
          fingerprint,
          isCoach,
          isDemo: false,
          isFollowUp: false,
          limit,
        }, store);
      } catch (error) {
        console.error("[Kevixo analysis quota reservation failed]", { error: getErrorDetails(error) });
        return jsonWithAnonymousCookie({ error: "Analysis is temporarily unavailable." }, 503, anonymousSetCookie);
      }

      if (reservation.kind === "quota_exceeded") {
        return userId
          ? jsonWithAnonymousCookie(
              {
                error: "You have used all 10 successful hand analyses included with Free for this UTC month.",
                code: "free_monthly_analysis_limit_reached",
              },
              429,
              anonymousSetCookie,
            )
          : jsonWithAnonymousCookie(
              {
                error: "Your free guest analysis has been used. Sign up or log in to continue.",
                code: "anonymous_analysis_limit_reached",
              },
              429,
              anonymousSetCookie,
            );
      }
      if (reservation.kind === "in_progress") {
        return jsonWithAnonymousCookie(
          { error: "This analysis is still in progress. Please retry shortly." },
          409,
          anonymousSetCookie,
        );
      }
      if (reservation.kind === "replayed") {
        if (!isSuccessfulAnalysisResult(reservation.result)) {
          return jsonWithAnonymousCookie({ error: "Saved analysis result is unavailable." }, 503, anonymousSetCookie);
        }
        return jsonWithAnonymousCookie(reservation.result, 200, anonymousSetCookie);
      }

      quota = { requestId, fingerprint, store };
    }
  }

  const demoReport = demo ? createDemoReport(demo.id) : undefined;
  const result = demo
    ? demoReport
      ? { ok: true as const, report: demoReport }
      : { ok: false as const, code: "analysis_unavailable" as const, error: "Sample analysis is temporarily unavailable." }
    : await analyzeHandHistory(normalizedHandHistory, reviewSubject);

  if (!result.ok) {
    if (quota) await safelyReleaseQuota(quota);
    return jsonWithAnonymousCookie(
      { error: result.error, code: result.code },
      result.code === "analysis_unavailable" ? 503 : 422,
      anonymousSetCookie,
    );
  }

  if (quota) {
    try {
      const confirmation = await confirmAnalysisQuota(
        quota.requestId,
        quota.fingerprint,
        result.report.reviewId,
        result,
        quota.store,
      );
      if (confirmation.status !== "succeeded") {
        return jsonWithAnonymousCookie({ error: "Analysis could not be confirmed. Please retry." }, 409, anonymousSetCookie);
      }
    } catch (error) {
      console.error("[Kevixo analysis quota confirmation failed]", {
        error: getErrorDetails(error),
      });
      return jsonWithAnonymousCookie({ error: "Analysis is temporarily unavailable." }, 503, anonymousSetCookie);
    }
  }

  if (!quotaEnabled) {
    try {
      userId = (await getUserFromRequest(request))?.id;
    } catch (error) {
      console.warn("[Kevixo review persistence auth lookup failed]", {
        error: getErrorDetails(error),
      });
    }
  }

  if (!isDemo || userId) {
    try {
      await insertHandReview({
        handHistory: normalizedHandHistory,
        report: result.report,
        userAgent: request.headers.get("user-agent") ?? undefined,
        userId,
        reviewSource: isDemo ? "demo" : parsedHand.isCompleteEnough ? "hand_history" : null,
        decisionTheme: classifyDecisionTheme(result.report.leak),
        isInternal: isInternalTraffic,
      });
      reviewPersisted = true;
      await savePersistenceEvent({
        eventType: "review_persisted",
        request,
        reviewId: result.report.reviewId,
        userId,
        visitorId: body.visitorId,
        isInternal: isInternalTraffic,
      });
    } catch (error) {
      const errorDetails = getErrorDetails(error);
      console.error("[Kevixo hand review persistence failed]", {
        eventType: "review_persist_failed",
        isInternal: isInternalTraffic,
        hasUser: Boolean(userId),
        error: errorDetails,
      });
      await savePersistenceEvent({
        eventType: "review_persist_failed",
        request,
        reviewId: result.report.reviewId,
        userId,
        visitorId: body.visitorId,
        isInternal: isInternalTraffic,
      });
    }
  }

  return jsonWithAnonymousCookie(
    { ...result, analysisSource: isDemo ? "demo" : "user_hand", reviewPersisted },
    200,
    anonymousSetCookie,
  );
}

function jsonWithAnonymousCookie(body: unknown, status: number, setCookie: string | undefined) {
  const response = NextResponse.json(body, { status });
  if (setCookie) response.headers.set("Set-Cookie", setCookie);
  return response;
}

async function savePersistenceEvent({
  eventType,
  request,
  reviewId,
  userId,
  visitorId,
  isInternal,
}: {
  eventType: "review_persisted" | "review_persist_failed";
  request: Request;
  reviewId: string;
  userId?: string;
  visitorId?: string;
  isInternal: boolean;
}) {
  try {
    await insertGrowthEvent({
      eventType,
      reviewId,
      visitorId: sanitizeVisitorId(visitorId),
      userId,
      sourcePage: "/review",
      userAgent: request.headers.get("user-agent") ?? undefined,
      isInternal,
    });
  } catch (error) {
    console.error("[Kevixo review persistence event failed]", {
      eventType,
      hasUser: Boolean(userId),
      error: getErrorDetails(error),
    });
  }
}

function sanitizeVisitorId(visitorId: string | undefined) {
  const trimmedVisitorId = visitorId?.trim();

  return trimmedVisitorId && trimmedVisitorId.length <= 128 ? trimmedVisitorId : undefined;
}

function getErrorDetails(error: unknown) {
  if (error instanceof Error) {
    return { name: error.name, message: redactSensitiveLogText(error.message) };
  }

  return { name: "UnknownError", message: redactSensitiveLogText(String(error)) };
}

function findDemoHand(handHistory: string) {
  return [...demoHands, ...legacyDemoHands].find(
    (demo) => parseHandHistory(demo.hand).normalizedText === handHistory,
  );
}

function isValidRequestId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isSuccessfulAnalysisResult(value: unknown): value is { ok: true; report: CoachingReport } {
  if (!value || typeof value !== "object") return false;
  const result = value as { ok?: unknown; report?: { reviewId?: unknown } };
  return result.ok === true && typeof result.report?.reviewId === "string";
}

async function safelyReleaseQuota(
  quota: { requestId: string; fingerprint: string; store: AnalysisQuotaStore },
) {
  try {
    await releaseAnalysisQuota(quota.requestId, quota.fingerprint, quota.store);
  } catch (error) {
    console.error("[Kevixo analysis quota release failed]", {
      error: getErrorDetails(error),
    });
  }
}
