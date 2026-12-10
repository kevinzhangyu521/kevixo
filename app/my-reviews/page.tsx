"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ReviewShareCard } from "@/components/review-share-card";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { getAuthHeaders, hasPrivateLibraryIdentityChanged } from "@/lib/auth-client";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  deleteStoredReview,
  readStoredReviews,
  toggleStoredReviewFavorite,
  type StoredReview,
} from "@/lib/review-store";

type ReviewHistoryItem = {
  id: string;
  reviewId: string;
  createdAt: string;
  title: string;
  platform: string;
  grade: string;
  mistake: string;
  summary: string;
  source: "account" | "browser";
  analysisKind: "ai_review" | "local_analysis";
  storedReview?: StoredReview;
};

type ReviewsApiResponse = {
  ok: boolean;
  reviews?: Array<{
    id: string;
    reviewId: string;
    createdAt: string;
    created_at?: string;
    title: string;
    platform: string;
    grade: string;
    mistake: string;
    summary: string;
    analysisKind?: "ai_review" | "local_analysis";
  }>;
  error?: string;
};

export default function MyReviewsPage() {
  const [localReviews, setLocalReviews] = useState<StoredReview[]>([]);
  const [syncedReviews, setSyncedReviews] = useState<ReviewHistoryItem[]>([]);
  const [query, setQuery] = useState("");
  const [shareReviewId, setShareReviewId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [historyMode, setHistoryMode] = useState<"account" | "browser">("browser");
  const [historyMessage, setHistoryMessage] = useState("Loading your reviews...");
  const [kindFilter, setKindFilter] = useState<"all" | "ai_review" | "local_analysis">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "title">("newest");
  const [actionMessage, setActionMessage] = useState("");

  const loadReviews = useCallback(async () => {
    const nextLocalReviews = readStoredReviews(window.localStorage);
    setLocalReviews(nextLocalReviews);
    setIsLoading(true);

    try {
      const headers = await getAuthHeaders();

      if (!headers.Authorization) {
        setHistoryMode("browser");
        setHistoryMessage("Sign in to sync reviews across devices. Showing reviews saved here.");
        return;
      }

      const response = await fetch("/api/reviews", { headers });
      const payload = (await response.json()) as ReviewsApiResponse;

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "Synced reviews could not be loaded.");
      }

      setSyncedReviews(
        (payload.reviews ?? []).map((review) => ({
          id: review.id,
          reviewId: review.reviewId,
          createdAt: review.createdAt ?? review.created_at ?? "",
          title: review.title,
          platform: review.platform,
          grade: review.grade,
          mistake: review.mistake,
          summary: review.summary,
          analysisKind: review.analysisKind ?? "ai_review",
          source: "account",
        })),
      );
      setHistoryMode("account");
      setHistoryMessage("Synced to your Kevixo account.");
    } catch (error) {
      setHistoryMode("browser");
      setHistoryMessage(
        error instanceof Error
          ? `${error.message} Showing reviews saved in this browser.`
          : "Showing reviews saved in this browser.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      void loadReviews();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [loadReviews]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let previousUserId: string | null | undefined;
    const { data } = getSupabaseClient().auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (hasPrivateLibraryIdentityChanged(previousUserId, nextUserId)) window.location.reload();
      previousUserId = nextUserId;
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const reviews = useMemo(() => {
    if (historyMode === "account") {
      return syncedReviews;
    }

    return localReviews.map(toBrowserHistoryItem);
  }, [historyMode, localReviews, syncedReviews]);

  const filteredReviews = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return reviews
      .filter((review) => {
        if (kindFilter !== "all" && review.analysisKind !== kindFilter) return false;
        if (!normalizedQuery) {
          return true;
        }

        return [
          review.title,
          review.grade,
          review.platform,
          review.mistake,
          review.summary,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      })
      .sort((left, right) => {
        if (sortOrder === "title") return left.title.localeCompare(right.title);
        if (sortOrder === "oldest") return new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
        if (left.source === "browser" && right.source === "browser") {
          const leftFavorite = Boolean(left.storedReview?.isFavorite);
          const rightFavorite = Boolean(right.storedReview?.isFavorite);

          if (leftFavorite !== rightFavorite) {
            return leftFavorite ? -1 : 1;
          }
        }

        return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
      });
  }, [kindFilter, query, reviews, sortOrder]);

  function handleDelete(reviewId: string) {
    setLocalReviews(deleteStoredReview(window.localStorage, reviewId));

    if (shareReviewId === reviewId) {
      setShareReviewId("");
    }
  }

  function handleFavorite(reviewId: string) {
    setLocalReviews(toggleStoredReviewFavorite(window.localStorage, reviewId));
  }

  async function handleAccountDelete(reviewId: string) {
    if (!window.confirm("Delete this private hand? Any active public share link for it will also stop working.")) return;
    setActionMessage("Deleting hand…");
    const response = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE", headers: await getAuthHeaders() });
    const payload = await response.json() as { ok?: boolean; error?: string };
    if (!response.ok || !payload.ok) { setActionMessage(payload.error ?? "Hand could not be deleted."); return; }
    setSyncedReviews((items) => items.filter((item) => item.reviewId !== reviewId));
    setActionMessage("Hand deleted. Related Kevixo share authorization was removed.");
  }

  async function handleAccountRename(review: ReviewHistoryItem) {
    const title = window.prompt("Rename this hand", review.title)?.trim();
    if (!title || title === review.title) return;
    setActionMessage("Renaming hand…");
    const response = await fetch(`/api/reviews/${encodeURIComponent(review.reviewId)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) }, body: JSON.stringify({ title }),
    });
    const payload = await response.json() as { ok?: boolean; error?: string };
    if (!response.ok || !payload.ok) { setActionMessage(payload.error ?? "Hand could not be renamed."); return; }
    setSyncedReviews((items) => items.map((item) => item.reviewId === review.reviewId ? { ...item, title } : item));
    setActionMessage("Hand renamed.");
  }

  const shareReview = localReviews.find((review) => review.reviewId === shareReviewId);

  return (
    <main className="min-h-screen bg-background">
      <SiteHeader ctaLabel="Analyze My Hand" ctaHref="/review" />

      <section className="mx-auto w-full max-w-6xl px-5 pb-16 pt-8 md:pb-24 md:pt-10">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
              Coaching History
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-50 md:text-6xl">
              My Reviews
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-400">
              Revisit the hands you studied, keep the best lessons close, and share useful
              coaching summaries when they help the conversation.
            </p>
          </div>
          <Button asChild>
            <Link href="/review">Analyze Another Hand</Link>
          </Button>
        </div>

        <Card className="mt-8 p-5 md:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Saved Reviews</CardTitle>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                {historyMessage}
              </p>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-3 md:max-w-2xl">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by leak, grade, or decision..."
              className="min-h-11 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-4 text-sm text-slate-100 placeholder:text-slate-600 focus:border-primary/55 focus:outline-none"
              aria-label="Search reviews"
            />
            <label className="sr-only" htmlFor="review-filter">Filter reviews</label>
            <select id="review-filter" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)} className="min-h-11 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-sm text-slate-100"><option value="all">Filter: All</option><option value="local_analysis">Local Analysis</option><option value="ai_review">AI Review</option></select>
            <label className="sr-only" htmlFor="review-sort">Sort reviews</label>
            <select id="review-sort" value={sortOrder} onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)} className="min-h-11 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-sm text-slate-100"><option value="newest">Sort: Newest</option><option value="oldest">Oldest</option><option value="title">Title</option></select>
            </div>
          </div>
          {actionMessage ? <p className="mt-3 text-sm text-slate-300" role="status">{actionMessage}</p> : null}
        </Card>

        {isLoading ? (
          <Card className="mt-6 p-5 md:p-6">
            <CardTitle>Loading reviews...</CardTitle>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Kevixo is checking your saved coaching history.
            </p>
          </Card>
        ) : filteredReviews.length > 0 ? (
          <div className="mt-6 grid gap-4">
            {filteredReviews.map((review) => (
              <ReviewHistoryCard
                key={review.reviewId}
                review={review}
                onDelete={() => handleDelete(review.reviewId)}
                onFavorite={() => handleFavorite(review.reviewId)}
                onShare={() => {
                  if (review.source === "browser") {
                    setShareReviewId(review.reviewId);
                  }
                }}
                onRename={() => void handleAccountRename(review)}
                onAccountDelete={() => void handleAccountDelete(review.reviewId)}
              />
            ))}
          </div>
        ) : (
          <Card className="mt-6 border-primary/20 bg-primary/5 p-5 md:p-6">
            <CardTitle>{reviews.length === 0 ? "No reviews yet" : "No matches found"}</CardTitle>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              {reviews.length === 0
                ? "Analyze a demo hand or paste your own hand to start building your coaching history."
                : "Try searching for a grade, leak, or decision from the review."}
            </p>
            <div className="mt-5">
              <Button asChild>
                <Link href="/review">Analyze My Hand</Link>
              </Button>
            </div>
          </Card>
        )}

        {shareReview ? <ReviewShareCard report={shareReview.report} /> : null}
      </section>
    </main>
  );
}

function ReviewHistoryCard({
  onDelete,
  onFavorite,
  onShare,
  onRename,
  onAccountDelete,
  review,
}: {
  onDelete: () => void;
  onFavorite: () => void;
  onShare: () => void;
  onRename: () => void;
  onAccountDelete: () => void;
  review: ReviewHistoryItem;
}) {
  const isBrowserReview = review.source === "browser";

  return (
    <Card className="p-5 transition duration-200 hover:-translate-y-0.5 hover:border-primary/25 md:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {review.analysisKind === "local_analysis" ? "Local Analysis" : "AI Review"}
            </span>
            {review.platform ? (
              <span className="rounded-full border border-slate-800 bg-slate-950/48 px-3 py-1 text-xs font-semibold text-slate-300">
                {review.platform}
              </span>
            ) : null}
            {review.storedReview?.isFavorite ? (
              <span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1 text-xs font-semibold text-amber-200">
                Favorite
              </span>
            ) : null}
          </div>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-slate-50">
            {review.title ?? "Poker Hand Review"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">{formatDate(review.createdAt)}</p>
          <p className="mt-3 line-clamp-2 max-w-3xl text-sm leading-6 text-slate-300">
            {review.mistake}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 lg:justify-end">
          <Button asChild>
            <Link href={`/review?reviewId=${encodeURIComponent(review.reviewId)}`}>
              View Review
            </Link>
          </Button>
          {isBrowserReview ? (
            <>
              <Button type="button" variant="secondary" onClick={onShare}>
                Share
              </Button>
              <Button type="button" variant="secondary" onClick={onFavorite}>
                {review.storedReview?.isFavorite ? "Unfavorite" : "Favorite"}
              </Button>
              <Button type="button" variant="secondary" onClick={onDelete}>
                Delete
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={onRename}>Rename</Button>
              <Button type="button" variant="secondary" onClick={onAccountDelete}>Delete</Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function toBrowserHistoryItem(review: StoredReview): ReviewHistoryItem {
  return {
    id: review.reviewId,
    reviewId: review.reviewId,
    createdAt: review.createdAt,
    title: review.title ?? "Poker Hand Review",
    platform: "Browser history",
    grade: review.report.grade,
    mistake: review.report.biggestMistake,
    summary: review.report.keyLesson,
    source: "browser",
    analysisKind: "ai_review",
    storedReview: review,
  };
}
