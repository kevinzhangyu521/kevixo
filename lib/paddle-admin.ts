import { createClient } from "@supabase/supabase-js";
import {
  createCheckoutBinding,
  getPaddleFunnelEventType,
  getVerifiedPaddlePurchase,
  getVerifiedPaddleSubscription,
  shouldRetryPaddlePurchaseMeasurement,
  verifyCheckoutBinding,
  verifyPaddleSignature,
  type PaddleWebhookEvent,
} from "@/lib/paddle-billing";
import { insertGrowthEvent } from "@/lib/growth-events";
import { selectPaddlePortalUrl, type PaddlePortalAction } from "@/lib/paddle-portal";
import { sendPurchaseMeasurement } from "@/lib/ga4-server";
import type { AnalyticsContext } from "@/lib/analytics-context";

const subscriptionsTable = "subscriptions";
const webhookEventsTable = "paddle_webhook_events";
const paddleApiUrl = "https://api.paddle.com";

type PaddleEvent = PaddleWebhookEvent;

type PaddleSubscriptionRow = {
  user_id: string;
  paddle_customer_id: string | null;
  paddle_subscription_id: string | null;
  last_event_occurred_at: string | null;
};

type PaddleWebhookAnalyticsRow = {
  analytics_attempts: number;
  analytics_status: string;
};

export function getPaddleCheckoutConfiguration(
  user: { id: string; email?: string },
  analyticsContext?: AnalyticsContext,
) {
  const clientToken = readRequiredEnv("NEXT_PUBLIC_PADDLE_CLIENT_SIDE_TOKEN");
  const priceId = readRequiredEnv("NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID");
  const apiKey = readRequiredEnv("PADDLE_API_KEY");

  return {
    clientToken,
    environment: "production" as const,
    priceId,
    customerEmail: user.email ?? "",
    customData: {
      kevixo_user_id: user.id,
      kevixo_checkout_binding: createCheckoutBinding(user.id, apiKey),
      ...(analyticsContext?.clientId ? { kevixo_ga_client_id: analyticsContext.clientId } : {}),
      ...(analyticsContext?.sessionId ? { kevixo_ga_session_id: analyticsContext.sessionId } : {}),
      ...(analyticsContext?.internalTraffic ? { kevixo_traffic_type: "internal" } : {}),
    },
  };
}

export function verifyIncomingPaddleWebhook(body: string, signature: string | null) {
  return verifyPaddleSignature(body, signature, readRequiredEnv("PADDLE_WEBHOOK_SECRET"));
}

