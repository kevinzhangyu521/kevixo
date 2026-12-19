import { NextResponse } from "next/server";
import { prepareTrackedCoachCheckout } from "@/lib/paddle-checkout-attempt";
import { getUserFromRequest } from "@/lib/supabase-auth";
import { getBlockingPaddleSubscriptionStatus } from "@/lib/subscription";
import { getCoachCheckoutAccess } from "@/lib/coach-checkout";
import { getAnalyticsContextFromCookieHeader } from "@/lib/analytics-context";
import { getPaidServiceRuntimePolicy } from "@/lib/paid-service-policy";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);

  if (!user) {
    return NextResponse.json({ ok: false, eligible: false, error: "Please sign in before upgrading." }, { status: 401 });
  }

  try {
    const access = getCoachCheckoutAccess({
      globalEnabled: (await getPaidServiceRuntimePolicy()).newCoachCheckoutOpen ? "true" : "false",
      subscriptionStatus: await getBlockingPaddleSubscriptionStatus(user.id),
      userId: user.id,
    });

    return NextResponse.json({
      ok: true,
      eligible: access === "allowed",
      alreadySubscribed: access === "already_subscribed",
      checkoutAccess: access,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, eligible: false, error: error instanceof Error ? error.message : "Checkout availability could not be checked." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getUserFromRequest(request);

  if (!user) {
    return NextResponse.json({ ok: false, error: "Please sign in before upgrading." }, { status: 401 });
  }

  try {
    const access = getCoachCheckoutAccess({
      globalEnabled: (await getPaidServiceRuntimePolicy()).newCoachCheckoutOpen ? "true" : "false",
      subscriptionStatus: await getBlockingPaddleSubscriptionStatus(user.id),
      userId: user.id,
    });

    if (access === "already_subscribed") {
      return NextResponse.json({ ok: true, alreadySubscribed: true, checkoutAccess: access });
    }

    if (access === "payment_update_required" || access === "subscription_paused") {
      return NextResponse.json({ ok: true, existingSubscription: true, checkoutAccess: access });
    }

    if (access !== "allowed") {
      return NextResponse.json(
        { ok: false, error: "Coach checkout is temporarily unavailable." },
        { status: 503 },
      );
    }

    const prepared = await prepareTrackedCoachCheckout(
      user,
      getAnalyticsContextFromCookieHeader(request.headers.get("cookie") ?? ""),
    );
    if (prepared.kind !== "open") {
      return NextResponse.json({ ok: false, error: prepared.kind === "retry"
        ? "The previous checkout is closed. You can try again."
        : "A previous checkout is being confirmed. Do not pay again; check Account before retrying." }, { status: 409 });
    }
    return NextResponse.json({ ok: true, checkout: prepared.checkout }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Checkout could not be confirmed. Check Account before trying again." },
      { status: 503 },
    );
  }
}
