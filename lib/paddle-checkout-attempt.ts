import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { verifyCheckoutBinding } from "@/lib/paddle-billing";
import { getPaddleCheckoutConfiguration } from "@/lib/paddle-admin";
import { PaddleCheckoutRejectedBeforeCreate, resolveCoachCheckoutTransaction, type CheckoutAttempt } from "@/lib/coach-checkout-attempt";
import type { AnalyticsContext } from "@/lib/analytics-context";

const table = "coach_checkout_attempts";
const paddleOrigin = "https://api.paddle.com";
const transactionIdPattern = /^txn_[a-z0-9]{26}$/;
const subscriptionIdPattern = /^sub_[a-z0-9]{26}$/;

export async function prepareTrackedCoachCheckout(
  user: { id: string; email?: string },
  analytics: AnalyticsContext,
) {
  const config = getPaddleCheckoutConfiguration(user, analytics);
  const apiKey = process.env.PADDLE_API_KEY?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!apiKey || !supabaseUrl || !serviceRoleKey) throw new Error("Checkout is not configured.");
  const identity = { userId: user.id, priceId: config.priceId, apiKey };
  const url = new URL(supabaseUrl);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) throw new Error("Invalid database configuration.");
  const db = createClient(url.origin, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const result = await resolveCoachCheckoutTransaction({
    async claim() {
      const attemptId = randomUUID();
      const { error } = await db.from(table).insert({ user_id: user.id, attempt_id: attemptId });
      if (!error) return { attempt: { attemptId, transactionId: null }, created: true };
      if (error.code !== "23505") throw error;
      const live = await db.from(table).select("attempt_id,paddle_transaction_id,created_at").eq("user_id", user.id).maybeSingle();
      if (live.error || !live.data) throw new Error("Unable to confirm the existing attempt.");
      return { attempt: { attemptId: live.data.attempt_id, transactionId: live.data.paddle_transaction_id, createdAt: live.data.created_at }, created: false };
    },
    async createTransaction(attempt) {
      return readTransaction(attempt, "/transactions", {
        method: "POST",
        body: JSON.stringify({
          collection_mode: "automatic",
          items: [{ price_id: config.priceId, quantity: 1 }],
          custom_data: { ...config.customData, kevixo_checkout_attempt_id: attempt.attemptId },
        }),
      });
    },
    async persistTransaction(attempt, id) {
      if (!transactionIdPattern.test(id)) throw new Error("Invalid provider transaction ID.");
      const updated = await db.from(table).update({ paddle_transaction_id: id })
        .eq("user_id", user.id).eq("attempt_id", attempt.attemptId)
        .or(`paddle_transaction_id.is.null,paddle_transaction_id.eq.${id}`).select("attempt_id");
      if (updated.error || updated.data?.length !== 1) throw new Error("Unable to persist provider transaction.");
    },
    recoverTransaction(attempt) {
      return findTrackedPaddleTransaction({ attempt, ...identity });
    },
    getTransaction(id, attempt) {
      if (!transactionIdPattern.test(id)) throw new Error("Invalid provider transaction ID.");
      return readTransaction(attempt, "/transactions/" + id, { method: "GET" });
    },
    async hasSyncedTerminalSubscription(id) {
      if (!subscriptionIdPattern.test(id)) return false;
      const synced = await db.from("subscriptions").select("status")
        .eq("provider", "paddle").eq("user_id", user.id).eq("paddle_subscription_id", id).maybeSingle();
      if (synced.error) throw synced.error;
      return synced.data?.status === "canceled" || synced.data?.status === "expired";
    },
    async releaseRejectedCreate(attempt) {
      const { error } = await db.from(table).delete().eq("user_id", user.id)
        .eq("attempt_id", attempt.attemptId).is("paddle_transaction_id", null);
      if (error) throw error;
    },
    async release(attempt) {
      if (!attempt.transactionId) throw new Error("Cannot release an unknown transaction.");
      const { error } = await db.from(table).delete().eq("user_id", user.id)
        .eq("attempt_id", attempt.attemptId).eq("paddle_transaction_id", attempt.transactionId);
      if (error) throw error;
    },
  });

  return result.kind === "open"
    ? { kind: "open" as const, checkout: { clientToken: config.clientToken, transactionId: result.id } }
    : result;

  async function readTransaction(attempt: CheckoutAttempt, path: string, options: RequestInit) {
    const response = await fetch(paddleOrigin + path, {
      ...options,
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      // Paddle documents invalid_field as request validation failure; only that
      // pre-create code, on an authentic POST response with request ID, may release.
      if (options.method === "POST" && response.status === 400) {
        const body: unknown = await response.json().catch(() => null);
        if (isDefinitivePaddleCreateRejection(response.status, body)) {
          console.warn("[Kevixo Paddle create rejected by validation]", {
            requestId: asRecord(asRecord(body)?.meta)?.request_id,
          });
          throw new PaddleCheckoutRejectedBeforeCreate("Paddle rejected transaction creation.");
        }
      }
      throw new Error("Paddle transaction could not be confirmed.");
    }
    const { data } = await response.json();
    const verifiedId = matchTrackedTransaction(data, { attempt, ...identity });
    if (!verifiedId || typeof data.status !== "string") {
      throw new Error("Unexpected Paddle transaction.");
    }
    return { id: verifiedId, status: data.status, subscriptionId: typeof data.subscription_id === "string" ? data.subscription_id : null };
  }
}


type TransactionIdentity = {
  attempt: CheckoutAttempt;
  userId: string;
  priceId: string;
  apiKey: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

export function isDefinitivePaddleCreateRejection(status: number, body: unknown) {
  const envelope = asRecord(body);
  const error = asRecord(envelope?.error);
  const requestId = asRecord(envelope?.meta)?.request_id;
  return status === 400 && envelope !== null && !Object.hasOwn(envelope, "data") &&
    error?.type === "request_error" && error.code === "invalid_field" &&
    Array.isArray(error.errors) && error.errors.length > 0 &&
    typeof requestId === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId);
}

function matchTrackedTransaction(value: unknown, identity: TransactionIdentity) {
  const data = asRecord(value);
  const custom = asRecord(data?.custom_data);
  const binding = custom?.kevixo_checkout_binding;
  const item = Array.isArray(data?.items) && data.items.length === 1 ? asRecord(data.items[0]) : null;
  if (!data || !custom || data.origin !== "api" || data.collection_mode !== "automatic" ||
      typeof data.id !== "string" || !transactionIdPattern.test(data.id) ||
      custom.kevixo_checkout_attempt_id !== identity.attempt.attemptId ||
      custom.kevixo_user_id !== identity.userId || typeof binding !== "string" ||
      !verifyCheckoutBinding(binding, identity.userId, identity.apiKey) ||
      item?.quantity !== 1 || asRecord(item.price)?.id !== identity.priceId) return null;
  return data.id;
}

// A bounded list is only evidence of a positive match. No list result (including
// an empty, complete list) can prove that an ambiguous create did not happen.
export async function findTrackedPaddleTransaction(
  identity: TransactionIdentity,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
): Promise<string | null> {
  const attemptCreatedAt = Date.parse(identity.attempt.createdAt ?? "");
  if (!Number.isFinite(attemptCreatedAt) || now - attemptCreatedAt < 10_000) return null;
  const filters = {
    origin: "api",
    collection_mode: "automatic",
    "created_at[GTE]": new Date(attemptCreatedAt - 120_000).toISOString(),
    order_by: "id[DESC]",
    per_page: "30",
  };
  const seen = new Set<string>();
  let after: string | undefined;
  let match: string | null = null;
  const signal = AbortSignal.timeout(5000);
  try {
    for (let page = 0; page < 3; page++) {
      const query = new URLSearchParams(filters);
      if (after) query.set("after", after);
      const response = await fetcher(paddleOrigin + "/transactions?" + query, {
        headers: { Authorization: "Bearer " + identity.apiKey, "Skip-Count": "true" },
        cache: "no-store",
        redirect: "error",
        signal,
      });
      if (!response.ok) return null;
      const result = asRecord(await response.json());
      const pagination = asRecord(asRecord(result?.meta)?.pagination);
      if (!Array.isArray(result?.data) || typeof pagination?.has_more !== "boolean") return null;
      for (const candidate of result.data) {
        const data = asRecord(candidate);
        if (!data) return null;
        const custom = asRecord(data.custom_data);
        if (custom?.kevixo_checkout_attempt_id !== identity.attempt.attemptId) continue;
        const id = matchTrackedTransaction(data, identity);
        if (!id || (match && match !== id)) return null;
        match = id;
      }
      if (!pagination.has_more) return match;
      if (typeof pagination.next !== "string") return null;
      const next = new URL(pagination.next);
      const cursor = next.searchParams.get("after");
      if (next.origin !== paddleOrigin || next.pathname !== "/transactions" ||
          !cursor || !transactionIdPattern.test(cursor) || seen.has(cursor)) return null;
      seen.add(cursor);
      after = cursor;
    }
  } catch {
    // A network, payload, cursor or provider error keeps the original claim.
  }
  return null;
}
