"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/site-header";
import { ReviewShareCard } from "@/components/review-share-card";
import { PokerReplayLab } from "@/components/poker-replay-lab";
import {
  trackAnalyze,
  trackDemoSelected,
  trackFeedback,
  trackFunnelEvent,
  trackLocalAnalysis,
  trackReviewCompleted,
} from "@/lib/analytics";
import { demoHands } from "@/lib/demo-hands";
import { readImportedHandModel } from "@/lib/hand-import";
import {
  buildMemoryEntry,
  createPlayerMemory,
  getEstablishedPatternInsight,
  getPlayerMemoryInsights,
  saveReviewToMemory,
  type PlayerMemoryEntry,
} from "@/lib/player-memory";
import {
  buildReviewFeedbackEntry,
  usefulPartOptions,
  type UsefulPart,
} from "@/lib/review-feedback";
import { findStoredReview, saveStoredReview } from "@/lib/review-store";
import { buildReviewNextSteps } from "@/lib/review-next-steps";
import { getKevixoVisitorId, saveGrowthEvent, saveReviewEmail } from "@/lib/growth-client";
import { getAuthHeaders, hasPrivateLibraryIdentityChanged } from "@/lib/auth-client";
import { parseHandHistory } from "@/lib/hand-history/parser";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { CoachingReport } from "@/services/ai";
import { getAnalysisSource, shouldTrackReviewCompletionInStorage } from "@/lib/analytics-context";
import { createLocalAnalysis, type LocalAnalysisResult } from "@/lib/local-analysis";
import { isAiCoachingAvailable } from "@/lib/service-availability";
import { formatMoney } from "@/lib/poker-lab/model";

const loadingSteps = [
  "Reading hand history",
  "Understanding positions",
  "Building opponent range",
  "Calculating decisions",
  "Detecting leaks",
  "Writing coaching report",
];

const minimumLoadingMs = 3200;
const aiCoachingAvailable = isAiCoachingAvailable();

type AnalyzeResponse =
  | { ok: true; report: CoachingReport; analysisSource?: "demo" | "user_hand"; reviewPersisted?: boolean }
  | { ok: false; error: string };

type ErrorResponse = { error?: string; code?: string };

type ReviewLookupResponse = {
  ok: boolean;
  review?: {
    reviewId: string;
    createdAt: string;
    handHistory: string;
    report: CoachingReport | null;
    analysisKind?: "ai_review" | "local_analysis";
    title?: string;
  };
  error?: string;
};

