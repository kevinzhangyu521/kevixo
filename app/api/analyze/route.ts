import { NextResponse } from "next/server";
import { redactSensitiveLogText } from "@/lib/log-privacy";
import {
  analysisUnavailableMessage,
  analyzeHandHistory,
  answerFollowUpQuestion,
  researchQuestions,
  type CoachingReport,
} from "@/services/ai";
import { insertHandReview, findHandReviewForUserByReviewId } from "@/lib/supabase-hand-reviews";
import { canRunResearchHand, researchTransport } from "@/services/ai-research-context";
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
} from "@/lib/anonymous-analysis-identity";
import { createSupabaseAnonymousAnalysisQuotaStore } from "@/lib/anonymous-analysis-quota";
import { getAnalyticsContextFromCookieHeader } from "@/lib/analytics-context";

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 24_000) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  let body: { handHistory?: string; question?: string; report?: unknown; reviewId?: string; visitorId?: string; requestId?: string };
  try {
    const raw = await readBoundedBody(request);
    if (raw===null) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        [body.handHistory,body.question,body.reviewId,body.visitorId,body.requestId].some(v=>v!==undefined && typeof v!=="string")) throw new Error();
  } catch {
    return NextResponse.json({ error: "Invalid analysis request." }, { status: 400 });
  }
  if (body.report !== undefined || (body.question !== undefined && body.handHistory !== undefined)) {
    return NextResponse.json({ error: "Follow-ups require a saved review ID, not a supplied report or hand." }, { status: 400 });
  }
  if (body.question !== undefined || body.reviewId !== undefined) {
    return handleResearchFollowUp(request,body.reviewId,body.question);
  }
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
  if (!isDemo && !canRunResearchHand(normalizedHandHistory)) {
    return NextResponse.json({ error: analysisUnavailableMessage, code: "analysis_unavailable" }, { status: 503 });
  }
  const quotaEnabled = isAnalysisQuotaEnabled(process.env.ANALYSIS_QUOTA_ENABLED);
  let userId: string | undefined;
  let reviewPersisted = false;
  let researchSubject: string | undefined;
  let quota: { requestId: string; fingerprint: string; store: AnalysisQuotaStore } | undefined;
  let anonymousSetCookie: string | undefined;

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

      const fingerprint = createAnalysisInputFingerprint("groq-free-research-v4\n"+normalizedHandHistory);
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
        store = createSupabaseAnalysisQuotaStore();
      } else {
        try {
          const identity = createAnonymousAnalysisIdentity({
            cookieHeader: request.headers.get("cookie"),
            visitorId: body.visitorId,
            secret: process.env.ANALYSIS_ANONYMOUS_COOKIE_SECRET,
          });
          quotaSubjectId = identity.subjectHash;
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
      researchSubject = quotaSubjectId;
    }
  }

  const demoReport = demo ? createDemoReport(demo.id) : undefined;
  const result = demo
    ? demoReport
      ? { ok: true as const, report: demoReport }
      : { ok: false as const, code: "analysis_unavailable" as const, error: "Sample analysis is temporarily unavailable." }
    : await runResearchAnalysis(normalizedHandHistory, researchSubject);

  if (!result.ok) {
    if (quota) await safelyReleaseQuota(quota);
    return jsonWithAnonymousCookie(
      { error: result.error, code: result.code },
      result.code === "analysis_unavailable" ? 503 : result.code === "ai_capacity_reached" ? 429 : 422,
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
        await safelyReleaseQuota(quota);
        return jsonWithAnonymousCookie({ error: "Analysis could not be confirmed. Please retry." }, 409, anonymousSetCookie);
      }
    } catch (error) {
      console.error("[Kevixo analysis quota confirmation failed]", {
        error: getErrorDetails(error),
      });
      await safelyReleaseQuota(quota);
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
        aiVersion: isDemo ? undefined : "groq-free-research-v4",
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

async function readBoundedBody(request: Request) {
  if (!request.body) return "";
  const stream=request.body.getReader();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0, text="";
  try {
    for (;;) {
      const {done,value}=await stream.read();
      if(done) return text+decoder.decode();
      size+=value.byteLength;
      if(size>24_000) { await stream.cancel(); return null; }
      text+=decoder.decode(value,{stream:true});
    }
  } finally { stream.releaseLock(); }
}

async function runResearchAnalysis(handHistory: string, subject?: string) {
  try { return await analyzeHandHistory(handHistory, subject ? {transport:researchTransport(subject)} : undefined); }
  catch { return {ok:false as const,code:"analysis_unavailable" as const,error:analysisUnavailableMessage}; }
}

async function handleResearchFollowUp(request: Request, reviewId?: string, question?: string) {
  if (!reviewId || !isValidRequestId(reviewId) || !question || !researchQuestions.some(q=>q===question)) {
    return NextResponse.json({ error: "Choose a supported study question for a saved review." }, { status: 400 });
  }
  if (process.env.KEVIXO_AI_RESEARCH_ENABLED !== "true" || process.env.KEVIXO_GROQ_FREE_CONFIRMED !== "true") {
    return NextResponse.json({ error: analysisUnavailableMessage }, { status: 503 });
  }
  try {
    const user=await getUserFromRequest(request);
    if (!user) return NextResponse.json({ error: "Sign in to ask about your saved review." }, { status: 401 });
    if (!await isCoachUser(user.id)) return NextResponse.json({ error: "Research follow-ups require Coach access." }, { status: 403 });
    const review=await findHandReviewForUserByReviewId(user.id,reviewId);
    if (!review || review.aiVersion!=="groq-free-research-v4" || review.reviewSource!=="hand_history") {
      return NextResponse.json({ error: "Saved research review is not available." }, { status: 404 });
    }
    const text=parseHandHistory(review.handHistory).normalizedText || review.handHistory;
    if (!canRunResearchHand(text)) return NextResponse.json({ error: analysisUnavailableMessage }, { status: 503 });
    const result=await answerFollowUpQuestion({handHistory:text,question,context:{transport:researchTransport(user.id)}});
    return NextResponse.json(result,result.ok ? {status:200} : {status:result.capacity?429:503});
  } catch {
    return NextResponse.json({ error: analysisUnavailableMessage }, { status: 503 });
  }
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
