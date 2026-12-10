import { NextResponse } from "next/server";
import { deleteHandReviewForUser, findHandReviewForUserByReviewId, findPrivateLocalHandForUserByReviewId, renameHandReviewForUser } from "@/lib/supabase-hand-reviews";
import { getUserFromRequest } from "@/lib/supabase-auth";

function privateJson(body: unknown, { status }: { status?: number } = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ reviewId: string }> },
) {
  const user = await getUserFromRequest(request);

  if (!user) {
    return privateJson(
      { ok: false, error: "Please sign in to view this review." },
      { status: 401 },
    );
  }

  const { reviewId } = await params;

  if (!reviewId) {
    return privateJson({ ok: false, error: "Review ID is required." }, { status: 400 });
  }

  try {
    const review = await findHandReviewForUserByReviewId(user.id, reviewId)
      ?? await findPrivateLocalHandForUserByReviewId(user.id, reviewId);

    if (!review) {
      return privateJson({ ok: false, error: "Review not available." }, { status: 404 });
    }

    return privateJson({ ok: true, review });
  } catch (error) {
    return privateJson(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Review could not be loaded.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const user = await getUserFromRequest(request);
  if (!user) return privateJson({ ok: false, error: "Please sign in to rename this hand." }, { status: 401 });
  const { reviewId } = await params;
  try {
    const body = await request.json() as { title?: unknown };
    const review = await renameHandReviewForUser(user.id, reviewId, typeof body.title === "string" ? body.title : "");
    if (!review) return privateJson({ ok: false, error: "Review not available." }, { status: 404 });
    return privateJson({ ok: true, review });
  } catch (error) {
    return privateJson({ ok: false, error: error instanceof Error ? error.message : "Hand could not be renamed." }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const user = await getUserFromRequest(request);
  if (!user) return privateJson({ ok: false, error: "Please sign in to delete this hand." }, { status: 401 });
  const { reviewId } = await params;
  try {
    const deleted = await deleteHandReviewForUser(user.id, reviewId);
    if (!deleted) return privateJson({ ok: false, error: "Review not available." }, { status: 404 });
    return privateJson({ ok: true });
  } catch (error) {
    return privateJson({ ok: false, error: error instanceof Error ? error.message : "Hand could not be deleted." }, { status: 500 });
  }
}
