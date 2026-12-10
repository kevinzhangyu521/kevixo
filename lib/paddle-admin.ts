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
  const supabase = getAdminClient();
  const initialAnalyticsStatus = event.event_type === "transaction.completed" ? "pending" : "not_applicable";
  const { error: eventError } = await supabase.from(webhookEventsTable).insert({
    event_id: event.event_id,
    event_type: event.event_type,
    occurred_at: event.occurred_at,
    analytics_status: initialAnalyticsStatus,
  });

  if (eventError?.code === "23505") {
    const existing = await getPaddleWebhookAnalyticsRow(event.event_id);
    if (existing && shouldRetryPaddlePurchaseMeasurement(event.event_type, existing.analytics_status)) {
      await deliverPaddlePurchaseMeasurement(event, existing.analytics_attempts);
    }
    return;
  }

  if (eventError) {
    throw new Error(eventError.message);
  }

  try {
    if (event.event_type.startsWith("subscription.")) {
      await upsertPaddleSubscription(event);
    } else if (event.event_type.startsWith("transaction.")) {
      await updateTransactionState(event);
    } else if (event.event_type.startsWith("adjustment.")) {
      await updateAdjustmentState(event);
    }

    await trackPaddleLifecycleEvent(event);
  } catch (error) {
    await supabase.from(webhookEventsTable).delete().eq("event_id", event.event_id);
    throw error;
  }

  if (event.event_type === "transaction.completed") {
    await deliverPaddlePurchaseMeasurement(event, 0);
  }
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

async function upsertPaddleSubscription(event: PaddleEvent) {
  const subscription = getVerifiedPaddleSubscription(
    event,
    readRequiredEnv("PADDLE_API_KEY"),
    readRequiredEnv("NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID"),
  );

  if (!subscription) {
    throw new Error("Paddle subscription is missing a valid Kevixo account binding.");
  }

  const occurredAt = new Date(event.occurred_at);
  if (!Number.isFinite(occurredAt.getTime())) throw new Error("Invalid Paddle event timestamp.");
  // Keep Paddle's fractional-second precision; restrict the value before using a PostgREST filter.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(event.occurred_at)) {
    throw new Error("Expected a UTC Paddle event timestamp.");
  }
  const supabase = getAdminClient();
  const row = {
    user_id: subscription.userId,
    provider: "paddle",
    plan: "coach",
    status: subscription.status,
    paddle_customer_id: subscription.customerId,
    paddle_subscription_id: subscription.subscriptionId,
    paddle_transaction_id: subscription.transactionId,
    current_period_end: subscription.nextBilledAt,
    next_billed_at: subscription.nextBilledAt,
    scheduled_change: subscription.scheduledChange,
    last_event_occurred_at: event.occurred_at,
    ...(readRecord(event.data.custom_data)?.kevixo_traffic_type === "internal" ? { is_internal: true } : {}),
    updated_at: new Date().toISOString(),
  };
  const updateIfNewer = () => supabase.from(subscriptionsTable)
    .update(row)
    .eq("paddle_subscription_id", subscription.subscriptionId)
    .or(`last_event_occurred_at.is.null,last_event_occurred_at.lt.${event.occurred_at}`)
    .select("paddle_subscription_id");

  const updated = await updateIfNewer();
  if (updated.error) throw new Error(updated.error.message);
  if (updated.data?.length) return;

  // First delivery may race another delivery. Use the existing unique index, then
  // retry the atomic conditional update. Duplicate/older events remain no-ops.
  const inserted = await supabase.from(subscriptionsTable).insert(row);
  if (!inserted.error) return;
  if (inserted.error.code !== "23505") throw new Error(inserted.error.message);

  const retried = await updateIfNewer();
  if (retried.error) throw new Error(retried.error.message);
  if (!retried.data?.length) {
    const existing = await supabase.from(subscriptionsTable)
      .select("paddle_subscription_id")
      .eq("paddle_subscription_id", subscription.subscriptionId)
      .maybeSingle();
    if (existing.error || !existing.data) {
      throw new Error(existing.error?.message ?? inserted.error.message);
    }
  }
}

async function updateTransactionState(event: PaddleEvent) {
  const data = event.data;
  const subscriptionId = readString(data.subscription_id);

  if (!subscriptionId) {
    return;
  }

  const status = readString(data.status) ?? event.event_type.replace("transaction.", "");
  const { error } = await getAdminClient()
    .from(subscriptionsTable)
    .update({
      paddle_transaction_id: readString(data.id),
      last_payment_status: status,
      updated_at: new Date().toISOString(),
    })
    .eq("paddle_subscription_id", subscriptionId);

  if (error) {
    throw new Error(error.message);
  }
}

async function updateAdjustmentState(event: PaddleEvent) {
  const data = event.data;
  const subscriptionId = readString(data.subscription_id);

  if (!subscriptionId) {
    return;
  }

  const { error } = await getAdminClient()
    .from(subscriptionsTable)
    .update({
      last_adjustment_action: readString(data.action),
      last_adjustment_status: readString(data.status),
      updated_at: new Date().toISOString(),
    })
    .eq("paddle_subscription_id", subscriptionId);

  if (error) {
    throw new Error(error.message);
  }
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