export default function ReviewPage() {
  const hasTrackedReviewView = useRef(false);
  const localReplayRef = useRef<HTMLDivElement>(null);
  const activeAccount = useRef<string | null | undefined>(undefined);
  const analysisRequestRef = useRef<{ hand: string; requestId: string } | null>(null);
  const [handHistory, setHandHistory] = useState(demoHands[0].hand);
  const [selectedDemoId, setSelectedDemoId] = useState(demoHands[0].id);
  const [report, setReport] = useState<CoachingReport | null>(null);
  const [localAnalysis, setLocalAnalysis] = useState<Extract<LocalAnalysisResult, { ok: true }> | null>(null);
  const [localAnalysisError, setLocalAnalysisError] = useState("");
  const [reportSource, setReportSource] = useState<"demo" | "user_hand" | null>(null);
  const [isReportPersisted, setIsReportPersisted] = useState(false);
  const [memoryReviews, setMemoryReviews] = useState<PlayerMemoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [error, setError] = useState("");
  const [analysisErrorCode, setAnalysisErrorCode] = useState("");
  const [reviewLookupMessage, setReviewLookupMessage] = useState("");
  const [feedbackUsefulPart, setFeedbackUsefulPart] = useState<UsefulPart>("Biggest Mistake");
  const [feedbackImprovement, setFeedbackImprovement] = useState("");
  const [feedbackEmail, setFeedbackEmail] = useState("");
  const [isFeedbackDismissed, setIsFeedbackDismissed] = useState(false);
  const [isFeedbackSent, setIsFeedbackSent] = useState(false);
  const [isFeedbackSaving, setIsFeedbackSaving] = useState(false);
  const [feedbackStatusMessage, setFeedbackStatusMessage] = useState(
    "No account required. Feedback helps improve Kevixo.",
  );
  const [saveEmail, setSaveEmail] = useState("");
  const [saveEmailStatus, setSaveEmailStatus] = useState("Email is optional.");
  const [isSaveEmailSaving, setIsSaveEmailSaving] = useState(false);
  const [isSaveEmailSent, setIsSaveEmailSent] = useState(false);
  const [accountUserId, setAccountUserId] = useState<string | null>(null);
  const [saveAllowedFor, setSaveAllowedFor] = useState<string | null>(null);
  const isAccountConnected = Boolean(accountUserId);
  const canSaveLocalHand = accountUserId !== null && saveAllowedFor === accountUserId;
  const [isGuestSignupNoticeDismissed, setIsGuestSignupNoticeDismissed] = useState(false);
  const [localSaveStatus, setLocalSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [localSaveMessage, setLocalSaveMessage] = useState("");
  const localSaveRequestId = useRef(crypto.randomUUID());

  const loadStoredReviewFromServer = useCallback(async (reviewId: string) => {
    try {
      const headers = await getAuthHeaders();
      let response = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, { headers });
      let payload = (await response.json()) as ReviewLookupResponse;

      if (!response.ok || !payload.ok || !payload.review) {
        response = await fetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, { headers });
        payload = (await response.json()) as ReviewLookupResponse;
      }

      if (!response.ok || !payload.ok || !payload.review) {
        throw new Error(payload.error ?? "Review not available.");
      }

      setHandHistory(payload.review.handHistory);
      setSelectedDemoId("");
      if (payload.review.analysisKind === "local_analysis") {
        const restored = createLocalAnalysis(payload.review.handHistory);
        if (!restored.ok) throw new Error(restored.error);
        setLocalAnalysis(restored);
        setReport(null);
        setLocalSaveStatus("saved");
        setLocalSaveMessage("Saved to your private hand library.");
      } else if (payload.review.report) {
        setReport(payload.review.report);
        setLocalAnalysis(null);
        setIsReportPersisted(true);
        saveStoredReview(window.localStorage, {
          reviewId: payload.review.report.reviewId,
          createdAt: payload.review.createdAt,
          handHistory: payload.review.handHistory,
          report: payload.review.report,
        });
      } else {
        throw new Error("Review data is incomplete.");
      }
      setReviewLookupMessage("");
      setIsGuestSignupNoticeDismissed(false);
    } catch {
      setReviewLookupMessage("Review not available.");
    }
  }, []);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      setMemoryReviews(createPlayerMemory(window.localStorage).read());
      const importedHand = readImportedHandModel(window.localStorage);
      const reviewId = new URLSearchParams(window.location.search).get("reviewId");

      if (reviewId) {
        const storedReview = findStoredReview(window.localStorage, reviewId);

        if (storedReview) {
          setHandHistory(storedReview.handHistory);
          setSelectedDemoId("");
          setReport(storedReview.report);
          setIsReportPersisted(false);
          setReviewLookupMessage("");
          setIsGuestSignupNoticeDismissed(false);
        } else {
          setReviewLookupMessage("Loading review...");
          void loadStoredReviewFromServer(reviewId);
        }
      }

      if (!reviewId && importedHand) {
        setHandHistory(importedHand);
        setSelectedDemoId("");
      }

      if (!reviewId && new URLSearchParams(window.location.search).get("resumeLocal") === "1") {
        const pending = window.sessionStorage.getItem("kevixo.pending-local-hand.v1");
        if (pending) {
          setHandHistory(pending);
          setSelectedDemoId("");
          const restored = createLocalAnalysis(pending);
          if (restored.ok) setLocalAnalysis(restored);
        }
      }
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [loadStoredReviewFromServer]);

  useEffect(() => {
    if (hasTrackedReviewView.current) {
      return;
    }

    hasTrackedReviewView.current = true;
    trackFunnelEvent("review_viewed");
    void saveGrowthEvent("review_viewed");
  }, []);

  useEffect(() => {
    if (!isLoading) {
      return;
    }

    const interval = window.setInterval(() => {
      setActiveStep((current) => Math.min(current + 1, loadingSteps.length - 1));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isLoading]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      const previousUserId = activeAccount.current;
      activeAccount.current = nextUserId;
      if (hasPrivateLibraryIdentityChanged(previousUserId, nextUserId) &&
        new URLSearchParams(window.location.search).has("reviewId")) {
        window.location.reload();
        return;
      }
      if (hasPrivateLibraryIdentityChanged(previousUserId, nextUserId)) {
        localSaveRequestId.current = crypto.randomUUID();
        setLocalSaveStatus("idle");
        setLocalSaveMessage("");
      }
      setSaveAllowedFor((allowed) => allowed === nextUserId ? allowed : null);
      setAccountUserId(nextUserId);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!accountUserId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const headers = await getAuthHeaders();
        if (!headers.Authorization || controller.signal.aborted) return;
        const response = await fetch("/api/reviews?capability=save-hand", {
          headers, cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) return;
        const result = await response.json() as { canSaveLocalHand?: boolean };
        if (!controller.signal.aborted && result.canSaveLocalHand === true) {
          setSaveAllowedFor(accountUserId);
        }
      } catch {
        // The private save control stays hidden if permission cannot be confirmed.
      }
    })();
    return () => controller.abort();
  }, [accountUserId]);

  useEffect(() => {
    const target = localReplayRef.current;
    if (!localAnalysis || !target) return;

    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", behavior: "instant" });
  }, [localAnalysis]);

  const trimmedHand = handHistory.trim();
  const characterCount = handHistory.length;
  const parsedHand = useMemo(() => parseHandHistory(handHistory), [handHistory]);
  const canAnalyze = useMemo(() => trimmedHand.length > 0 && !isLoading, [trimmedHand, isLoading]);

  function handleLocalAnalysis() {
    trackLocalAnalysis("started");
    const result = createLocalAnalysis(handHistory);
    if (!result.ok) {
      setLocalAnalysis(null);
      setLocalAnalysisError(result.error);
      trackLocalAnalysis("failed", result.error.includes("PokerStars") ? "unsupported_format" : "incomplete_hand");
      return;
    }
    setReport(null);
    setReportSource(null);
    setLocalAnalysis(result);
    localSaveRequestId.current = crypto.randomUUID();
    setLocalSaveStatus("idle");
    setLocalSaveMessage("");
    setLocalAnalysisError("");
    setError("");
    setAnalysisErrorCode("");
    trackLocalAnalysis("completed");
  }

  async function handleSaveLocalHand() {
    if (!canSaveLocalHand || !localAnalysis || localSaveStatus === "saving" || localSaveStatus === "saved") return;
    // Keep the action tied to the analyzed hand even if the user starts a new analysis.
    const saveRequestId = localSaveRequestId.current;
    setLocalSaveStatus("saving");
    setLocalSaveMessage("Saving your private hand…");
    try {
      const headers = await getAuthHeaders();
      if (localSaveRequestId.current !== saveRequestId || activeAccount.current !== accountUserId) return;
      if (!headers.Authorization) throw new Error("Sign in again before saving this private hand.");
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ handHistory, saveRequestId }),
      });
      const payload = await response.json() as { ok?: boolean; error?: string; review?: { reviewId?: string } };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "Hand could not be saved.");
      if (localSaveRequestId.current !== saveRequestId) return;
      setLocalSaveStatus("saved");
      setLocalSaveMessage("Saved to your private hand library.");
      window.sessionStorage.removeItem("kevixo.pending-local-hand.v1");
    } catch (caughtError) {
      if (localSaveRequestId.current !== saveRequestId) return;
      setLocalSaveStatus("error");
      setLocalSaveMessage(caughtError instanceof Error ? caughtError.message : "Hand could not be saved.");
    }
  }

  function preserveLocalHandForAuth() {
    window.sessionStorage.setItem("kevixo.pending-local-hand.v1", handHistory);
  }

  async function handleAnalyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!trimmedHand) {
      setError("Paste a complete hand history before analyzing.");
      return;
    }

    setError("");
    setAnalysisErrorCode("");
    setReport(null);
    setIsReportPersisted(false);
    setReportSource(null);
    setIsLoading(true);
    setActiveStep(0);
    setFeedbackUsefulPart("Biggest Mistake");
    setFeedbackImprovement("");
    setFeedbackEmail("");
    setIsFeedbackDismissed(false);
    setIsFeedbackSent(false);
    setIsFeedbackSaving(false);
    setFeedbackStatusMessage("No account required. Feedback helps improve Kevixo.");
    setSaveEmail("");
    setSaveEmailStatus("Email is optional.");
    setIsSaveEmailSaving(false);
    setIsSaveEmailSent(false);
    setIsGuestSignupNoticeDismissed(false);
    setReviewLookupMessage("");
    const analysisSource = getAnalysisSource(selectedDemoId);
    trackAnalyze(analysisSource);
    trackFunnelEvent("review_started", { analysis_source: analysisSource });
    void saveGrowthEvent("review_started");

    const requestHand = parsedHand.normalizedText || trimmedHand;
    const requestId = analysisRequestRef.current?.hand === requestHand
      ? analysisRequestRef.current.requestId
      : crypto.randomUUID();
    analysisRequestRef.current = { hand: requestHand, requestId };

    try {
      const [response] = await Promise.all([
        fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
          body: JSON.stringify({ handHistory, requestId, visitorId: getKevixoVisitorId() }),
        }),
        wait(minimumLoadingMs),
      ]);

      const payload = (await response.json()) as AnalyzeResponse | ErrorResponse;

      if (!response.ok || !("ok" in payload)) {
        throw new AnalyzeRequestError(
          getResponseError(payload, "Kevixo could not analyze this hand."),
          "code" in payload ? payload.code : undefined,
        );
      }

      if (!payload.ok) {
        throw new Error(payload.error);
      }

      setReport(payload.report);
      setIsReportPersisted(Boolean(payload.reviewPersisted));
      const completedSource = payload.analysisSource ?? analysisSource;
      setReportSource(completedSource);
      saveStoredReview(window.localStorage, {
        reviewId: payload.report.reviewId,
        createdAt: new Date().toISOString(),
        handHistory,
        report: payload.report,
      });
      if (shouldTrackReviewCompletionInStorage(window.localStorage, payload.report.reviewId)) {
        trackReviewCompleted(payload.report, completedSource);
        trackFunnelEvent("analyze_succeeded", {
          analysis_source: completedSource,
        });
        void saveGrowthEvent("review_completed", payload.report.reviewId);
        void saveGrowthEvent("analyze_succeeded", payload.report.reviewId);
      }
      const nextMemoryReviews = saveReviewToMemory(
        createPlayerMemory(window.localStorage),
        buildMemoryEntry(payload.report, completedSource === "demo"),
      );
      setMemoryReviews(nextMemoryReviews);
      analysisRequestRef.current = null;
    } catch (caughtError) {
      trackFunnelEvent("analyze_failed", { analysis_source: analysisSource });
      void saveGrowthEvent("analyze_failed");
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Network error. Please try again with the same hand history.",
      );
      setAnalysisErrorCode(caughtError instanceof AnalyzeRequestError ? caughtError.code ?? "" : "");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!report || isFeedbackSaving) {
      return;
    }

    const normalizedEmail = feedbackEmail.trim();

    if (normalizedEmail && !isValidFeedbackEmail(normalizedEmail)) {
      setFeedbackStatusMessage("Please enter a valid email address, or leave it blank.");
      return;
    }

    const feedbackEntry = buildReviewFeedbackEntry({
      usefulPart: feedbackUsefulPart,
      improvement: feedbackImprovement,
      grade: report.grade,
      email: normalizedEmail || undefined,
      reviewId: report.reviewId,
      browser: window.navigator.userAgent,
      userAgent: window.navigator.userAgent,
      sourcePage: "/review",
    });

    setIsFeedbackSaving(true);

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
        body: JSON.stringify(feedbackEntry),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        feedback?: typeof feedbackEntry;
        error?: string;
        supabaseError?: {
          code?: string;
          message?: string;
          details?: string;
          hint?: string;
        };
      };

      if (!response.ok || !payload.ok || !payload.feedback) {
        throw new Error(formatFeedbackInsertError(payload));
      }

      trackFeedback({
        usefulPart: payload.feedback.usefulPart,
        hasImprovementText: payload.feedback.improvement.length > 0,
      });
      setFeedbackImprovement(payload.feedback.improvement);
      setFeedbackEmail(payload.feedback.email ?? "");
      setIsFeedbackSent(true);
      setFeedbackStatusMessage("Feedback sent. Thank you.");
    } catch (caughtError) {
      setFeedbackImprovement(feedbackEntry.improvement);
      setFeedbackEmail(feedbackEntry.email ?? "");
      setIsFeedbackSent(false);
      setFeedbackStatusMessage(
        caughtError instanceof Error
          ? caughtError.message
          : "Insert failed: Feedback database is unavailable.",
      );
    } finally {
      setIsFeedbackSaving(false);
    }
  }

  function loadDemoHand(demo = demoHands[0]) {
    setSelectedDemoId(demo.id);
    setHandHistory(demo.hand);
    setReport(null);
    setIsReportPersisted(false);
    setReportSource(null);
    setError("");
    setAnalysisErrorCode("");
    setLocalAnalysis(null);
    setLocalAnalysisError("");
    setReviewLookupMessage("");
    trackDemoSelected(demo.id);
  }

  function handleReviewAnotherHand() {
    setSelectedDemoId("");
    setHandHistory("");
    setReport(null);
    setIsReportPersisted(false);
    setReportSource(null);
    setError("");
    setAnalysisErrorCode("");
    setReviewLookupMessage("");
    setLocalAnalysis(null);
    setLocalAnalysisError("");

    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      document.getElementById("hand-history")?.focus();
    });
  }
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader />

      <section className="mx-auto w-full max-w-[1100px] px-5 pb-16 pt-8 md:pb-24 md:pt-10">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
            AI Hand Review
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-50 md:text-5xl">
            Free AI Poker Hand Analyzer
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-slate-400">
            One free hand analysis without signing up. Try a built-in demo, paste a
            text-based hand history, or enter the hand manually.
          </p>
          <p className="mx-auto mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            Free accounts receive 10 successful analyses per UTC calendar month. Coach subscription: $9.99/month, with no monthly analysis quota.
          </p>
        </div>

        <PlayerMemoryCard reviews={memoryReviews} isAccountConnected={isAccountConnected} />

        <Card className="mt-7 p-5 md:p-6">
          <form onSubmit={handleAnalyze}>
            <div id="demo-hands" className="mb-6 scroll-mt-24">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>Try Demo Hand</CardTitle>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    Start instantly with a realistic poker spot. No platform account required.
                  </p>
                </div>
                <span className="hidden rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary sm:inline-flex">
                  10 sec demo
                </span>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-5">
                {demoHands.map((demo) => {
                  const isSelected = selectedDemoId === demo.id;

                  return (
                    <button
                      key={demo.id}
                      type="button"
                      onClick={() => {
                        loadDemoHand(demo);
                      }}
                      className={[
                        "rounded-xl border p-3 text-left transition duration-200 hover:-translate-y-0.5",
                        isSelected
                          ? "border-primary/55 bg-primary/10 shadow-[0_0_28px_rgba(59,201,255,0.14)]"
                          : "border-slate-800 bg-slate-950/46 hover:border-primary/30",
                      ].join(" ")}
                      aria-pressed={isSelected}
                    >
                      <span className="block text-sm font-semibold text-slate-50">
                        {demo.title}
                      </span>
                      <span className="mt-1 block text-xs font-medium text-primary">
                        {demo.spot}
                      </span>
                      <span className="mt-2 block text-xs leading-5 text-slate-500">
                        {demo.detail}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div id="hand-history" className="flex scroll-mt-24 items-center justify-between gap-4">
              <div>
                <label htmlFor="hand-history-input" className="text-sm font-medium text-slate-200">
                  Paste your hand history
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  Supports PokerStars, GGPoker, WPT, ACR and more. No manual formatting required.
                </p>
              </div>
              <p className="text-xs text-slate-500" aria-live="polite">
                {characterCount.toLocaleString()} characters
              </p>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                {parsedHand.platform}
              </span>
              {parsedHand.normalizationNotes.length > 0 ? (
                <span className="rounded-full border border-slate-800 bg-slate-950/48 px-3 py-1 text-xs font-semibold text-slate-400">
                  Formatting cleaned
                </span>
              ) : null}
            </div>

            <Textarea
              id="hand-history-input"
              value={handHistory}
              onChange={(event) => {
                setSelectedDemoId("");
                setHandHistory(event.target.value);
                setLocalAnalysis(null);
                setLocalAnalysisError("");
              }}
              placeholder="Paste a complete hand history here..."
              aria-describedby={error ? "review-error" : "character-counter"}
              className="mt-3 min-h-[260px]"
            />

            <div id="character-counter" className="sr-only">
              {characterCount} characters entered.
            </div>

            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  disabled={!canAnalyze}
                  onClick={handleLocalAnalysis}
                  className="min-w-36 shadow-[0_0_28px_rgba(59,201,255,0.18)] hover:-translate-y-0.5"
                >
                  Analyze Hand — Free
                </Button>
                <Button type="submit" variant="secondary" disabled={!canAnalyze || !aiCoachingAvailable}>AI Coaching Unavailable</Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => loadDemoHand()}
                >
                  Reset Demo
                </Button>
              </div>
              <p className="max-w-sm text-sm leading-6 text-slate-500">
                Visualize your hand, explore equity, and review the math. No AI credits required.
              </p>
            </div>
            {localAnalysisError ? <LocalAnalysisUnavailable message={localAnalysisError} /> : null}
            <p className="mt-4 text-sm leading-6 text-slate-500">
              AI Coaching is currently unavailable. Local Analysis runs in this browser and does not call OpenAI or use an analysis credit.
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Existing AI entitlement rules remain: One free real hand analysis. No signup required. Demo hands and follow-up questions do not use analysis credits. These allowances are not used while AI Coaching is unavailable.
            </p>
          </form>
        </Card>

        {isLoading ? <LoadingState activeStep={activeStep} /> : null}
        {reviewLookupMessage ? <ReviewUnavailable message={reviewLookupMessage} /> : null}
        {error && (analysisErrorCode === "anonymous_analysis_limit_reached" || analysisErrorCode === "free_monthly_analysis_limit_reached") ? (
          <AnalysisQuotaLimit code={analysisErrorCode} message={error} />
        ) : error && analysisErrorCode === "invalid_input" ? (
          <HandCompletionAssistant handHistory={handHistory} onTryDemo={() => loadDemoHand()} />
        ) : error ? (
          <AnalysisUnavailable message={error} />
        ) : null}
        {report && reportSource === "demo" ? <SampleAnalysisNotice /> : null}
        {localAnalysis ? <LocalAnalysisSummary result={localAnalysis} /> : null}
        {localAnalysis && canSaveLocalHand ? <LocalHandSaveCard isAccountConnected={isAccountConnected} status={localSaveStatus} message={localSaveMessage} onSave={handleSaveLocalHand} onPreserveForAuth={preserveLocalHandForAuth} /> : null}
        {localAnalysis ? (
          <div ref={localReplayRef} role="group" aria-label="Local analysis replay" tabIndex={-1} className="scroll-mt-4">
            <PokerReplayLab key={`local-${handHistory}`} handHistory={handHistory} source="user_hand" />
          </div>
        ) : null}
        {report ? <PokerReplayLab key={handHistory} handHistory={handHistory} report={report} source={reportSource ?? "user_hand"} /> : null}
        {report ? <ReportCards report={report} /> : null}
        {report ? <ReviewShareCard report={report} handHistory={reportSource === "demo" ? handHistory : undefined} isSample={reportSource === "demo"} /> : null}
        {report ? (
          <ReviewNextSteps
            onReviewAnotherHand={handleReviewAnotherHand}
            report={report}
            reviews={memoryReviews}
          />
        ) : null}
        {report ? (
          <ReviewConversionFlow
            isAccountConnected={isAccountConnected}
            isReportPersisted={isReportPersisted}
            isGuestNoticeDismissed={isGuestSignupNoticeDismissed}
            reviewId={report.reviewId}
            onDismissGuestNotice={() => setIsGuestSignupNoticeDismissed(true)}
          />
        ) : null}
        {report && reportSource !== "demo" && !isAccountConnected && !isSaveEmailSent ? (
          <SaveReviewsCard
            email={saveEmail}
            isSaving={isSaveEmailSaving}
            isSent={isSaveEmailSent}
            statusMessage={saveEmailStatus}
            onEmailChange={setSaveEmail}
            onSubmit={async (event) => {
              event.preventDefault();

              if (isSaveEmailSaving || isSaveEmailSent) {
                return;
              }

              const normalizedEmail = saveEmail.trim();

              if (!normalizedEmail) {
                setSaveEmailStatus("No problem. Your review is saved in this browser.");
                return;
              }

              if (!isValidFeedbackEmail(normalizedEmail)) {
                setSaveEmailStatus("Please enter a valid email address, or leave it blank.");
                return;
              }

              setIsSaveEmailSaving(true);

              try {
                await saveReviewEmail(normalizedEmail, report.reviewId);
                setIsSaveEmailSent(true);
                setSaveEmailStatus("Saved. We'll send useful Kevixo updates when they are ready.");
              } catch (caughtError) {
                setSaveEmailStatus(
                  caughtError instanceof Error
                    ? caughtError.message
                    : "Email could not be saved. Please try again later.",
                );
              } finally {
                setIsSaveEmailSaving(false);
              }
            }}
          />
        ) : null}
        {report && !isFeedbackDismissed ? (
          <FeedbackWidget
            improvement={feedbackImprovement}
            email={feedbackEmail}
            isSaving={isFeedbackSaving}
            isSent={isFeedbackSent}
            statusMessage={feedbackStatusMessage}
            usefulPart={feedbackUsefulPart}
            onDismiss={() => setIsFeedbackDismissed(true)}
            onEmailChange={setFeedbackEmail}
            onImprovementChange={setFeedbackImprovement}
            onSubmit={handleFeedbackSubmit}
            onUsefulPartChange={setFeedbackUsefulPart}
          />
        ) : null}
      </section>
    </main>
  );
}

function ReviewNextSteps({
  onReviewAnotherHand,
  report,
  reviews,
}: {
  onReviewAnotherHand: () => void;
  report: CoachingReport;
  reviews: PlayerMemoryEntry[];
}) {
  const steps = buildReviewNextSteps({
    report,
    reviewCount: reviews.length,
    patternInsight: getEstablishedPatternInsight(reviews) ?? undefined,
  });

  return (
    <section className="fade-in mt-6" aria-label="Next study steps">
      <Card className="border-primary/35 bg-primary/10 p-5 md:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Your next study move
        </p>
        <CardTitle className="mt-3">Put this review into your next decision</CardTitle>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">
          Treat this as a practical coaching cue for a similar spot, not a solver verdict.
        </p>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <NextStep label="Next decision" value={steps.nextDecision} />
          <NextStep label="Check first next time" value={steps.nextCheck} />
          <NextStep label="5-minute practice" value={steps.practice} />
        </div>

        <p className="mt-5 max-w-3xl rounded-xl border border-slate-800 bg-slate-950/48 p-4 text-sm leading-6 text-slate-300">
          {steps.historyMessage}
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Button type="button" onClick={onReviewAnotherHand}>
            Review another hand
          </Button>
          <Button asChild variant="secondary">
            <Link href="/progress">My Next Training</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/my-reviews">Open My Reviews</Link>
          </Button>
        </div>
      </Card>
    </section>
  );
}

function NextStep({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/48 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-3 text-sm leading-6 text-slate-100">{value}</p>
    </div>
  );
}
function ReviewConversionFlow({
  isAccountConnected,
  isReportPersisted,
  isGuestNoticeDismissed,
  onDismissGuestNotice,
  reviewId,
}: {
  isAccountConnected: boolean;
  isReportPersisted: boolean;
  isGuestNoticeDismissed: boolean;
  onDismissGuestNotice: () => void;
  reviewId: string;
}) {
  const signupHref = `/signup?redirect=${encodeURIComponent(
    `/review?reviewId=${encodeURIComponent(reviewId)}`,
  )}`;

  return (
    <section className="fade-in mt-6 grid gap-5" aria-label="Save review and next steps">
      {isAccountConnected && isReportPersisted ? (
        <Card className="border-emerald-400/20 bg-emerald-400/5 p-5 md:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Your review is saved to your Kevixo account.</CardTitle>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                You can revisit this hand from your review history whenever you want to study it
                again.
              </p>
            </div>
            <Button asChild variant="secondary">
              <Link href="/my-reviews">View My Reviews</Link>
            </Button>
          </div>
        </Card>
      ) : !isAccountConnected && !isGuestNoticeDismissed ? (
        <Card className="border-primary/30 bg-primary/5 p-5 md:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div>
              <CardTitle>Save this review permanently</CardTitle>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
                You&apos;re currently using Guest Mode. This review is only stored in this browser.
                Create a free account to keep your coaching history across devices.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
              <Button asChild>
                <Link href={signupHref}>Create Free Account</Link>
              </Button>
              <button
                type="button"
                onClick={onDismissGuestNotice}
                className="rounded-xl border border-slate-800 px-4 py-2 text-sm font-semibold text-slate-400 transition duration-200 hover:border-slate-600 hover:text-slate-100 active:scale-[0.98]"
              >
                Continue as Guest
              </button>
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="border-slate-800 bg-slate-950/58 p-5 md:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <CardTitle>Keep building your study habit</CardTitle>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Save your reviews, use Daily practice, and revisit your progress whenever you want to
              work on the next decision.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link href="/progress">View Progress</Link>
          </Button>
        </div>
      </Card>
    </section>
  );
}

function SaveReviewsCard({
  email,
  isSaving,
  isSent,
  statusMessage,
  onEmailChange,
  onSubmit,
}: {
  email: string;
  isSaving: boolean;
  isSent: boolean;
  statusMessage: string;
  onEmailChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Card className="fade-in mt-6 border-primary/20 bg-slate-950/58 p-5 md:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <CardTitle>Save your reviews</CardTitle>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Enter your email to receive future improvements and keep your coaching history.
          </p>
        </div>
        <Button asChild variant="secondary">
            <Link href="/progress">My Next Training</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/my-reviews">Open My Reviews</Link>
          </Button>
      </div>

      <form onSubmit={onSubmit} className="mt-5 grid gap-3 md:grid-cols-[1fr_auto] md:items-start">
        <div>
          <label htmlFor="save-review-email" className="sr-only">
            Email
          </label>
          <input
            id="save-review-email"
            value={email}
            onChange={(event) => onEmailChange(event.target.value.slice(0, 120))}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="Email address (optional)"
            className="min-h-11 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-4 text-sm text-slate-100 placeholder:text-slate-600 focus:border-primary/55 focus:outline-none"
          />
          <p className="mt-2 text-xs leading-5 text-slate-500" role="status" aria-live="polite">
            {statusMessage}
          </p>
        </div>
        <Button type="submit" disabled={isSaving || isSent}>
          {isSaving ? "Saving..." : isSent ? "Saved" : "Save"}
        </Button>
      </form>
    </Card>
  );
}

function ReviewUnavailable({ message }: { message: string }) {
  return (
    <Card className="fade-in mt-8 border-slate-800 bg-slate-950/48 p-5 md:p-6">
      <CardTitle>{message}</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        This review may have been created in another browser or cleared from local storage.
      </p>
    </Card>
  );
}

function AnalysisUnavailable({ message }: { message: string }) {
  return (
    <Card className="fade-in mt-8 border-amber-400/25 bg-amber-400/5 p-5 md:p-6" id="review-error">
      <CardTitle>Analysis unavailable</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-200" role="status">
        {message}
      </p>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        Your hand details are still here. Please try again when the analysis service is available.
      </p>
    </Card>
  );
}

function LocalAnalysisUnavailable({ message }: { message: string }) {
  return (
    <Card className="fade-in mt-8 border-amber-400/25 bg-amber-400/5 p-5 md:p-6" id="local-analysis-error">
      <CardTitle>Local analysis needs more hand detail</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-200" role="status">{message}</p>
      <p className="mt-2 text-sm leading-6 text-slate-400">Paste a completed PokerStars NLHE history with seats, stacks, Hero cards, board cards, actions, and the summary. Your input has been kept.</p>
    </Card>
  );
}

function LocalAnalysisSummary({ result }: { result: Extract<LocalAnalysisResult, { ok: true }> }) {
  const { hand, summary } = result;
  const money = (value: number) => formatMoney(value, hand.currency, hand.unitScale);
  return (
    <Card className="fade-in mt-8 border-emerald-400/25 bg-emerald-400/5 p-5 md:p-6" aria-label="Local Analysis summary">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">Local Analysis</p>
      <CardTitle className="mt-2">Mathematical facts, not AI coaching or GTO advice.</CardTitle>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <LocalFact label="Decision point" value={summary.street} />
        <LocalFact label="Final recorded pot" value={money(summary.finalPot)} />
        <LocalFact label="Hero contribution" value={money(summary.heroContribution)} />
        <LocalFact label="Required equity" value={summary.requiredEquity == null ? "Not available" : `${summary.requiredEquity}%`} />
      </div>
      <p className="mt-4 text-xs leading-5 text-slate-400">The default point is the latest deterministic heads-up decision supported by the action ledger. Opponent ranges remain explicit user assumptions. No grade, leak score, best action, EV claim, or opponent range is inferred.</p>
      {summary.limitations.length ? <p className="mt-3 text-xs leading-5 text-amber-200">Data limits: {summary.limitations.join(" ")}</p> : null}
    </Card>
  );
}

function LocalHandSaveCard({
  isAccountConnected,
  status,
  message,
  onSave,
  onPreserveForAuth,
}: {
  isAccountConnected: boolean;
  status: "idle" | "saving" | "saved" | "error";
  message: string;
  onSave: () => void;
  onPreserveForAuth: () => void;
}) {
  const redirect = encodeURIComponent("/review?resumeLocal=1");
  return (
    <Card className="fade-in mt-6 border-primary/25 bg-primary/5 p-5 md:p-6" aria-label="Save Local Analysis">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <CardTitle>Save Hand</CardTitle>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Save this Local Analysis to your private hand library. Nothing is uploaded until you confirm.</p>
          <p className="mt-2 text-xs leading-5 text-slate-500" role="status" aria-live="polite">{message || (isAccountConnected ? "Ready to save privately." : "Sign in or create a free account to save across devices.")}</p>
        </div>
        {isAccountConnected ? (
          <Button type="button" onClick={onSave} disabled={status === "saving" || status === "saved"}>
            {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? "Retry Save" : "Save Hand"}
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link href={`/signup?redirect=${redirect}`} onClick={onPreserveForAuth}>Create Free Account</Link></Button>
            <Button asChild variant="secondary"><Link href={`/login?redirect=${redirect}`} onClick={onPreserveForAuth}>Sign in</Link></Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function LocalFact({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 capitalize text-sm font-semibold text-slate-100">{value}</p></div>;
}

function SampleAnalysisNotice() {
  return (
    <Card className="fade-in mt-8 border-primary/25 bg-primary/5 p-5 md:p-6">
      <CardTitle>Sample Analysis</CardTitle>
      <p className="mt-2 text-sm leading-6 text-slate-300">
        This is a pre-generated example. Submit your own hand for a personalized AI review.
      </p>
    </Card>
  );
}

function FeedbackWidget({
  improvement,
  email,
  isSaving,
  isSent,
  statusMessage,
  usefulPart,
  onDismiss,
  onEmailChange,
  onImprovementChange,
  onSubmit,
  onUsefulPartChange,
}: {
  improvement: string;
  email: string;
  isSaving: boolean;
  isSent: boolean;
  statusMessage: string;
  usefulPart: UsefulPart;
  onDismiss: () => void;
  onEmailChange: (value: string) => void;
  onImprovementChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onUsefulPartChange: (value: UsefulPart) => void;
}) {
  return (
    <Card className="fade-in mt-6 border-primary/20 bg-slate-950/58 p-5 md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <CardTitle>Feedback</CardTitle>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Help shape Kevixo while the review is fresh.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-full border border-slate-800 px-3 py-1 text-xs font-semibold text-slate-400 transition hover:border-slate-600 hover:text-slate-100"
          aria-label="Dismiss feedback"
        >
          Dismiss
        </button>
      </div>

      <form onSubmit={onSubmit} className="mt-5 grid gap-5">
        <fieldset>
          <legend className="text-sm font-medium text-slate-200">
            What was the most useful part of this review?
          </legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {usefulPartOptions.map((option) => {
              const isSelected = usefulPart === option;

              return (
                <label
                  key={option}
                  className={[
                    "flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 text-center text-sm font-semibold transition",
                    isSelected
                      ? "border-primary/55 bg-primary/10 text-primary shadow-[0_0_24px_rgba(59,201,255,0.12)]"
                      : "border-slate-800 bg-slate-950/48 text-slate-300 hover:border-primary/30",
                  ].join(" ")}
                >
                  <input
                    type="radio"
                    name="useful-part"
                    value={option}
                    checked={isSelected}
                    onChange={() => onUsefulPartChange(option)}
                    className="sr-only"
                  />
                  {option}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="feedback-improvement" className="text-sm font-medium text-slate-200">
              What could be improved?
            </label>
            <p className="text-xs text-slate-500" aria-live="polite">
              {improvement.length}/500
            </p>
          </div>
          <Textarea
            id="feedback-improvement"
            value={improvement}
            onChange={(event) => onImprovementChange(event.target.value.slice(0, 500))}
            maxLength={500}
            placeholder="Optional: tell us what would make the coaching more useful..."
            className="mt-3 min-h-32 text-sm leading-6"
          />
        </div>

        <div>
          <label htmlFor="feedback-email" className="text-sm font-medium text-slate-200">
            Email (optional)
          </label>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Leave your email if you&apos;d like us to follow up.
          </p>
          <input
            id="feedback-email"
            value={email}
            onChange={(event) => onEmailChange(event.target.value.slice(0, 120))}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="mt-3 min-h-11 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-4 text-sm text-slate-100 placeholder:text-slate-600 focus:border-primary/55 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button type="submit" className="min-w-40" disabled={isSaving || isSent}>
            {isSaving ? "Sending..." : "Send Feedback"}
          </Button>
          <p className="text-sm text-slate-500" role="status" aria-live="polite">
            {statusMessage}
          </p>
        </div>
      </form>
    </Card>
  );
}

function PlayerMemoryCard({
  isAccountConnected,
  reviews,
}: {
  isAccountConnected: boolean;
  reviews: PlayerMemoryEntry[];
}) {
  const insights = getPlayerMemoryInsights(reviews);
  const latestReview = reviews[0];

  return (
    <Card className="mt-7 border-primary/20 bg-slate-950/58 p-5 md:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <CardTitle>Player Memory</CardTitle>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            {isAccountConnected
              ? "Your reviews can be synced to your Kevixo account."
              : "Your reviews are saved locally. Create an account to sync your history."}
          </p>
        </div>
        <div className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          {isAccountConnected ? "Account Connected" : "Guest Mode"}
        </div>
      </div>

      <div className="mt-5 grid gap-3">
        {insights.map((insight) => (
          <div
            key={insight}
            className="rounded-xl border border-slate-800 bg-slate-950/48 px-4 py-3 text-sm leading-6 text-slate-200"
          >
            {insight}
          </div>
        ))}
      </div>

      {latestReview ? (
        <div className="mt-5 grid gap-3 border-t border-slate-800 pt-5 text-sm md:grid-cols-3">
          <MemoryStat label="Latest Grade" value={latestReview.grade} />
          <MemoryStat label="Last Leak" value={latestReview.leak} />
          <MemoryStat label="Homework" value={latestReview.homework} />
        </div>
      ) : null}
    </Card>
  );
}

function MemoryStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 leading-6 text-slate-100">{value}</p>
    </div>
  );
}

function getResponseError(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  return fallback;
}

class AnalyzeRequestError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = "AnalyzeRequestError";
  }
}

function formatFeedbackInsertError(payload: {
  error?: string;
  supabaseError?: {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
  };
}) {
  const supabaseError = payload.supabaseError;

  if (!supabaseError) {
    return payload.error ?? "Insert failed: Feedback database is unavailable.";
  }

  return [
    `Insert failed: ${supabaseError.message ?? payload.error ?? "Feedback database is unavailable."}`,
    supabaseError.code ? `Code: ${supabaseError.code}` : "",
    supabaseError.details ? `Details: ${supabaseError.details}` : "",
    supabaseError.hint ? `Hint: ${supabaseError.hint}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function isValidFeedbackEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function wait(duration: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, duration);
  });
}

function LoadingState({ activeStep }: { activeStep: number }) {
  return (
    <Card className="fade-in mt-8 p-6">
      <CardTitle>Kevixo is thinking</CardTitle>
      <div className="mt-5 grid gap-3">
        {loadingSteps.map((step, index) => {
          const isDone = index < activeStep;
          const isActive = index === activeStep;

          return (
            <div
              key={step}
              className={[
                "flex items-center gap-3 rounded-xl border px-4 py-3 transition duration-300",
                isActive
                  ? "border-primary/45 bg-primary/10 text-slate-50"
                  : "border-slate-800 bg-slate-950/46 text-slate-500",
              ].join(" ")}
            >
              <span className={isDone || isActive ? "text-primary" : "text-slate-700"}>
                {isDone ? "\u2713" : "\u2022"}
              </span>
              <span className="text-sm font-medium">{step}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function AnalysisQuotaLimit({ code, message }: { code: string; message: string }) {
  const isGuestLimit = code === "anonymous_analysis_limit_reached";

  return (
    <Card className="fade-in mt-8 border-primary/25 bg-primary/5" id="review-error">
      <CardTitle>{isGuestLimit ? "Continue your reviews with a free account" : "Your Free monthly analysis credits are used"}</CardTitle>
      <p className="mt-3 text-base leading-7 text-slate-200" role="status">{message}</p>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        {isGuestLimit
          ? "Your guest trial includes one successful real analysis. Demo hands remain available without using it."
          : "Free analysis credits reset at the start of the next UTC month. Demo hands and follow-up questions do not use analysis credits."}
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        {isGuestLimit ? (
          <>
            <Button asChild><Link href="/signup">Sign up free</Link></Button>
            <Button asChild variant="secondary"><Link href="/login">Log in</Link></Button>
          </>
        ) : (
          <Button asChild><Link href="/pricing">Upgrade to Coach — No monthly product analysis quota</Link></Button>
        )}
      </div>
    </Card>
  );
}

function HandCompletionAssistant({
  handHistory,
  onTryDemo,
}: {
  handHistory: string;
  onTryDemo: () => void;
}) {
  const parsedHand = parseHandHistory(handHistory);
  const missingItems = getMissingHandDetails(handHistory);

  return (
    <Card className="fade-in mt-8 border-primary/25 bg-primary/5" id="review-error">
      <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div>
          <CardTitle>Let&apos;s complete this hand</CardTitle>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-200" role="status">
            Kevixo needs a little more hand detail before it can give useful coaching.
            Add the missing pieces below and run the review again.
          </p>
          <div className="mt-4 grid gap-2 text-sm leading-6 text-slate-300">
            {parsedHand.validation.messages.map((message) => (
              <p key={message} className="rounded-xl border border-slate-800 bg-slate-950/48 px-4 py-3">
                {message}
              </p>
            ))}
          </div>
        </div>
        <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          Platform-agnostic import
        </span>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {missingItems.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3 text-sm leading-6 text-slate-200"
          >
            <div className="flex items-start gap-3">
              <span
                className={[
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                  item.isMissing
                    ? "border-primary/35 bg-primary/10 text-primary"
                    : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
                ].join(" ")}
                aria-hidden="true"
              >
                {item.isMissing ? "+" : "✓"}
              </span>
              <div>
                <p className="font-semibold text-slate-50">{item.label}</p>
                <p className="mt-1 text-slate-400">{item.help}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/48 p-4">
          <p className="text-sm font-semibold text-slate-50">Paste Hand History</p>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Works with complete text exports from any supported structure.
          </p>
        </div>
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/32 p-4 opacity-80">
          <p className="text-sm font-semibold text-slate-50">Upload Screenshot</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Coming Soon</p>
        </div>
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/32 p-4 opacity-80">
          <p className="text-sm font-semibold text-slate-50">Manual Hand Builder</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">Coming Soon</p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-6 text-slate-500">
          You can keep editing this hand on the page. Nothing was rejected.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={onTryDemo}>
            Try Demo Hand
          </Button>
          <Button asChild variant="secondary">
            <Link href="/import">Open Import Options</Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}

function getMissingHandDetails(handHistory: string) {
  const normalized = handHistory.toLowerCase();
  const hasSeats = /\b(seat|hero|villain|button|small blind|big blind|sb|bb)\b/i.test(handHistory);
  const hasHoleCards = /\b(dealt to|hero cards?|hole cards?|[AKQJT2-9][cdhs]\s+[AKQJT2-9][cdhs])\b/i.test(handHistory);
  const hasBoard = normalized.includes("flop") || normalized.includes("turn") || normalized.includes("river");
  const hasBettingActions = /\b(bet|bets|call|calls|raise|raises|fold|folds|check|checks|posts?)\b/i.test(handHistory);
  const hasBetSizes = /[$€£]?\d+(?:\.\d+)?\s*(?:bb|BB)?/.test(handHistory);
  const hasStackSizes = /\(\$?\d+(?:\.\d+)?\)|stack|effective|seat\s+\d+:\s+.+\$?\d+/i.test(handHistory);

  return [
    {
      label: "Seats",
      help: "Player seats, blinds, button, and hero/villain positions.",
      isMissing: !hasSeats,
    },
    {
      label: "Hole cards",
      help: "Hero's two private cards.",
      isMissing: !hasHoleCards,
    },
    {
      label: "Board",
      help: "Flop, turn, river, or the final street available in the hand.",
      isMissing: !hasBoard,
    },
    {
      label: "Betting actions",
      help: "Checks, bets, calls, raises, folds, and posting blinds.",
      isMissing: !hasBettingActions,
    },
    {
      label: "Bet sizes",
      help: "The amount for each bet, call, raise, blind, or all-in.",
      isMissing: !hasBetSizes,
    },
    {
      label: "Stack sizes",
      help: "Starting stacks or effective stacks for the players in the hand.",
      isMissing: !hasStackSizes,
    },
  ];
}

function ReportCards({ report }: { report: CoachingReport }) {
  const checklist = Array.isArray(report.nextTimeChecklist) ? report.nextTimeChecklist : [];

  return (
    <section className="fade-in mt-10 grid gap-5" aria-label="Kevixo coaching report">
      <ResultCard title="Key Lesson">{report.keyLesson}</ResultCard>

      <Card>
        <CardTitle>Biggest Mistake</CardTitle>
        <p className="mt-3 text-xl font-semibold leading-8 text-slate-50">
          {report.biggestMistake}
        </p>
      </Card>

      <ResultCard title="Better Decision">{report.betterDecision}</ResultCard>
      <ResultCard title="Why">{report.why}</ResultCard>
      <ResultCard title="Evidence">{report.evidence}</ResultCard>

      <Card className="border-primary/25 bg-primary/5">
        <CardTitle>Next Time Checklist</CardTitle>
        <ul className="mt-4 grid gap-3">
          {checklist.map((item, index) => (
            <li
              key={item}
              className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/48 p-4 text-sm leading-6 text-slate-200"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="border-slate-700/80 bg-slate-950/28">
        <CardTitle>Coach Note</CardTitle>
        <p className="mt-3 text-lg leading-8 text-slate-100">{report.coachNote}</p>
      </Card>

      <Card className="border-primary/35 bg-primary/10">
        <CardTitle>Homework</CardTitle>
        <p className="mt-3 text-lg leading-8 text-slate-50">{report.homework}</p>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardTitle>Overall Grade</CardTitle>
          <div className="mt-4 inline-flex rounded-xl border border-primary/35 bg-primary/10 px-5 py-3 text-5xl font-semibold leading-none text-primary">
            {report.grade}
          </div>
        </Card>

        <Card>
          <CardTitle>Difficulty</CardTitle>
          <div className="mt-5 flex gap-1 text-2xl" aria-label={`${report.difficulty} out of 5`}>
            {Array.from({ length: 5 }, (_, index) => (
              <span
                key={index}
                className={index < report.difficulty ? "text-primary" : "text-slate-700"}
              >
                {"\u2605"}
              </span>
            ))}
          </div>
        </Card>
      </div>
    </section>
  );
}

function ResultCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <p className="mt-3 text-lg leading-8 text-slate-200">{children}</p>
    </Card>
  );
}