export async function createPaddlePortalUrl(userId: string, action: PaddlePortalAction = "overview") {
  const subscription = await getLatestPaddleSubscription(userId);

  if (!subscription?.paddle_customer_id) {
    throw new Error("No billing account found yet. Choose Coach to get started.");
  }

  const response = await fetch(
    `${paddleApiUrl}/customers/${subscription.paddle_customer_id}/portal-sessions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${readRequiredEnv("PADDLE_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        subscription_ids: subscription.paddle_subscription_id
          ? [subscription.paddle_subscription_id]
          : [],
      }),
    },
  );
  const payload = (await response.json()) as Parameters<typeof selectPaddlePortalUrl>[0] & {
    error?: { detail?: string };
  };

  if (!response.ok) {
    throw new Error(payload.error?.detail ?? "Billing management could not be opened.");
  }

  return selectPaddlePortalUrl(payload, subscription.paddle_subscription_id ?? "", action);
}

export async function processPaddleWebhook(event: PaddleEvent) {
  const subscriptionEvent = event.event_type.startsWith("subscription.");
  const transactionEvent = event.event_type.startsWith("transaction.");
  const adjustmentEvent = event.event_type.startsWith("adjustment.");
  const customData = readRecord(event.data.custom_data);
  let effect: Record<string, unknown> | null = null;
  let subscriptionId = readString(event.data.subscription_id);
  if (subscriptionEvent) {
    const subscription = getVerifiedPaddleSubscription(event, readRequiredEnv("PADDLE_API_KEY"),
      readRequiredEnv("NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID"));
    if (!subscription) throw new Error("Paddle subscription is missing a valid Kevixo account binding.");
    subscriptionId = subscription.subscriptionId;
    effect = { kind: "subscription", ...subscription, internal: customData?.kevixo_traffic_type === "internal" };
  } else if (transactionEvent && subscriptionId) {
    effect = {
      kind: "payment", status: readString(event.data.status) ?? event.event_type.slice("transaction.".length),
      transactionId: readString(event.data.id),
    };
  } else if (adjustmentEvent && subscriptionId) {
    effect = {
      kind: "adjustment", action: readString(event.data.action), status: readString(event.data.status),
      type: readString(event.data.type), adjustmentId: readString(event.data.id),
    };
  }

  const attempt = transactionEvent ? recoverableCheckoutAttempt(event.data) : null;
  const { data: inserted, error } = await getAdminClient().rpc("apply_kevixo_paddle_event", {
    p_event_id: event.event_id,
    p_event_type: event.event_type,
    p_occurred_at: event.occurred_at,
    p_subscription_id: subscriptionId ?? null,
    p_effect: effect,
    p_attempt: attempt,
  });
  if (error) throw new Error(error.message);
  if (inserted !== true && inserted !== false) throw new Error("Invalid Paddle event receipt response.");

  // Billing is committed before analytics. Analytics retry must never delete
  // a receipt or repeat a subscription effect.
  if (inserted) {
    try {
      await trackPaddleLifecycleEvent(event);
    } catch (analyticsError) {
      console.error("[Kevixo Paddle lifecycle analytics failed]", analyticsError instanceof Error ? analyticsError.message : analyticsError);
    }
    if (event.event_type === "transaction.completed") await deliverPaddlePurchaseMeasurement(event, 0);
  } else if (event.event_type === "transaction.completed") {
    const existing = await getPaddleWebhookAnalyticsRow(event.event_id);
    if (existing && shouldRetryPaddlePurchaseMeasurement(event.event_type, existing.analytics_status)) {
      await deliverPaddlePurchaseMeasurement(event, existing.analytics_attempts);
    }
  }
}

function recoverableCheckoutAttempt(data: PaddleEvent["data"]) {
  const custom = readRecord(data.custom_data);
  const userId = readString(custom?.kevixo_user_id);
  const attemptId = readString(custom?.kevixo_checkout_attempt_id);
  const transactionId = readString(data.id);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!attemptId || !uuid.test(attemptId) || !userId || !uuid.test(userId) ||
      !transactionId || !/^txn_[a-z0-9]{26}$/.test(transactionId)) return null;
  const priceId = readRequiredEnv("NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID");
  if (!Array.isArray(data.items) || data.items.length !== 1 ||
      readRecord(readRecord(data.items[0])?.price)?.id !== priceId ||
      !verifyCheckoutBinding(readString(custom?.kevixo_checkout_binding), userId, readRequiredEnv("PADDLE_API_KEY"))) return null;
  return { userId, attemptId, transactionId };
}

async function deliverPaddlePurchaseMeasurement(event: PaddleEvent, previousAttempts: number) {
  const purchase = getVerifiedPaddlePurchase(
    event,
    readRequiredEnv("PADDLE_API_KEY"),
    readRequiredEnv("NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID"),
  );

  if (!purchase) {
    await updatePaddleWebhookAnalytics(event.event_id, {
      analytics_attempts: previousAttempts,
      analytics_last_error: null,
      analytics_status: "skipped",
    });
    return;
  }

  try {
    const sent = await sendPurchaseMeasurement(purchase);
    if (!sent) {
      throw new Error("GA4 purchase measurement is not configured.");
    }
    await updatePaddleWebhookAnalytics(event.event_id, {
      analytics_attempts: previousAttempts + 1,
      analytics_last_error: null,
      analytics_sent_at: new Date().toISOString(),
      analytics_status: "sent",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown GA4 delivery failure.";
    await updatePaddleWebhookAnalytics(event.event_id, {
      analytics_attempts: previousAttempts + 1,
      analytics_last_error: message.slice(0, 500),
      analytics_status: "failed",
    });
    throw new Error("GA4 purchase measurement could not be delivered.");
  }
}

async function getPaddleWebhookAnalyticsRow(eventId: string) {
  const { data, error } = await getAdminClient()
    .from(webhookEventsTable)
    .select("analytics_status, analytics_attempts")
    .eq("event_id", eventId)
    .maybeSingle<PaddleWebhookAnalyticsRow>();
  if (error) throw new Error(error.message);
  return data;
}

async function updatePaddleWebhookAnalytics(
  eventId: string,
  update: Record<string, string | number | null>,
) {
  const { error } = await getAdminClient()
    .from(webhookEventsTable)
    .update(update)
    .eq("event_id", eventId);
  if (error) throw new Error(error.message);
}

async function trackPaddleLifecycleEvent(event: PaddleEvent) {
  const customData = readRecord(event.data.custom_data);
  const customUserId = readString(customData?.kevixo_user_id);
  const customBinding = readString(customData?.kevixo_checkout_binding);
  const userId =
    customUserId && verifyCheckoutBinding(customBinding, customUserId, readRequiredEnv("PADDLE_API_KEY"))
      ? customUserId
      : await findUserId(event.data);

  if (!userId) {
    return;
  }

  const eventType = getPaddleFunnelEventType(event.event_type);

  if (!eventType) {
    return;
  }

  try {
    await insertGrowthEvent({
      eventType,
      userId,
      sourcePage: "/pricing",
      isInternal: customData?.kevixo_traffic_type === "internal",
    });
  } catch (error) {
    console.error("[Kevixo Paddle analytics failed]", error instanceof Error ? error.message : error);
  }
}

async function findUserId(data: Record<string, unknown>) {
  const subscriptionId = readString(data.subscription_id) ?? readString(data.id);

  if (!subscriptionId) {
    return undefined;
  }

  const { data: subscription, error } = await getAdminClient()
    .from(subscriptionsTable)
    .select("user_id")
    .eq("paddle_subscription_id", subscriptionId)
    .maybeSingle<{ user_id: string }>();

  if (error) {
    throw new Error(error.message);
  }

  return subscription?.user_id;
}

async function getLatestPaddleSubscription(userId: string) {
  const { data, error } = await getAdminClient()
    .from(subscriptionsTable)
    .select("user_id, paddle_customer_id, paddle_subscription_id, last_event_occurred_at")
    .eq("user_id", userId)
    .eq("provider", "paddle")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle<PaddleSubscriptionRow>();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

function getAdminClient() {
  return createClient(readRequiredEnv("NEXT_PUBLIC_SUPABASE_URL"), readRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function readRequiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function readString(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
