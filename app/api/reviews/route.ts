import { NextResponse } from "next/server";
import { insertLocalHandReview, listHandReviewsForUser } from "@/lib/supabase-hand-reviews";
import { getUserFromRequest } from "@/lib/supabase-auth";
import { getAnalyticsContextFromCookieHeader } from "@/lib/analytics-context";

function privateJson(body: unknown, { status }: { status?: number } = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function canSaveLocalHand(userId: string) {
  if (process.env.KEVIXO_PHASE4A_SAVE_ENABLED?.trim() !== "true") return false;
  const ids = (process.env.KEVIXO_PHASE4A_SAVE_ALLOWED_USER_IDS ?? "").split(",")
    .map((id) => id.trim().toLowerCase())
    .filter((id) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id));
  return ids.includes(userId.toLowerCase());
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);

  if (!user) {
    return privateJson(
      { ok: false, error: "Please sign in to view your reviews." },
      { status: 401 },
    );
  }

  if (new URL(request.url).searchParams.get("capability") === "save-hand") {
    return privateJson({ ok: true, canSaveLocalHand: canSaveLocalHand(user.id) });
  }

  try {
    const reviews = await listHandReviewsForUser(user.id);

    return privateJson({
      ok: true,
      reviews,
      total: reviews.length,
    });
  } catch (error) {
    return privateJson(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Reviews could not be loaded.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  if (!user) return privateJson({ ok: false, error: "Sign in to save this hand." }, { status: 401 });
  if (!canSaveLocalHand(user.id)) {
    return privateJson({ ok: false, error: "Saving hands is not available for this account." }, { status: 403 });
  }

  try {
    const body = await request.json() as { handHistory?: unknown; saveRequestId?: unknown; title?: unknown };
    if (typeof body.handHistory !== "string" || typeof body.saveRequestId !== "string") {
      return privateJson({ ok: false, error: "Hand history and save request ID are required." }, { status: 400 });
    }
    const review = await insertLocalHandReview({
      userId: user.id,
      handHistory: body.handHistory,
      saveRequestId: body.saveRequestId,
      title: typeof body.title === "string" ? body.title : undefined,
      isInternal: getAnalyticsContextFromCookieHeader(request.headers.get("cookie") ?? "").internalTraffic,
    });
    return privateJson({ ok: true, review }, { status: 201 });
  } catch (error) {
    return privateJson({ ok: false, error: error instanceof Error ? error.message : "Hand could not be saved." }, { status: 400 });
  }
}
