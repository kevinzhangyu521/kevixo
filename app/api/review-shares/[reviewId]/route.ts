import { NextResponse } from "next/server";
import { getSiteUrl, getUserFromRequest } from "@/lib/supabase-auth";
import { createReviewShare, findHandReviewForUserByReviewId, getReviewShareStatus, revokeReviewShare } from "@/lib/supabase-hand-reviews";

const noStoreHeaders = { "Cache-Control": "private, no-store, max-age=0" };

async function authorize(request: Request, reviewId: string) {
  const user = await getUserFromRequest(request);
  if (!user) return { error: NextResponse.json({ ok: false, error: "Please sign in to manage sharing." }, { status: 401, headers: noStoreHeaders }) };
  const review = await findHandReviewForUserByReviewId(user.id, reviewId);
  if (!review) return { error: NextResponse.json({ ok: false, error: "Review not available." }, { status: 404, headers: noStoreHeaders }) };
  return { user };
}

export async function GET(request: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = await params;
  try {
    const auth = await authorize(request, reviewId);
    if (auth.error) return auth.error;
    const share = await getReviewShareStatus(auth.user.id, reviewId, getSiteUrl());
    return NextResponse.json({ ok: true, share }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ ok: false, error: "Sharing status is temporarily unavailable." }, { status: 503, headers: noStoreHeaders });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = await params;
  try {
    const auth = await authorize(request, reviewId);
    if (auth.error) return auth.error;
    const share = await createReviewShare(auth.user.id, reviewId, getSiteUrl());
    return NextResponse.json({ ok: true, share }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ ok: false, error: "Public link could not be created." }, { status: 503, headers: noStoreHeaders });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = await params;
  try {
    const auth = await authorize(request, reviewId);
    if (auth.error) return auth.error;
    await revokeReviewShare(auth.user.id, reviewId);
    return NextResponse.json({ ok: true, share: { active: false } }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ ok: false, error: "Public link could not be disabled." }, { status: 503, headers: noStoreHeaders });
  }
}
